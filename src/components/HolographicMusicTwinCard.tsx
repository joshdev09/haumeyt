"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";
import { ArrowUpRight, Music2 } from "lucide-react";
import { SkeletonBlock, SkeletonReveal } from "@/components/SkeletonReveal";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import { cn, playAsmrSfx } from "@/lib/utils";
import type { MusicTwinProfile } from "@/types";

interface HolographicMusicTwinCardProps {
  topMusicTwin: MusicTwinProfile | null;
  musicTwinLoaded: boolean;
  musicTwinsUnlocked: boolean;
}

function CompactMatchRing({
  percent,
  reducedMotion,
}: {
  percent: number | null;
  reducedMotion: boolean;
}) {
  const radius = 25;
  const circumference = 2 * Math.PI * radius;

  if (percent === null) {
    return (
      <div
        role="img"
        aria-label="Set up your Music Card to unlock match score"
        className="relative flex h-12 w-12 shrink-0 items-center justify-center"
      >
        <svg
          aria-hidden="true"
          className="h-12 w-12 -rotate-90"
          viewBox="0 0 60 60"
        >
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="4"
            className="text-white/20"
          />
        </svg>
        <Music2
          aria-hidden="true"
          className="absolute h-4 w-4 text-zinc-200"
          strokeWidth={1.6}
        />
      </div>
    );
  }

  const offset = circumference - (percent / 100) * circumference;

  return (
    <div
      role="img"
      aria-label={`${percent}% music match`}
      className="relative flex h-12 w-12 shrink-0 items-center justify-center"
    >
      <svg
        aria-hidden="true"
        className="h-12 w-12 -rotate-90"
        viewBox="0 0 60 60"
      >
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="4.5"
          className="text-white/15"
        />
        <motion.circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke={percent >= 90 ? "#34D399" : "#F87171"}
          strokeWidth="4.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={
            reducedMotion
              ? { strokeDashoffset: offset }
              : { strokeDashoffset: circumference }
          }
          animate={{ strokeDashoffset: offset }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }
          }
        />
      </svg>
      <span className="absolute text-xs font-bold text-white tabular-nums">
        {percent}%
      </span>
    </div>
  );
}

