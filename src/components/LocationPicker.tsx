"use client";

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import {
  AnimatePresence,
  motion,
  useDragControls,
  useReducedMotion,
} from "framer-motion";
import { Check, ChevronDown, MapPin, Plus, X } from "lucide-react";
import { SearchInputWithDissolve } from "@/components/SearchInputWithDissolve";
import { CAMPUS_SPOTS } from "@/lib/constants";
import { cn, playAsmrSfx } from "@/lib/utils";

export interface LocationPickerProps {
  value: string;
  onChange: (nextLocation: string) => void;
  options?: readonly string[];
  variant?: "pill" | "field";
  ariaLabel?: string;
  placeholder?: string;
  className?: string;
  id?: string;
}

interface PopoverCoords {
  left: number;
  width: number;
  openUpward: boolean;
  top: number;
  bottom: number;
}

type PickerItem =
  | { kind: "custom"; value: string; label: string }
  | { kind: "current-custom"; value: string; label: string }
  | { kind: "preset"; value: string; label: string };

export function LocationPicker({
  value,
  onChange,
  options = CAMPUS_SPOTS,
  variant = "pill",
  ariaLabel = "Select or type campus location",
  placeholder = "Type where you are (e.g. GGN 3rd Floor)...",
  className,
  id,
}: LocationPickerProps) {
  const prefersReducedMotion = useReducedMotion();
  const generatedId = useId();
  const triggerId = id ?? `location-picker-trigger-${generatedId}`;
  const popoverId = `location-picker-popover-${generatedId}`;
  const listboxId = `location-picker-listbox-${generatedId}`;

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const [coords, setCoords] = useState<PopoverCoords | null>(null);

  const measureCoords = useCallback((): PopoverCoords | null => {
    if (typeof window === "undefined" || !triggerRef.current) return null;
    const rect = triggerRef.current.getBoundingClientRect();
    const minWidth = variant === "pill" ? 304 : 280;
    const popoverWidth = Math.min(
      Math.max(rect.width, minWidth),
      window.innerWidth - 24
    );
    const left = Math.min(
      Math.max(12, rect.left),
      Math.max(12, window.innerWidth - popoverWidth - 12)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 320 && rect.top > spaceBelow;

    return {
      left,
      width: popoverWidth,
      openUpward,
      top: rect.bottom + 8,
      bottom: window.innerHeight - rect.top + 8,
    };
  }, [variant]);

  const normalizedQuery = useMemo(
    () => query.trim().replace(/\s+/g, " "),
    [query]
  );

  const matchesExactPreset = useMemo(() => {
    if (!normalizedQuery) return false;
    const lower = normalizedQuery.toLowerCase();
    return options.some((opt) => opt.toLowerCase() === lower);
  }, [normalizedQuery, options]);

  const isCurrentValueCustom = useMemo(() => {
    const trimmedValue = value.trim();
    if (!trimmedValue) return false;
    const lower = trimmedValue.toLowerCase();
    return !options.some((opt) => opt.toLowerCase() === lower);
  }, [options, value]);

  const filteredPresets = useMemo(() => {
    if (!normalizedQuery) return [...options];
    const lower = normalizedQuery.toLowerCase();
    return options.filter((opt) => opt.toLowerCase().includes(lower));
  }, [normalizedQuery, options]);

  const items = useMemo<PickerItem[]>(() => {
    const list: PickerItem[] = [];
    if (normalizedQuery && !matchesExactPreset) {
      list.push({
        kind: "custom",
        value: normalizedQuery,
        label: normalizedQuery,
      });
    } else if (!normalizedQuery && isCurrentValueCustom) {
      list.push({
        kind: "current-custom",
        value: value.trim(),
        label: value.trim(),
      });
    }
    for (const spot of filteredPresets) {
      list.push({
        kind: "preset",
        value: spot,
        label: spot,
      });
    }
    return list;
  }, [
    filteredPresets,
    isCurrentValueCustom,
    matchesExactPreset,
    normalizedQuery,
    value,
  ]);

  const safeActiveIndex =
    items.length > 0 ? Math.min(activeIndex, items.length - 1) : -1;

  const closePopover = useCallback((restoreFocus = false) => {
    setOpen(false);
    if (restoreFocus) {
      requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  const togglePopover = () => {
    if (open) {
      playAsmrSfx("tap");
      closePopover(false);
      return;
    }
    playAsmrSfx("tap");
    const nextCoords = measureCoords();
    if (!nextCoords) return;
    setCoords(nextCoords);
    setQuery("");
    setActiveIndex(0);
    setOpen(true);
  };

  const commitLocation = useCallback(
    (nextLocation: string) => {
      const cleaned = nextLocation.trim().replace(/\s+/g, " ");
      if (!cleaned) return;
      playAsmrSfx("select");
      onChange(cleaned);
      closePopover(true);
    },
    [closePopover, onChange]
  );

  useEffect(() => {
    if (!open) return;

    const rafId = requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    const handleReposition = () => {
      const next = measureCoords();
      if (next) {
        setCoords(next);
      } else {
        setOpen(false);
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        popoverRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };

    const handleKeyDownCapture = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closePopover(true);
      }
    };

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDownCapture, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDownCapture, true);
    };
  }, [closePopover, measureCoords, open]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      if (items.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) =>
        items.length === 0 ? 0 : (Math.min(prev, items.length - 1) + 1) % items.length
      );
      return;
    }

    if (event.key === "ArrowUp") {
      if (items.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) =>
        items.length === 0
          ? 0
          : (Math.min(prev, items.length - 1) - 1 + items.length) % items.length
      );
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      if (safeActiveIndex >= 0 && items[safeActiveIndex]) {
        commitLocation(items[safeActiveIndex].value);
      } else if (normalizedQuery) {
        commitLocation(normalizedQuery);
      }
      return;
    }

    if (event.key === "Tab") {
      setOpen(false);
    }
  };

  const activeDescendantId =
    safeActiveIndex >= 0 ? `${listboxId}-option-${safeActiveIndex}` : undefined;

  const customLeadCount = items.filter((item) => item.kind !== "preset").length;
  const presetItems = items.filter((item) => item.kind === "preset");

  return (
    <div className={cn("relative", className)}>
      <button
        ref={triggerRef}
        id={triggerId}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={popoverId}
        aria-label={ariaLabel}
        onClick={togglePopover}
        className={cn(
          "cursor-pointer transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
          variant === "pill"
            ? cn(
                "inline-flex min-h-[44px] w-full items-center justify-between gap-2 rounded-full border bg-white px-3.5 py-2 text-left text-sm font-medium text-zinc-900 shadow-2xs hover:border-zinc-500 sm:min-h-[40px] sm:w-auto sm:max-w-[250px] sm:text-xs",
                open
                  ? "border-zinc-900 ring-2 ring-[#7B1113]/15"
                  : "border-zinc-300"
              )
            : cn(
                "flex min-h-[44px] w-full items-center justify-between gap-2 rounded-xl border bg-zinc-50 px-3 py-2 text-left text-base font-medium text-zinc-900 hover:border-zinc-500 hover:bg-white sm:text-sm",
                open
                  ? "border-zinc-900 bg-white ring-2 ring-[#7B1113]/15"
                  : "border-zinc-300"
              )
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          <MapPin
            aria-hidden="true"
            className="h-4 w-4 shrink-0 text-[#7B1113]"
            strokeWidth={1.5}
          />
          <span className={cn("truncate", !value && "text-zinc-500")}>
            {value || "Add location"}
          </span>
        </span>
        <ChevronDown
          aria-hidden="true"
          className={cn(
            "h-4 w-4 shrink-0 text-zinc-600 transition-transform duration-200",
            open && "rotate-180"
          )}
          strokeWidth={1.5}
        />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={popoverRef}
                id={popoverId}
                role="dialog"
                aria-label="Campus location picker"
                onClick={(e) => e.stopPropagation()}
                onPointerDown={(e) => e.stopPropagation()}
                initial={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 0, y: coords.openUpward ? 6 : -6, scale: 0.98 }
                }
                animate={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, y: 0, scale: 1 }
                }
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: coords.openUpward ? 4 : -4, scale: 0.98 }
                }
                transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: "fixed",
                  left: coords.left,
                  width: coords.width,
                  ...(coords.openUpward
                    ? { bottom: coords.bottom }
                    : { top: coords.top }),
                }}
                className="z-[120] rounded-2xl border border-zinc-200/95 bg-white p-2.5 shadow-xl shadow-zinc-950/12"
              >
                {/* Free-write / Search Input */}
                <SearchInputWithDissolve
                  inputRef={inputRef}
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={true}
                  aria-controls={listboxId}
                  aria-activedescendant={activeDescendantId}
                  aria-label="Search or type a custom campus location"
                  maxLength={48}
                  value={query}
                  onValueChange={(next) => {
                    setQuery(next);
                    setActiveIndex(0);
                  }}
                  onClear={() => setActiveIndex(0)}
                  onKeyDown={handleInputKeyDown}
                  placeholder={placeholder}
                  clearLabel="Clear location search"
                  inputClassName="min-h-[42px] w-full rounded-xl border border-zinc-300 bg-zinc-50/80 pr-10 pl-10 text-base text-zinc-900 placeholder:text-zinc-500 focus:border-[#7B1113] focus:bg-white focus:ring-2 focus:ring-[#7B1113]/15 sm:min-h-[38px] sm:text-sm"
                  overlayClassName="text-base sm:text-sm"
                />

                {/* Options Listbox */}
                <div
                  id={listboxId}
                  role="listbox"
                  aria-label="Campus locations"
                  className="mt-2 max-h-60 overflow-y-auto pr-0.5"
                >
                  {items
                    .filter((item) => item.kind !== "preset")
                    .map((item, idx) => {
                      const isActive = safeActiveIndex === idx;
                      const isSelected =
                        value.trim().toLowerCase() === item.value.toLowerCase();

                      if (item.kind === "custom") {
                        return (
                          <button
                            key={`custom-${item.value}`}
                            id={`${listboxId}-option-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => commitLocation(item.value)}
                            className={cn(
                              "mb-1 flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition",
                              isActive
                                ? "bg-[#7B1113]/14 text-[#7B1113]"
                                : "bg-[#7B1113]/8 text-[#7B1113] hover:bg-[#7B1113]/14"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#7B1113]/12 text-[#7B1113]"
                              >
                                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                              </span>
                              <span className="truncate text-sm font-semibold sm:text-xs">
                                Use &ldquo;{item.label}&rdquo;
                              </span>
                            </span>
                            <span className="shrink-0 text-xs font-medium text-[#7B1113]/90">
                              Custom spot
                            </span>
                          </button>
                        );
                      }

                      return (
                        <div key={`current-custom-${item.value}`} className="mb-1">
                          <div className="px-2.5 pt-1 pb-1 text-xs font-semibold text-zinc-600">
                            Current custom spot
                          </div>
                          <button
                            id={`${listboxId}-option-${idx}`}
                            type="button"
                            role="option"
                            aria-selected={isSelected}
                            onMouseEnter={() => setActiveIndex(idx)}
                            onClick={() => commitLocation(item.value)}
                            className={cn(
                              "flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm font-semibold transition sm:min-h-[38px] sm:text-xs",
                              isActive
                                ? "bg-[#7B1113]/12 text-[#7B1113]"
                                : "bg-[#7B1113]/8 text-[#7B1113] hover:bg-[#7B1113]/12"
                            )}
                          >
                            <span className="flex min-w-0 items-center gap-2">
                              <MapPin
                                aria-hidden="true"
                                className="h-3.5 w-3.5 shrink-0 text-[#7B1113]"
                                strokeWidth={1.5}
                              />
                              <span className="truncate">{item.label}</span>
                            </span>
                            <Check
                              aria-hidden="true"
                              className="h-4 w-4 shrink-0 text-[#7B1113]"
                              strokeWidth={1.5}
                            />
                          </button>
                        </div>
                      );
                    })}

                  {presetItems.length > 0 && (
                    <div>
                      <div className="px-2.5 pt-1.5 pb-1 text-xs font-semibold text-zinc-600">
                        HAU Campus Spots
                      </div>
                      <div className="space-y-0.5">
                        {presetItems.map((item, presetOffset) => {
                          const idx = customLeadCount + presetOffset;
                          const isActive = safeActiveIndex === idx;
                          const isSelected =
                            value.trim().toLowerCase() === item.value.toLowerCase();

                          return (
                            <button
                              key={item.value}
                              id={`${listboxId}-option-${idx}`}
                              type="button"
                              role="option"
                              aria-selected={isSelected}
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={() => commitLocation(item.value)}
                              className={cn(
                                "flex min-h-[42px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-sm transition sm:min-h-[38px] sm:text-xs",
                                isSelected
                                  ? "bg-[#7B1113]/8 font-semibold text-[#7B1113]"
                                  : isActive
                                    ? "bg-zinc-100 font-medium text-zinc-950"
                                    : "font-medium text-zinc-800 hover:bg-zinc-100 hover:text-zinc-950"
                              )}
                            >
                              <span className="flex min-w-0 items-center gap-2">
                                <MapPin
                                  aria-hidden="true"
                                  className={cn(
                                    "h-3.5 w-3.5 shrink-0",
                                    isSelected ? "text-[#7B1113]" : "text-zinc-500"
                                  )}
                                  strokeWidth={1.5}
                                />
                                <span className="truncate">{item.label}</span>
                              </span>
                              {isSelected && (
                                <Check
                                  aria-hidden="true"
                                  className="h-4 w-4 shrink-0 text-[#7B1113]"
                                  strokeWidth={1.5}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {presetItems.length === 0 && !normalizedQuery && (
                    <p className="px-2.5 py-3 text-xs text-zinc-600">
                      No preset spots available. Type your spot above.
                    </p>
                  )}
                </div>

                <div className="mt-1.5 border-t border-zinc-100 px-2 pt-2 text-xs text-zinc-700">
                  Pick a campus spot or type any place and press Enter.
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}

export interface LocationPickerModalProps {
  open: boolean;
  value: string;
  onSelect: (nextLocation: string) => void;
  onClear?: () => void;
  onClose: () => void;
  options?: readonly string[];
  title?: string;
  placeholder?: string;
}

export function LocationPickerModal({
  open,
  value,
  onSelect,
  onClear,
  onClose,
  options = CAMPUS_SPOTS,
  title = "Add Location",
  placeholder = "Search campus spots or type a place...",
}: LocationPickerModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const dragControls = useDragControls();
  const titleId = useId();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const normalizedQuery = useMemo(
    () => query.trim().replace(/\s+/g, " "),
    [query]
  );

  const matchesExactPreset = useMemo(() => {
    if (!normalizedQuery) return false;
    const lower = normalizedQuery.toLowerCase();
    return options.some((opt) => opt.toLowerCase() === lower);
  }, [normalizedQuery, options]);

  const isCurrentValueCustom = useMemo(() => {
    const trimmedValue = value.trim();
    if (!trimmedValue) return false;
    const lower = trimmedValue.toLowerCase();
    return !options.some((opt) => opt.toLowerCase() === lower);
  }, [options, value]);

  const filteredPresets = useMemo(() => {
    if (!normalizedQuery) return [...options];
    const lower = normalizedQuery.toLowerCase();
    return options.filter((opt) => opt.toLowerCase().includes(lower));
  }, [normalizedQuery, options]);

  const items = useMemo<PickerItem[]>(() => {
    const list: PickerItem[] = [];
    if (normalizedQuery && !matchesExactPreset) {
      list.push({
        kind: "custom",
        value: normalizedQuery,
        label: normalizedQuery,
      });
    } else if (!normalizedQuery && isCurrentValueCustom) {
      list.push({
        kind: "current-custom",
        value: value.trim(),
        label: value.trim(),
      });
    }
    for (const spot of filteredPresets) {
      list.push({
        kind: "preset",
        value: spot,
        label: spot,
      });
    }
    return list;
  }, [
    filteredPresets,
    isCurrentValueCustom,
    matchesExactPreset,
    normalizedQuery,
    value,
  ]);

  const safeActiveIndex =
    items.length > 0 ? Math.min(activeIndex, items.length - 1) : -1;

  const commitSelection = useCallback(
    (nextLocation: string) => {
      const cleaned = nextLocation.trim().replace(/\s+/g, " ");
      if (!cleaned) return;
      playAsmrSfx("select");
      onSelect(cleaned);
    },
    [onSelect]
  );

  useEffect(() => {
    if (!open) return;

    const rafId = requestAnimationFrame(() => {
      inputRef.current?.focus({ preventScroll: true });
    });

    const handleKeyDownCapture = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDownCapture, true);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("keydown", handleKeyDownCapture, true);
      setQuery("");
      setActiveIndex(0);
    };
  }, [onClose, open]);

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      if (items.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) =>
        (Math.min(prev, items.length - 1) + 1) % items.length
      );
      return;
    }

    if (event.key === "ArrowUp") {
      if (items.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) =>
        (Math.min(prev, items.length - 1) - 1 + items.length) % items.length
      );
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      const chosen =
        safeActiveIndex >= 0 ? items[safeActiveIndex] : undefined;
      if (chosen) {
        commitSelection(chosen.value);
      } else if (normalizedQuery) {
        commitSelection(normalizedQuery);
      }
    }
  };

  if (typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
          onClick={onClose}
          className="fixed inset-0 z-[90] flex items-end justify-center bg-zinc-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            drag="y"
            dragListener={false}
            dragControls={dragControls}
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0.04, bottom: 0.65 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 100 || info.velocity.y > 450) {
                playAsmrSfx("tap");
                onClose();
              }
            }}
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 20, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 120, scale: 0.98 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.2,
              ease: [0.22, 1, 0.36, 1],
            }}
            onClick={(event) => event.stopPropagation()}
            className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
          >
            {/* Header (hold & slide down on mobile to dismiss) */}
            <div
              onPointerDown={(event) => {
                if (typeof window === "undefined" || window.innerWidth >= 640) {
                  return;
                }
                if ((event.target as HTMLElement).closest("button")) return;
                dragControls.start(event);
              }}
              className="flex shrink-0 cursor-grab touch-none select-none flex-col items-center border-b border-zinc-200/80 px-4 py-2.5 active:cursor-grabbing sm:cursor-auto sm:touch-auto sm:py-3"
            >
              <span
                aria-hidden="true"
                className="mb-2 h-1 w-10 rounded-full bg-zinc-300 sm:hidden"
              />
              <div className="relative flex min-h-[44px] w-full items-center justify-center">
                <h2
                  id={titleId}
                  className="text-base font-bold tracking-tight text-zinc-950"
                >
                  {title}
                </h2>
                <button
                  type="button"
                  aria-label="Close location picker"
                  onClick={() => {
                    playAsmrSfx("tap");
                    onClose();
                  }}
                  className="absolute top-1/2 right-0 flex h-11 w-11 min-h-[44px] min-w-[44px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
                </button>
              </div>
            </div>

            {/* Search Input */}
            <div className="shrink-0 space-y-2 px-4 pt-3.5 pb-2.5">
              <SearchInputWithDissolve
                inputRef={inputRef}
                value={query}
                onValueChange={(nextValue) => {
                  setQuery(nextValue);
                  setActiveIndex(0);
                }}
                onKeyDown={handleInputKeyDown}
                placeholder={placeholder}
                aria-label="Search or type a campus location"
                clearLabel="Clear location search"
                inputClassName="min-h-[44px] w-full rounded-full border border-transparent bg-zinc-100 pr-10 pl-10 text-base text-zinc-950 placeholder:text-zinc-600 focus:border-[#7B1113]/40 focus:bg-white sm:text-sm"
                overlayClassName="text-base sm:text-sm"
              />

              {value.trim() && onClear && (
                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("tap");
                    onClear();
                  }}
                  className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-between rounded-2xl bg-rose-50 px-3.5 py-2 text-xs font-semibold text-[#7B1113] transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <span className="truncate">
                    Current: {value.trim()}
                  </span>
                  <span className="shrink-0 underline">Remove</span>
                </button>
              )}
            </div>

            {/* Location Options List (No Visible Scrollbar) */}
            <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:pb-4">
              {items.length === 0 ? (
                <p className="px-3 py-8 text-center text-xs font-medium text-zinc-600">
                  No matching campus spots found. Type any location above and press Enter.
                </p>
              ) : (
                <div role="listbox" aria-label="Campus locations" className="space-y-1">
                  {items.map((item, idx) => {
                    const isSelected =
                      value.trim().toLowerCase() === item.value.toLowerCase();
                    const isHighlighted = idx === safeActiveIndex;
                    return (
                      <button
                        key={`${item.kind}-${item.value}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => commitSelection(item.value)}
                        className={cn(
                          "flex min-h-[48px] w-full cursor-pointer items-center gap-3 rounded-2xl px-2.5 py-2 text-left transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                          isHighlighted ? "bg-zinc-100" : "hover:bg-zinc-50"
                        )}
                      >
                        <span
                          aria-hidden="true"
                          className={cn(
                            "flex h-10 w-10 shrink-0 items-center justify-center rounded-full transition",
                            isSelected
                              ? "bg-[#7B1113] text-white"
                              : "bg-zinc-100 text-[#7B1113]"
                          )}
                        >
                          {item.kind === "custom" ? (
                            <Plus className="h-4.5 w-4.5" strokeWidth={1.75} />
                          ) : (
                            <MapPin className="h-4.5 w-4.5" strokeWidth={1.6} />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-zinc-950">
                            {item.kind === "custom"
                              ? `Use "${item.label}"`
                              : item.label}
                          </p>
                          <p className="truncate text-xs text-zinc-600">
                            {item.kind === "custom"
                              ? "Add custom location"
                              : "Holy Angel University"}
                          </p>
                        </div>

                        {isSelected && (
                          <Check
                            aria-hidden="true"
                            className="h-4.5 w-4.5 shrink-0 text-[#7B1113]"
                            strokeWidth={2}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
