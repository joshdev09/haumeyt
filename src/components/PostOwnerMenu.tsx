"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Check,
  Globe,
  Lock,
  MoreHorizontal,
  Pencil,
  Trash2,
  Users,
} from "lucide-react";
import { cn, playAsmrSfx } from "@/lib/utils";
import type { FeedPost, PostVisibility } from "@/types";

export const VISIBILITY_OPTIONS: ReadonlyArray<{
  id: PostVisibility;
  label: string;
  description: string;
  icon: typeof Globe;
}> = [
  {
    id: "public",
    label: "Public",
    description: "Everyone at HAU",
    icon: Globe,
  },
  {
    id: "friends",
    label: "Friends only",
    description: "Angelites you follow",
    icon: Users,
  },
  {
    id: "only_me",
    label: "Only me",
    description: "Visible only to you",
    icon: Lock,
  },
];

export function PostVisibilityBadge({
  visibility = "public",
  className,
}: {
  visibility?: PostVisibility;
  className?: string;
}) {
  if (visibility === "public") return null;

  const isOnlyMe = visibility === "only_me";
  const Icon = isOnlyMe ? Lock : Users;
  const label = isOnlyMe ? "Only me" : "Friends only";

  return (
    <span
      title={label}
      aria-label={`Shared with: ${label}`}
      className={cn(
        "inline-flex items-center gap-1 text-[11px] font-medium text-zinc-600",
        className
      )}
    >
      <Icon aria-hidden="true" className="h-3 w-3" strokeWidth={1.5} />
      <span>{label}</span>
    </span>
  );
}

interface PostOwnerMenuProps {
  post: FeedPost;
  onEdit: (post: FeedPost) => void;
  onChangeVisibility: (
    post: FeedPost,
    visibility: PostVisibility
  ) => Promise<void> | void;
  onDelete: (post: FeedPost) => Promise<void> | void;
}

interface MenuCoords {
  top: number;
  left: number;
  openUpward: boolean;
  bottom: number;
}

