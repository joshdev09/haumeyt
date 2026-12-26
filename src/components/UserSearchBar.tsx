"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Loader2, Search, ShieldCheck } from "lucide-react";
import { SearchInputWithDissolve } from "@/components/SearchInputWithDissolve";
import { SkeletonBlock } from "@/components/SkeletonReveal";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import { cn, playAsmrSfx, profileHrefFromHandle } from "@/lib/utils";
import type { ProfileSearchResult } from "@/types";

interface UserSearchBarProps {
  variant: "sidebar" | "mobile-trigger";
}

function SearchResultsList({
  listboxId,
  listClassName,
  query,
  results,
  loading,
  error,
  activeIndex,
  onHoverIndex,
  onSelect,
}: {
  listboxId: string;
  listClassName?: string;
  query: string;
  results: ProfileSearchResult[];
  loading: boolean;
  error: string | null;
  activeIndex: number;
  onHoverIndex: (index: number) => void;
  onSelect: (result: ProfileSearchResult) => void;
}) {
  const hasQuery = query.trim().length > 0;

  useEffect(() => {
    if (activeIndex < 0) return;
    const optionEl = document.getElementById(`${listboxId}-option-${activeIndex}`);
    optionEl?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, listboxId]);

  if (loading && results.length === 0) {
    return (
      <div role="status" aria-busy="true" className="py-1">
        <span className="sr-only">Searching Angelites...</span>
        <div className="border-b border-zinc-200 px-3.5 py-2">
          <SkeletonBlock className="h-3 w-28 rounded-full" />
        </div>
        <div className="space-y-1 p-2">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="flex items-center gap-2.5 px-2 py-2">
              <SkeletonBlock className="h-9 w-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-1.5">
                <SkeletonBlock className="h-3.5 w-28 rounded-full" />
                <SkeletonBlock className="h-3 w-20 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <p
        role="alert"
        className="px-4 py-5 text-center text-xs font-medium text-rose-900"
      >
        {error}
      </p>
    );
  }

  if (results.length === 0) {
    return (
      <p className="px-4 py-6 text-center text-xs font-medium text-zinc-700">
        {hasQuery
          ? `No Angelites found matching "${query.trim()}".`
          : "No suggested Angelites yet."}
      </p>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-white px-3.5 py-2">
        <span className="text-[11px] font-bold tracking-wide text-zinc-700 uppercase">
          {hasQuery ? "Angelite Results" : "Suggested Angelites"}
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-semibold text-zinc-700 tabular-nums">
            {results.length}
          </span>
          {loading && (
            <Loader2
              aria-hidden="true"
              className="h-3.5 w-3.5 animate-spin text-[#7B1113]"
              strokeWidth={1.75}
            />
          )}
        </div>
      </div>

      <ul
        id={listboxId}
        role="listbox"
        aria-label={hasQuery ? "Angelite search results" : "Suggested Angelites"}
        className={cn(
          "subtle-scrollbar min-h-0 overflow-y-auto overscroll-contain divide-y divide-zinc-100 py-1",
          listClassName
        )}
      >
        {results.map((person, index) => {
          const isHighlighted = index === activeIndex;
          const href = profileHrefFromHandle(person.handle);
          return (
            <li
              key={person.email || person.handle}
              id={`${listboxId}-option-${index}`}
              role="option"
              aria-selected={isHighlighted}
            >
              <Link
                href={href}
                onMouseEnter={() => onHoverIndex(index)}
                onClick={() => onSelect(person)}
                className={cn(
                  "flex min-h-[54px] cursor-pointer items-center gap-2.5 border-l-[3px] px-3 py-2 transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                  isHighlighted
                    ? "border-l-[#7B1113] bg-[#7B1113]/[0.07]"
                    : "border-l-transparent hover:bg-zinc-50"
                )}
              >
                <Image
                  src={person.avatarUrl}
                  alt={`${person.firstName} ${person.lastName}`}
                  width={36}
                  height={36}
                  unoptimized={shouldUnoptimizeImage(person.avatarUrl)}
                  className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-zinc-300"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1">
                    <span className="truncate text-sm font-semibold text-zinc-950">
                      {person.firstName} {person.lastName}
                    </span>
                    {person.verifiedHau && (
                      <ShieldCheck
                        aria-label="Verified HAU Student"
                        className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                        strokeWidth={1.75}
                      />
                    )}
                  </div>
                  <p className="truncate text-xs font-medium text-zinc-700">
                    {person.handle} · {person.college}
                  </p>
                </div>

                {person.isMe ? (
                  <span className="shrink-0 rounded-full bg-zinc-200/80 px-2 py-0.5 text-[10px] font-bold text-zinc-900">
                    You
                  </span>
                ) : person.isFollowing ? (
                  <span className="shrink-0 rounded-full bg-[#7B1113]/10 px-2 py-0.5 text-[10px] font-bold text-[#7B1113]">
                    Following
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function UserSearchBar({ variant }: UserSearchBarProps) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ProfileSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const triggerButtonRef = useRef<HTMLButtonElement | null>(null);
  const modalRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const debounceRef = useRef<number | null>(null);

  const listboxId =
    variant === "sidebar"
      ? "sidebar-angelite-search-listbox"
      : "mobile-angelite-search-listbox";

  const activeDescendantId =
    open && activeIndex >= 0 && results[activeIndex]
      ? `${listboxId}-option-${activeIndex}`
      : undefined;

  const runSearch = useCallback(async (searchQuery: string) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(
        `/api/profile/search?q=${encodeURIComponent(searchQuery)}`,
        { signal: controller.signal, cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        results?: ProfileSearchResult[];
        error?: string;
      };
      if (controller.signal.aborted) return;
      if (!res.ok || !data.ok) {
        setResults([]);
        setError(data.error ?? "Unable to search right now.");
        setLiveAnnouncement("Unable to search Angelites right now.");
        return;
      }
      const list = Array.isArray(data.results) ? data.results : [];
      setResults(list);
      setActiveIndex(-1);

      const trimmed = searchQuery.trim();
      if (list.length === 0) {
        setLiveAnnouncement(
          trimmed ? `No Angelites found for ${trimmed}.` : "No suggested Angelites."
        );
      } else if (trimmed) {
        setLiveAnnouncement(
          `${list.length} ${list.length === 1 ? "Angelite" : "Angelites"} found.`
        );
      } else {
        setLiveAnnouncement(
          `${list.length} suggested ${list.length === 1 ? "Angelite" : "Angelites"}.`
        );
      }
    } catch {
      if (controller.signal.aborted) return;
      setResults([]);
      setError("Could not connect to search.");
      setLiveAnnouncement("Could not connect to search.");
    } finally {
      if (!controller.signal.aborted) {
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    if (debounceRef.current !== null) {
      window.clearTimeout(debounceRef.current);
    }
    debounceRef.current = window.setTimeout(() => {
      void runSearch(query);
    }, query.trim() ? 180 : 0);

    return () => {
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, [open, query, runSearch]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      if (debounceRef.current !== null) {
        window.clearTimeout(debounceRef.current);
      }
    };
  }, []);

  const closeMobileModal = useCallback((restoreFocus = true) => {
    setOpen(false);
    setActiveIndex(-1);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerButtonRef.current?.focus();
      });
    }
  }, []);

  useEffect(() => {
    if (!open) return;

    if (variant === "sidebar") {
      const handlePointerDown = (event: MouseEvent) => {
        if (
          wrapperRef.current &&
          !wrapperRef.current.contains(event.target as Node)
        ) {
          setOpen(false);
          setActiveIndex(-1);
        }
      };
      document.addEventListener("mousedown", handlePointerDown);
      return () => document.removeEventListener("mousedown", handlePointerDown);
    }

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 40);

    const handleModalKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeMobileModal(true);
        return;
      }

      if (event.key === "Tab" && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (
          event.shiftKey &&
          (active === first || !modalRef.current.contains(active))
        ) {
          event.preventDefault();
          last.focus();
        } else if (
          !event.shiftKey &&
          (active === last || !modalRef.current.contains(active))
        ) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", handleModalKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", handleModalKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [closeMobileModal, open, variant]);

  const handleClose = useCallback(() => {
    setOpen(false);
    setActiveIndex(-1);
  }, []);

  const handleSelectResult = useCallback(() => {
    playAsmrSfx("tap");
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }, []);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (variant === "mobile-trigger") {
        closeMobileModal(true);
      } else {
        handleClose();
        inputRef.current?.blur();
      }
      return;
    }
    if (event.key === "ArrowDown") {
      if (results.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % results.length);
      return;
    }
    if (event.key === "ArrowUp") {
      if (results.length === 0) return;
      event.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
      return;
    }
    if (event.key === "Enter" && activeIndex >= 0 && results[activeIndex]) {
      event.preventDefault();
      const chosen = results[activeIndex];
      playAsmrSfx("tap");
      setOpen(false);
      setQuery("");
      setActiveIndex(-1);
      router.push(profileHrefFromHandle(chosen.handle));
    }
  };

  if (variant === "sidebar") {
    return (
      <div ref={wrapperRef} className="relative w-full">
        <div
          className="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
        >
          {liveAnnouncement}
        </div>

        <SearchInputWithDissolve
          inputRef={inputRef}
          role="combobox"
          value={query}
          onFocus={() => setOpen(true)}
          onValueChange={(next) => {
            setQuery(next);
            if (!open) setOpen(true);
          }}
          onClear={() => setLiveAnnouncement("Search cleared.")}
          onKeyDown={handleKeyDown}
          placeholder="Search Angelites"
          aria-label="Search Angelites by name or handle"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={activeDescendantId}
          clearLabel="Clear search"
          containerClassName="w-full"
          iconClassName="text-zinc-700"
          inputClassName={cn(
            "min-h-[44px] w-full rounded-2xl border bg-white pr-10 pl-10 text-sm text-zinc-950 placeholder:text-zinc-600",
            open
              ? "border-[#7B1113] ring-2 ring-[#7B1113]/15"
              : "border-zinc-400 hover:border-zinc-600"
          )}
        />

        <AnimatePresence>
          {open && (
            <motion.div
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, y: -4, scale: 0.98 }
              }
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, y: -4, scale: 0.98 }
              }
              transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
              className="absolute right-0 left-0 top-[calc(100%+8px)] z-50 flex w-full flex-col overflow-hidden rounded-2xl border border-zinc-300 bg-white shadow-xl"
            >
              <SearchResultsList
                listboxId={listboxId}
                listClassName="max-h-72"
                query={query}
                results={results}
                loading={loading}
                error={error}
                activeIndex={activeIndex}
                onHoverIndex={setActiveIndex}
                onSelect={handleSelectResult}
              />
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  return (
    <>
      <button
        ref={triggerButtonRef}
        type="button"
        onClick={() => {
          playAsmrSfx("tap");
          setOpen(true);
        }}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? "mobile-angelite-search-dialog" : undefined}
        aria-label="Search Angelites"
        className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-900 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
      >
        <Search aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
      </button>

      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.16 }}
                onClick={() => closeMobileModal(true)}
                className="fixed inset-0 z-[65] flex items-start justify-center bg-zinc-950/50 p-3 pt-4 backdrop-blur-xs"
              >
                <motion.div
                  ref={modalRef}
                  id="mobile-angelite-search-dialog"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Search Angelites"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, y: -12, scale: 0.98 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: -10, scale: 0.98 }
                  }
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  onClick={(e) => e.stopPropagation()}
                  className="flex max-h-[82dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-zinc-300 bg-white shadow-2xl"
                >
                  <div
                    className="sr-only"
                    role="status"
                    aria-live="polite"
                    aria-atomic="true"
                  >
                    {liveAnnouncement}
                  </div>

                  <div className="flex shrink-0 items-center gap-2 border-b border-zinc-200 px-3 py-2.5">
                    <SearchInputWithDissolve
                      inputRef={inputRef}
                      role="combobox"
                      value={query}
                      onValueChange={setQuery}
                      onClear={() => setLiveAnnouncement("Search cleared.")}
                      onKeyDown={handleKeyDown}
                      placeholder="Search name, @handle, or college"
                      aria-label="Search Angelites by name or handle"
                      aria-expanded={true}
                      aria-controls={listboxId}
                      aria-autocomplete="list"
                      aria-activedescendant={activeDescendantId}
                      clearLabel="Clear search"
                      containerClassName="flex-1"
                      iconClassName="text-zinc-700"
                      inputClassName="min-h-[44px] w-full rounded-2xl border border-zinc-400 bg-white pr-10 pl-10 text-base text-zinc-950 placeholder:text-zinc-600 focus:border-[#7B1113]"
                      overlayClassName="text-base"
                    />

                    <button
                      type="button"
                      onClick={() => closeMobileModal(true)}
                      className="min-h-[44px] shrink-0 cursor-pointer rounded-full px-3 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      Cancel
                    </button>
                  </div>

                  <SearchResultsList
                    listboxId={listboxId}
                    listClassName="flex-1"
                    query={query}
                    results={results}
                    loading={loading}
                    error={error}
                    activeIndex={activeIndex}
                    onHoverIndex={setActiveIndex}
                    onSelect={handleSelectResult}
                  />
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
