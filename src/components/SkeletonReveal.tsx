"use client";

import type { ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";

export function SkeletonBlock({
  className,
  dark = false,
}: {
  className?: string;
  dark?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        dark ? "skeleton-shimmer-dark" : "skeleton-shimmer",
        className
      )}
    />
  );
}

interface SkeletonRevealProps {
  loading: boolean;
  skeleton: ReactNode;
  children: ReactNode;
  className?: string;
  label?: string;
}

export function SkeletonReveal({
  loading,
  skeleton,
  children,
  className,
  label = "Loading content...",
}: SkeletonRevealProps) {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className={cn("w-full min-w-0", className)}>
      <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          <motion.div
            key="skeleton"
            role="status"
            aria-live="polite"
            aria-busy="true"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, filter: "blur(0px)" }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, filter: "none" }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.12 } }
                : {
                    opacity: 0,
                    filter: "blur(4px)",
                    transition: { duration: 0.18, ease: [0.22, 1, 0.36, 1] },
                  }
            }
          >
            <span className="sr-only">{label}</span>
            {skeleton}
          </motion.div>
        ) : (
          <motion.div
            key="content"
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 8, filter: "blur(4px)" }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1, transition: { duration: 0.12 } }
                : {
                    opacity: 1,
                    y: 0,
                    filter: "none",
                    transition: { duration: 0.28, ease: [0.22, 1, 0.36, 1] },
                  }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.1 } }
                : {
                    opacity: 0,
                    filter: "blur(3px)",
                    transition: { duration: 0.14, ease: [0.22, 1, 0.36, 1] },
                  }
            }
          >
            {children}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function FeedPostCardSkeleton({
  withMedia = false,
}: {
  withMedia?: boolean;
}) {
  return (
    <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-2xs sm:p-5">
      <div className="flex items-start gap-3">
        <SkeletonBlock className="h-10 w-10 shrink-0 rounded-full" />
        <div className="min-w-0 flex-1 space-y-2 pt-0.5">
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-3.5 w-32 rounded-full" />
            <SkeletonBlock className="h-3 w-16 rounded-full" />
          </div>
          <SkeletonBlock className="h-3 w-44 rounded-full" />
        </div>
        <SkeletonBlock className="h-6 w-14 shrink-0 rounded-full" />
      </div>

      <div className="mt-4 space-y-2">
        <SkeletonBlock className="h-3.5 w-full rounded-full" />
        <SkeletonBlock className="h-3.5 w-5/6 rounded-full" />
      </div>

      {withMedia && (
        <SkeletonBlock className="mt-3.5 h-56 w-full rounded-2xl sm:h-64" />
      )}

      <div className="mt-4 flex items-center justify-between pt-1">
        <div className="flex items-center gap-4">
          <SkeletonBlock className="h-7 w-14 rounded-full" />
          <SkeletonBlock className="h-7 w-14 rounded-full" />
          <SkeletonBlock className="h-7 w-14 rounded-full" />
        </div>
        <SkeletonBlock className="h-7 w-10 rounded-full" />
      </div>
    </div>
  );
}

export function FeedPostsSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: count }).map((_, index) => (
        <FeedPostCardSkeleton key={index} withMedia={index === 0} />
      ))}
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-6xl gap-6 px-3 py-4 sm:px-6 lg:py-6">
      <div className="min-w-0 flex-1 space-y-4">
        {/* Story rings strip */}
        <div className="flex items-center gap-3 overflow-hidden rounded-3xl border border-zinc-200/80 bg-white p-3.5 shadow-2xs">
          {Array.from({ length: 5 }).map((_, idx) => (
            <div key={idx} className="flex shrink-0 flex-col items-center gap-1.5">
              <SkeletonBlock className="h-14 w-14 rounded-full sm:h-16 sm:w-16" />
              <SkeletonBlock className="h-2.5 w-12 rounded-full" />
            </div>
          ))}
        </div>

        {/* Composer pill */}
        <div className="flex items-center gap-3 rounded-3xl border border-zinc-200/80 bg-white p-3.5 shadow-2xs">
          <SkeletonBlock className="h-10 w-10 shrink-0 rounded-full" />
          <SkeletonBlock className="h-10 flex-1 rounded-full" />
          <SkeletonBlock className="h-10 w-20 shrink-0 rounded-full" />
        </div>

        <FeedPostsSkeleton count={3} />
      </div>

      {/* Right-rail skeleton */}
      <div className="hidden w-80 shrink-0 space-y-4 xl:block">
        <div className="rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-4 w-28 rounded-full" />
            <SkeletonBlock className="h-5 w-16 rounded-full" />
          </div>
          <div className="mt-3 flex items-center gap-3">
            <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <SkeletonBlock className="h-3.5 w-28 rounded-full" />
              <SkeletonBlock className="h-3 w-40 rounded-full" />
            </div>
          </div>
          <SkeletonBlock className="mt-3 h-14 w-full rounded-2xl" />
        </div>

        <div className="space-y-3 rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-2xs">
          <SkeletonBlock className="h-4 w-32 rounded-full" />
          <SkeletonBlock className="h-12 w-full rounded-2xl" />
          <SkeletonBlock className="h-12 w-full rounded-2xl" />
        </div>
      </div>
    </div>
  );
}