function PostOwnerMenuInner({
  post,
  onEdit,
  onChangeVisibility,
  onDelete,
}: PostOwnerMenuProps) {
  const prefersReducedMotion = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const activeVisibility: PostVisibility = post.visibility ?? "public";

  const measureCoords = useCallback((): MenuCoords | null => {
    if (typeof window === "undefined" || !triggerRef.current) return null;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 248;
    const left = Math.min(
      Math.max(12, rect.right - menuWidth),
      Math.max(12, window.innerWidth - menuWidth - 12)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 290 && rect.top > spaceBelow;

    return {
      left,
      openUpward,
      top: rect.bottom + 6,
      bottom: window.innerHeight - rect.top + 6,
    };
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setConfirmingDelete(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleReposition = () => {
      const next = measureCoords();
      if (next) setCoords(next);
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    };

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [closeMenu, measureCoords, open]);

  const handleToggle = () => {
    playAsmrSfx("tap");
    if (open) {
      closeMenu(false);
      return;
    }
    setCoords(measureCoords());
    setConfirmingDelete(false);
    setOpen(true);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Post options"
        onClick={handleToggle}
        className={cn(
          "inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
          open && "bg-zinc-100 text-zinc-950"
        )}
      >
        <MoreHorizontal aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label="Post options"
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
                initial={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: 0,
                        y: coords.openUpward ? 6 : -6,
                        scale: 0.97,
                      }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        y: coords.openUpward ? 4 : -4,
                        scale: 0.97,
                      }
                }
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: "fixed",
                  left: coords.left,
                  width: 248,
                  ...(coords.openUpward
                    ? { bottom: coords.bottom }
                    : { top: coords.top }),
                }}
                className="z-[110] overflow-hidden rounded-2xl border border-zinc-200/95 bg-white p-1.5 shadow-xl shadow-zinc-950/12"
              >
                {/* Edit Post */}
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    playAsmrSfx("tap");
                    closeMenu(false);
                    onEdit(post);
                  }}
                  className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <Pencil
                    aria-hidden="true"
                    className="h-4 w-4 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <span>Edit post</span>
                </button>

                {/* Share Only To (Visibility) */}
                <div className="my-1 border-t border-zinc-100 pt-1.5">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                    Share only to
                  </p>
                  {VISIBILITY_OPTIONS.map((option) => {
                    const OptionIcon = option.icon;
                    const selected = activeVisibility === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          playAsmrSfx("select");
                          closeMenu(false);
                          if (!selected) {
                            void onChangeVisibility(post, option.id);
                          }
                        }}
                        className={cn(
                          "flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                          selected
                            ? "bg-[#7B1113]/8 text-[#7B1113]"
                            : "text-zinc-800 hover:bg-zinc-100"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <OptionIcon
                            aria-hidden="true"
                            className={cn(
                              "h-4 w-4 shrink-0",
                              selected ? "text-[#7B1113]" : "text-zinc-600"
                            )}
                            strokeWidth={1.5}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold">
                              {option.label}
                            </span>
                            <span
                              className={cn(
                                "block truncate text-[11px]",
                                selected ? "text-[#7B1113]/85" : "text-zinc-600"
                              )}
                            >
                              {option.description}
                            </span>
                          </span>
                        </span>
                        {selected && (
                          <Check
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-[#7B1113]"
                            strokeWidth={1.75}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Delete Post */}
                <div className="mt-1 border-t border-zinc-100 pt-1">
                  {confirmingDelete ? (
                    <div className="flex items-center gap-1.5 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          playAsmrSfx("click");
                          closeMenu(false);
                          void onDelete(post);
                        }}
                        className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center rounded-xl bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#991B1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playAsmrSfx("tap");
                          setConfirmingDelete(false);
                        }}
                        className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        playAsmrSfx("tap");
                        setConfirmingDelete(true);
                      }}
                      className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#B91C1C] transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                    >
                      <Trash2
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.5}
                      />
                      <span>Delete post</span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

export const PostOwnerMenu = memo(PostOwnerMenuInner);

interface PhotoOwnerMenuProps {
  visibility?: PostVisibility;
  source: "post" | "story";
  onChangeVisibility: (visibility: PostVisibility) => Promise<void> | void;
  onDelete: () => Promise<void> | void;
  triggerClassName?: string;
}