export function HolographicMusicTwinCard({
  topMusicTwin,
  musicTwinLoaded,
  musicTwinsUnlocked,
}: HolographicMusicTwinCardProps) {
  const prefersReducedMotion = useReducedMotion();
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [holoCoords, setHoloCoords] = useState({ x: 50, y: 35, active: false });

  const rawRotateX = useMotionValue(0);
  const rawRotateY = useMotionValue(0);
  const rotateX = useSpring(rawRotateX, { stiffness: 260, damping: 24 });
  const rotateY = useSpring(rawRotateY, { stiffness: 260, damping: 24 });

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || !cardRef.current) return;
    const rect = cardRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const px = Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height));

    rawRotateY.set((px - 0.5) * 11);
    rawRotateX.set((0.5 - py) * 11);
    setHoloCoords({
      x: Number((px * 100).toFixed(1)),
      y: Number((py * 100).toFixed(1)),
      active: true,
    });
  };

  const handlePointerLeave = () => {
    rawRotateX.set(0);
    rawRotateY.set(0);
    setHoloCoords((prev) => ({ ...prev, x: 50, y: 35, active: false }));
  };

  const cssVars = {
    "--holo-x": `${holoCoords.x}%`,
    "--holo-y": `${holoCoords.y}%`,
  } as CSSProperties;

  return (
    <div
      style={{ perspective: "900px" }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className="py-1"
    >
      <motion.div
        ref={cardRef}
        style={
          prefersReducedMotion
            ? cssVars
            : { ...cssVars, rotateX, rotateY, transformStyle: "preserve-3d" }
        }
        className="will-change-transform"
      >
        <Link
          href="/music"
          onClick={() => playAsmrSfx("click")}
          className="holo-card-border group relative block rounded-3xl p-[1.5px] shadow-md transition-shadow hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
        >
          <div className="relative overflow-hidden rounded-[22.5px] bg-[#111116] p-4 text-white">
            {/* Layer 1: Ambient iridescent holographic foil sheen */}
            <div
              aria-hidden="true"
              className={cn(
                "holo-foil-ambient pointer-events-none absolute inset-0 mix-blend-screen transition-opacity duration-300",
                holoCoords.active ? "opacity-65" : "opacity-35 group-hover:opacity-55"
              )}
            />

            {/* Layer 2: Prismatic diagonal micro-stripe texture */}
            <div
              aria-hidden="true"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(125deg, rgba(255,255,255,0.22) 0px, rgba(255,255,255,0.22) 1px, transparent 1px, transparent 9px)",
              }}
              className="pointer-events-none absolute inset-0 opacity-[0.07] mix-blend-overlay"
            />

            {/* Layer 3: Pointer-tracked specular glare spotlight */}
            {!prefersReducedMotion && (
              <div
                aria-hidden="true"
                style={{
                  backgroundImage:
                    "radial-gradient(circle at var(--holo-x) var(--holo-y), rgba(255,255,255,0.26) 0%, rgba(168,85,247,0.14) 28%, transparent 60%)",
                }}
                className={cn(
                  "pointer-events-none absolute inset-0 transition-opacity duration-200",
                  holoCoords.active ? "opacity-100" : "opacity-0"
                )}
              />
            )}

            {/* Layer 4: Subtle dark radial scrim so foreground text keeps >= 7:1 contrast */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_25%_35%,rgba(17,17,22,0.52),rgba(17,17,22,0.78)_72%)]"
            />

            {/* High-Contrast Content Layer */}
            <div className="relative z-10">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <h2 className="inline-flex items-center gap-2 text-sm font-bold tracking-tight text-white">
                    <Music2
                      aria-hidden="true"
                      className="h-4 w-4 text-emerald-300"
                      strokeWidth={1.75}
                    />
                    <span>Top Music Twin</span>
                  </h2>

                  {!musicTwinLoaded ? (
                    <div className="mt-3 flex items-center gap-3">
                      <SkeletonBlock
                        dark
                        className="h-11 w-11 shrink-0 rounded-full"
                      />
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <SkeletonBlock
                          dark
                          className="h-3.5 w-28 rounded-full"
                        />
                        <SkeletonBlock dark className="h-3 w-36 rounded-full" />
                      </div>
                    </div>
                  ) : topMusicTwin ? (
                    <div className="mt-3 flex items-center gap-3">
                      <Image
                        src={topMusicTwin.avatarUrl}
                        alt={topMusicTwin.name}
                        width={44}
                        height={44}
                        unoptimized={shouldUnoptimizeImage(
                          topMusicTwin.avatarUrl
                        )}
                        className="h-11 w-11 shrink-0 rounded-full object-cover ring-2 ring-white/40 shadow-sm"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-white">
                          {topMusicTwin.name}
                        </p>
                        <p className="truncate text-xs font-medium text-zinc-200">
                          {topMusicTwin.college} · {topMusicTwin.listeningAura}
                        </p>
                      </div>
                    </div>
                  ) : null}
                </div>

                {!musicTwinLoaded ? (
                  <SkeletonBlock
                    dark
                    className="h-12 w-12 shrink-0 rounded-full"
                  />
                ) : topMusicTwin ? (
                  <CompactMatchRing
                    percent={
                      musicTwinsUnlocked && topMusicTwin.matchPercent >= 0
                        ? topMusicTwin.matchPercent
                        : null
                    }
                    reducedMotion={Boolean(prefersReducedMotion)}
                  />
                ) : null}
              </div>

              <SkeletonReveal
                loading={!musicTwinLoaded}
                label="Loading top Music Twin..."
                skeleton={
                  <SkeletonBlock dark className="mt-3 h-14 w-full rounded-2xl" />
                }
              >
                {topMusicTwin ? (
                  <>
                    <div className="mt-3 flex items-center gap-2.5 rounded-2xl border border-white/20 bg-black/65 p-2.5 text-white backdrop-blur-md transition group-hover:border-white/35 group-hover:bg-black/75">
                      {topMusicTwin.topTrack.artworkUrl ? (
                        <Image
                          src={topMusicTwin.topTrack.artworkUrl}
                          alt=""
                          width={36}
                          height={36}
                          unoptimized={shouldUnoptimizeImage(
                            topMusicTwin.topTrack.artworkUrl
                          )}
                          className="h-9 w-9 shrink-0 rounded-xl object-cover ring-1 ring-white/20"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ring-1 ring-white/20",
                            topMusicTwin.topTrack.albumColor
                          )}
                        >
                          <Music2
                            className="h-4 w-4 text-white"
                            strokeWidth={1.5}
                          />
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-white">
                          {topMusicTwin.topTrack.title}
                        </p>
                        <p className="truncate text-xs text-zinc-200">
                          {topMusicTwin.topTrack.artist}
                        </p>
                      </div>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-zinc-200 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white"
                        strokeWidth={1.75}
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mt-2.5 text-xs leading-relaxed text-zinc-200">
                      {musicTwinsUnlocked
                        ? "No other Angelites have set up a Music Card yet. Refine your rotation or check back soon."
                        : "Pick your Anthem and On Repeat songs to unlock your Top Music Twin match."}
                    </p>
                    <div className="mt-3 flex items-center justify-between gap-2.5 rounded-2xl border border-white/20 bg-black/65 px-3.5 py-2.5 text-white backdrop-blur-md transition group-hover:border-white/35 group-hover:bg-black/75">
                      <span className="text-xs font-semibold">
                        Open Music Twin
                      </span>
                      <ArrowUpRight
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-zinc-200 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white"
                        strokeWidth={1.75}
                      />
                    </div>
                  </>
                )}
              </SkeletonReveal>
            </div>
          </div>
        </Link>
      </motion.div>
    </div>
  );
}