export function ProfileSkeleton() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl px-4 py-6">
      <div className="mb-4 flex items-center gap-3">
        <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
        <div className="space-y-2">
          <SkeletonBlock className="h-4 w-32 rounded-full" />
          <SkeletonBlock className="h-3 w-44 rounded-full" />
        </div>
      </div>

      {/* Dark glass profile card skeleton */}
      <div className="rounded-3xl border border-zinc-800/40 bg-[#121216] p-5 shadow-lg sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 sm:gap-4">
            <SkeletonBlock
              dark
              className="h-16 w-16 shrink-0 rounded-full sm:h-20 sm:w-20"
            />
            <div className="space-y-2">
              <SkeletonBlock dark className="h-5 w-36 rounded-full" />
              <SkeletonBlock dark className="h-3.5 w-28 rounded-full" />
              <SkeletonBlock dark className="h-3 w-40 rounded-full" />
            </div>
          </div>
          <SkeletonBlock dark className="h-10 w-24 shrink-0 rounded-full" />
        </div>

        <div className="mt-4 space-y-2">
          <SkeletonBlock dark className="h-3.5 w-4/5 rounded-full" />
          <SkeletonBlock dark className="h-3.5 w-2/3 rounded-full" />
        </div>

        <div className="mt-4 flex gap-2">
          <SkeletonBlock dark className="h-6 w-16 rounded-full" />
          <SkeletonBlock dark className="h-6 w-20 rounded-full" />
          <SkeletonBlock dark className="h-6 w-16 rounded-full" />
        </div>

        <div className="mt-5 flex gap-6 border-t border-white/10 pt-3">
          <SkeletonBlock dark className="h-4 w-16 rounded-full" />
          <SkeletonBlock dark className="h-4 w-20 rounded-full" />
          <SkeletonBlock dark className="h-4 w-20 rounded-full" />
        </div>
      </div>

      {/* Tabs bar */}
      <div className="mt-6 grid grid-cols-4 gap-3 border-b border-zinc-200 pb-3">
        <SkeletonBlock className="h-5 rounded-full" />
        <SkeletonBlock className="h-5 rounded-full" />
        <SkeletonBlock className="h-5 rounded-full" />
        <SkeletonBlock className="h-5 rounded-full" />
      </div>

      {/* Activity list */}
      <div className="mt-4 divide-y divide-zinc-200/70">
        {Array.from({ length: 3 }).map((_, idx) => (
          <div key={idx} className="flex gap-3 py-4">
            <SkeletonBlock className="h-10 w-10 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-3.5 w-36 rounded-full" />
              <SkeletonBlock className="h-3.5 w-full rounded-full" />
              <SkeletonBlock className="h-3.5 w-3/4 rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ThreadSkeleton() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3 border-b border-zinc-200/80 pb-4">
        <SkeletonBlock className="h-10 w-10 shrink-0 rounded-full" />
        <div className="space-y-1.5">
          <SkeletonBlock className="h-4 w-20 rounded-full" />
          <SkeletonBlock className="h-3 w-16 rounded-full" />
        </div>
      </div>

      {/* Focal post */}
      <div className="space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-5">
        <div className="flex items-center gap-3">
          <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
          <div className="space-y-2">
            <SkeletonBlock className="h-3.5 w-36 rounded-full" />
            <SkeletonBlock className="h-3 w-28 rounded-full" />
          </div>
        </div>
        <div className="space-y-2">
          <SkeletonBlock className="h-4 w-full rounded-full" />
          <SkeletonBlock className="h-4 w-4/5 rounded-full" />
        </div>
        <SkeletonBlock className="h-48 w-full rounded-2xl" />
        <div className="flex gap-4 pt-1">
          <SkeletonBlock className="h-7 w-14 rounded-full" />
          <SkeletonBlock className="h-7 w-14 rounded-full" />
          <SkeletonBlock className="h-7 w-14 rounded-full" />
        </div>

        {/* Reply composer skeleton */}
        <SkeletonBlock className="h-16 w-full rounded-2xl" />

        {/* Threaded replies */}
        <div className="space-y-4 pt-2">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="flex gap-3">
              <SkeletonBlock className="h-9 w-9 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1 space-y-2">
                <SkeletonBlock className="h-3.5 w-32 rounded-full" />
                <SkeletonBlock className="h-3.5 w-full rounded-full" />
                <SkeletonBlock className="h-3 w-2/3 rounded-full" />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function MusicTwinSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="flex flex-col gap-4 rounded-3xl border border-zinc-800/40 bg-[#121216] p-5 shadow-md"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <SkeletonBlock dark className="h-14 w-14 shrink-0 rounded-full" />
              <div className="space-y-2">
                <SkeletonBlock dark className="h-4 w-28 rounded-full" />
                <SkeletonBlock dark className="h-3 w-20 rounded-full" />
              </div>
            </div>
            <SkeletonBlock dark className="h-12 w-12 shrink-0 rounded-full" />
          </div>
          <SkeletonBlock dark className="h-16 w-full rounded-2xl" />
          <div className="space-y-2">
            <SkeletonBlock dark className="h-9 w-full rounded-xl" />
            <SkeletonBlock dark className="h-9 w-full rounded-xl" />
          </div>
          <div className="flex gap-2">
            <SkeletonBlock dark className="h-6 w-16 rounded-full" />
            <SkeletonBlock dark className="h-6 w-20 rounded-full" />
          </div>
          <SkeletonBlock dark className="h-11 w-full rounded-xl" />
        </div>
      ))}
    </div>
  );
}