function PhotoOwnerMenuInner({
  visibility = "public",
  source,
  onChangeVisibility,
  onDelete,
  triggerClassName,
}: PhotoOwnerMenuProps) {
  const prefersReducedMotion = useReducedMotion();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const [open, setOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [coords, setCoords] = useState<MenuCoords | null>(null);

  const measureCoords = useCallback((): MenuCoords | null => {
    if (typeof window === "undefined" || !triggerRef.current) return null;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuWidth = 248;
    const left = Math.min(
      Math.max(12, rect.right - menuWidth),
      Math.max(12, window.innerWidth - menuWidth - 12)
    );
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUpward = spaceBelow < 260 && rect.top > spaceBelow;

    return {
      left,
      openUpward,
      top: rect.bottom + 6,
      bottom: window.innerHeight - rect.top + 6,
    };
  }, []);

  const closeMenu = useCallback((restoreFocus = false) => {
    setOpen(false);
    setConfirmingDelete(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    const handleReposition = () => {
      const next = measureCoords();
      if (next) setCoords(next);
    };

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (
        triggerRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      closeMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    };

    window.addEventListener("resize", handleReposition);
    window.addEventListener("scroll", handleReposition, true);
    window.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);

    return () => {
      window.removeEventListener("resize", handleReposition);
      window.removeEventListener("scroll", handleReposition, true);
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [closeMenu, measureCoords, open]);

  const handleToggle = (event: React.MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    playAsmrSfx("tap");
    if (open) {
      closeMenu(false);
      return;
    }
    setCoords(measureCoords());
    setConfirmingDelete(false);
    setOpen(true);
  };

  const deleteLabel = source === "story" ? "Delete story" : "Delete post";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Photo options"
        onPointerDown={(event) => event.stopPropagation()}
        onClick={handleToggle}
        className={cn(
          "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:h-9 sm:w-9",
          open && "bg-black/80 ring-2 ring-white/50",
          triggerClassName
        )}
      >
        <MoreHorizontal aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.5} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <motion.div
                ref={menuRef}
                role="menu"
                aria-label="Photo options"
                onClick={(event) => event.stopPropagation()}
                onPointerDown={(event) => event.stopPropagation()}
                initial={
                  prefersReducedMotion
                    ? { opacity: 1 }
                    : {
                        opacity: 0,
                        y: coords.openUpward ? 6 : -6,
                        scale: 0.97,
                      }
                }
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={
                  prefersReducedMotion
                    ? { opacity: 0 }
                    : {
                        opacity: 0,
                        y: coords.openUpward ? 4 : -4,
                        scale: 0.97,
                      }
                }
                transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
                style={{
                  position: "fixed",
                  left: coords.left,
                  width: 248,
                  ...(coords.openUpward
                    ? { bottom: coords.bottom }
                    : { top: coords.top }),
                }}
                className="z-[110] overflow-hidden rounded-2xl border border-zinc-200/95 bg-white p-1.5 shadow-xl shadow-zinc-950/12"
              >
                {/* Privacy (Visibility) */}
                <div className="pt-1">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-600">
                    Privacy
                  </p>
                  {VISIBILITY_OPTIONS.map((option) => {
                    const OptionIcon = option.icon;
                    const selected = visibility === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        role="menuitemradio"
                        aria-checked={selected}
                        onClick={() => {
                          playAsmrSfx("select");
                          closeMenu(false);
                          if (!selected) {
                            void onChangeVisibility(option.id);
                          }
                        }}
                        className={cn(
                          "flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-3 py-1.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                          selected
                            ? "bg-[#7B1113]/8 text-[#7B1113]"
                            : "text-zinc-800 hover:bg-zinc-100"
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <OptionIcon
                            aria-hidden="true"
                            className={cn(
                              "h-4 w-4 shrink-0",
                              selected ? "text-[#7B1113]" : "text-zinc-600"
                            )}
                            strokeWidth={1.5}
                          />
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold">
                              {option.label}
                            </span>
                            <span
                              className={cn(
                                "block truncate text-[11px]",
                                selected ? "text-[#7B1113]/85" : "text-zinc-600"
                              )}
                            >
                              {option.description}
                            </span>
                          </span>
                        </span>
                        {selected && (
                          <Check
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 text-[#7B1113]"
                            strokeWidth={1.75}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Delete */}
                <div className="mt-1 border-t border-zinc-100 pt-1">
                  {confirmingDelete ? (
                    <div className="flex items-center gap-1.5 p-1">
                      <button
                        type="button"
                        onClick={() => {
                          playAsmrSfx("click");
                          closeMenu(false);
                          void onDelete();
                        }}
                        className="inline-flex min-h-[38px] flex-1 cursor-pointer items-center justify-center rounded-xl bg-[#B91C1C] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#991B1B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                      >
                        Confirm delete
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          playAsmrSfx("tap");
                          setConfirmingDelete(false);
                        }}
                        className="inline-flex min-h-[38px] cursor-pointer items-center justify-center rounded-xl border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-zinc-900"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        playAsmrSfx("tap");
                        setConfirmingDelete(true);
                      }}
                      className="flex min-h-[42px] w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-[#B91C1C] transition hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B91C1C]"
                    >
                      <Trash2
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.5}
                      />
                      <span>{deleteLabel}</span>
                    </button>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}

export const PhotoOwnerMenu = memo(PhotoOwnerMenuInner);