export function GenericPageSkeleton() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-2xl flex-col gap-4 px-4 py-8">
      <div className="flex items-center gap-3">
        <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
        <div className="space-y-2">
          <SkeletonBlock className="h-4 w-36 rounded-full" />
          <SkeletonBlock className="h-3 w-48 rounded-full" />
        </div>
      </div>
      <SkeletonBlock className="h-44 w-full rounded-3xl" />
      <SkeletonBlock className="h-36 w-full rounded-3xl" />
      <div className="grid grid-cols-2 gap-3">
        <SkeletonBlock className="h-24 rounded-2xl" />
        <SkeletonBlock className="h-24 rounded-2xl" />
      </div>
    </div>
  );
}

export function AppShellSkeleton({ pathname }: { pathname: string }) {
  const renderBody = () => {
    if (pathname === "/") return <FeedSkeleton />;
    if (pathname.startsWith("/profile")) return <ProfileSkeleton />;
    if (pathname.startsWith("/post/")) return <ThreadSkeleton />;
    if (pathname.startsWith("/music")) {
      return (
        <div className="mx-auto w-full max-w-6xl space-y-6 px-4 py-6 sm:px-6">
          <div className="space-y-2">
            <SkeletonBlock className="h-7 w-40 rounded-full" />
            <SkeletonBlock className="h-4 w-72 max-w-full rounded-full" />
          </div>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <div className="rounded-3xl border border-zinc-800/40 bg-[#121216] p-6">
              <SkeletonBlock dark className="h-44 w-full rounded-2xl" />
            </div>
            <div className="rounded-3xl border border-zinc-800/40 bg-[#121216] p-6">
              <SkeletonBlock dark className="h-44 w-full rounded-2xl" />
            </div>
          </div>
          <MusicTwinSkeleton count={3} />
        </div>
      );
    }
    return <GenericPageSkeleton />;
  };

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-dvh w-full bg-[#FAFAFB]"
    >
      <span className="sr-only">Verifying HAU student session...</span>

      {/* Desktop left-rail skeleton */}
      <aside
        aria-hidden="true"
        className="hidden w-64 shrink-0 flex-col justify-between border-r border-zinc-200/75 bg-white/85 px-4 py-6 md:flex"
      >
        <div className="space-y-4">
          <div className="flex items-center gap-3 px-2">
            <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
            <div className="space-y-1.5">
              <SkeletonBlock className="h-4 w-20 rounded-full" />
              <SkeletonBlock className="h-3 w-28 rounded-full" />
            </div>
          </div>
          <SkeletonBlock className="h-11 w-full rounded-2xl" />
          <div className="space-y-1.5 pt-1">
            {Array.from({ length: 5 }).map((_, idx) => (
              <SkeletonBlock key={idx} className="h-11 w-full rounded-2xl" />
            ))}
          </div>
        </div>
        <div className="space-y-2 border-t border-zinc-100 pt-4">
          <SkeletonBlock className="h-14 w-full rounded-2xl" />
          <SkeletonBlock className="h-10 w-full rounded-xl" />
        </div>
      </aside>

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top header skeleton */}
        <div
          aria-hidden="true"
          className="flex h-14 items-center justify-between border-b border-zinc-200/75 bg-white/85 px-4 md:hidden"
        >
          <SkeletonBlock className="h-5 w-24 rounded-full" />
          <div className="flex items-center gap-2">
            <SkeletonBlock className="h-9 w-9 rounded-full" />
            <SkeletonBlock className="h-9 w-9 rounded-full" />
          </div>
        </div>

        <div className="min-w-0 flex-1 overflow-hidden pb-24 md:pb-0">
          {renderBody()}
        </div>

        {/* Mobile bottom nav bar skeleton */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] flex justify-center px-3 md:hidden"
        >
          <div className="flex h-[64px] w-full max-w-[440px] items-center justify-around rounded-full bg-zinc-900/90 px-4 shadow-lg">
            {Array.from({ length: 6 }).map((_, idx) => (
              <SkeletonBlock
                key={idx}
                dark
                className="h-8 w-8 rounded-full"
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
