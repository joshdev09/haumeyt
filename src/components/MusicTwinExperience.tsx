"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  Check,
  IdCard,
  Loader2,
  MessageCircle,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import {
  type AvatarAccent,
  buildDarkGlassGlow,
  useAvatarAccent,
} from "@/lib/avatarColor";
import {
  ACCENT_THEME_PRESETS,
  ALBUM_COLOR_PRESETS,
  SUGGESTED_VIBE_TAGS,
  buildDefaultMusicCard,
  formatMusicCardTrackStrings,
  parseTrackString,
} from "@/lib/musicCard";
import { SpotifyIcon } from "@/components/SpotifyIcon";
import { DEMO_USER_PROFILE, SEED_MUSIC_TWINS } from "@/lib/db";
import {
  cn,
  getStoredProfile,
  playAsmrSfx,
  saveStoredProfile,
  subscribeStoredProfile,
} from "@/lib/utils";
import type {
  MusicCardAccentTheme,
  MusicTwinProfile,
  UserMusicCard,
  UserMusicCardTrack,
  UserProfile,
} from "@/types";

type FilterTab = "all" | "top90" | "connected";

interface SpotifyStatusState {
  loaded: boolean;
  configured: boolean;
  connected: boolean;
  redirectUri: string;
  displayName: string | null;
  topArtists: string[];
  topTracks: string[];
  listeningAura: string | null;
}

interface SpotifyStatusApiResponse {
  ok?: boolean;
  configured?: boolean;
  connected?: boolean;
  redirectUri?: string;
  spotifyDisplayName?: string | null;
  topArtists?: string[];
  topTracks?: string[];
  listeningAura?: string | null;
  profile?: UserProfile | null;
}

interface SpotifyFeedbackState {
  kind: "success" | "error" | "setup";
  title: string;
  message: string;
}

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "top90", label: "90%+ Match" },
  { id: "connected", label: "Connected" },
];

const EQUALIZER_BARS = [
  { id: "eq-1", peak: 18, rest: 6, duration: 0.72 },
  { id: "eq-2", peak: 24, rest: 10, duration: 0.56 },
  { id: "eq-3", peak: 14, rest: 7, duration: 0.84 },
  { id: "eq-4", peak: 22, rest: 8, duration: 0.62 },
  { id: "eq-5", peak: 16, rest: 5, duration: 0.78 },
];

const focusRingClasses =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]";

const focusRingOnDarkClasses =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function SpinningMusicDisc({
  albumColor,
  reducedMotion,
}: {
  albumColor: string;
  reducedMotion: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-zinc-950 ring-1 ring-white/25",
        !reducedMotion && "animate-[spin_4s_linear_infinite]"
      )}
    >
      <span className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,rgba(255,255,255,0.28)_0deg,transparent_55deg,rgba(255,255,255,0.22)_180deg,transparent_235deg)]" />
      <span
        className={cn(
          "relative flex h-3 w-3 items-center justify-center rounded-full bg-gradient-to-br",
          albumColor
        )}
      >
        <span className="h-1 w-1 rounded-full bg-[#121216] ring-1 ring-white/50" />
      </span>
    </span>
  );
}

function EqualizerBars({
  active,
  barColor,
  reducedMotion,
}: {
  active: boolean;
  barColor: string;
  reducedMotion: boolean;
}) {
  return (
    <div aria-hidden="true" className="flex h-6 shrink-0 items-end gap-1">
      {EQUALIZER_BARS.map((bar) => (
        <motion.span
          key={bar.id}
          animate={
            active && !reducedMotion
              ? {
                  height: [
                    bar.rest,
                    bar.peak,
                    Math.round(bar.peak * 0.55),
                    bar.peak,
                  ],
                }
              : { height: active ? bar.peak * 0.75 : 5 }
          }
          transition={
            active && !reducedMotion
              ? {
                  duration: bar.duration,
                  repeat: Infinity,
                  repeatType: "mirror",
                  ease: "easeInOut",
                }
              : { duration: 0 }
          }
          className={cn(
            "w-1 rounded-full transition-colors",
            active ? barColor : "bg-white/25"
          )}
        />
      ))}
    </div>
  );
}

function computeDynamicMatchPercent(
  twin: MusicTwinProfile,
  activeProfile: UserProfile,
  spotifyConnected: boolean,
  syncedTopTracks: string[]
): number | null {
  if (!spotifyConnected) {
    return null;
  }

  let score = twin.matchPercent - 8;

  const twinTrackText = [
    twin.topTrack.title,
    twin.topTrack.artist,
    ...twin.sharedTracks.flatMap((t) => [t.title, t.artist]),
  ]
    .join(" ")
    .toLowerCase();

  const userTracks =
    syncedTopTracks.length > 0 ? syncedTopTracks : activeProfile.topTracks ?? [];

  let trackOverlap = 0;
  for (const track of userTracks) {
    const tokens = track
      .toLowerCase()
      .split(/[\s\-•·,]+/)
      .filter((token) => token.length >= 3);
    if (tokens.some((token) => twinTrackText.includes(token))) {
      trackOverlap += 1;
    }
  }
  score += Math.min(15, trackOverlap * 5);

  const twinVibeText = [...twin.vibeTags, twin.listeningAura]
    .join(" ")
    .toLowerCase();

  let interestOverlap = 0;
  for (const interest of activeProfile.interests ?? []) {
    const normalized = interest.trim().toLowerCase();
    if (normalized.length >= 3 && twinVibeText.includes(normalized)) {
      interestOverlap += 1;
    }
  }
  score += Math.min(9, interestOverlap * 3);

  if (activeProfile.college === twin.college) {
    score += 3;
  }

  return Math.min(99, Math.max(62, Math.round(score)));
}

function MatchRing({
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
        aria-label="Connect Spotify to see match percentage"
        title="Connect Spotify to see match"
        className="relative flex h-16 w-16 shrink-0 items-center justify-center"
      >
        <svg aria-hidden="true" className="h-16 w-16" viewBox="0 0 60 60">
          <circle
            cx="30"
            cy="30"
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeDasharray="4 4"
            className="text-white/25"
          />
        </svg>
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <SpotifyIcon className="h-5 w-5 text-[#1ED760]" />
        </div>
      </div>
    );
  }

  const offset = circumference - (percent / 100) * circumference;

  return (
    <div
      role="img"
      aria-label={`${percent}% music match`}
      className="relative flex h-16 w-16 shrink-0 items-center justify-center"
    >
      <svg
        aria-hidden="true"
        className="h-16 w-16 -rotate-90"
        viewBox="0 0 60 60"
      >
        <circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="4"
          className="text-white/15"
        />
        <motion.circle
          cx="30"
          cy="30"
          r={radius}
          fill="none"
          stroke={percent >= 90 ? "#F87171" : "#FBBF24"}
          strokeWidth="4"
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
              : { duration: 0.75, ease: [0.22, 1, 0.36, 1] }
          }
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
        <span className="text-sm font-bold leading-none text-white tabular-nums">
          {percent}%
        </span>
      </div>
    </div>
  );
}

function MusicTwinCard({
  twin,
  matchPercent,
  isConnected,
  isPlaying,
  prefersReducedMotion,
  onOpenModal,
  onToggleConnect,
  onTogglePreview,
}: {
  twin: MusicTwinProfile;
  matchPercent: number | null;
  isConnected: boolean;
  isPlaying: boolean;
  prefersReducedMotion: boolean;
  onOpenModal: (twin: MusicTwinProfile) => void;
  onToggleConnect: (twinId: string, twinName: string) => void;
  onTogglePreview: (twinId: string, trackTitle: string) => void;
}) {
  const avatarAccent = useAvatarAccent(twin.avatarUrl);

  return (
    <motion.article
      layout={!prefersReducedMotion}
      initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 }}
      transition={{
        duration: prefersReducedMotion ? 0 : 0.24,
        ease: [0.22, 1, 0.36, 1],
      }}
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("button, a")) return;
        playAsmrSfx("click");
        onOpenModal(twin);
      }}
      style={{
        borderColor: `rgba(${avatarAccent.r}, ${avatarAccent.g}, ${avatarAccent.b}, 0.34)`,
      }}
      className="relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border bg-[#121216] p-5 text-white shadow-lg transition hover:brightness-[1.06]"
    >
      {/* Dynamic avatar-derived smoked-glass glow + top specular sheen */}
      <div
        aria-hidden="true"
        style={{ backgroundImage: buildDarkGlassGlow(avatarAccent) }}
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.05),transparent_32%)]"
      />

      <div className="relative z-10 flex flex-1 flex-col justify-between">
        <div>
          {/* Card Header: Avatar + Identity + Match Ring */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <Image
                src={twin.avatarUrl}
                alt={twin.name}
                width={56}
                height={56}
                unoptimized
                style={{
                  boxShadow: `0 0 0 2px rgba(${avatarAccent.r}, ${avatarAccent.g}, ${avatarAccent.b}, 0.45)`,
                }}
                className="h-14 w-14 shrink-0 rounded-full bg-zinc-900 object-cover"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h3 className="truncate text-base font-bold text-white">
                    <button
                      type="button"
                      onClick={() => {
                        playAsmrSfx("click");
                        onOpenModal(twin);
                      }}
                      aria-label={`View ${twin.name}'s full Music Twin profile`}
                      className={cn(
                        "cursor-pointer truncate rounded-sm text-left text-base font-bold text-white hover:underline",
                        focusRingOnDarkClasses
                      )}
                    >
                      {twin.name}
                    </button>
                  </h3>
                  <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-semibold text-zinc-100">
                    {twin.college}
                  </span>
                </div>
                <p className="truncate text-xs text-zinc-300">
                  {twin.handle} · {twin.course}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                    <SpotifyIcon className="h-3.5 w-3.5" />
                    <span>Spotify</span>
                  </span>
                  <span className="truncate text-xs font-medium text-zinc-200">
                    {twin.listeningAura}
                  </span>
                </div>
              </div>
            </div>

            <MatchRing
              percent={matchPercent}
              reducedMotion={prefersReducedMotion}
            />
          </div>

          {/* Frosted Top Track Mini Player */}
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-3 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <div
                aria-hidden="true"
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-xs",
                  twin.topTrack.albumColor
                )}
              >
                <Music2 className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-300">Top Track</p>
                <p className="truncate text-sm font-bold text-white">
                  {twin.topTrack.title}
                </p>
                <p className="truncate text-xs text-zinc-200 tabular-nums">
                  {twin.topTrack.artist} · {twin.topTrack.duration}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {isPlaying && (
                <EqualizerBars
                  active
                  barColor="bg-emerald-400"
                  reducedMotion={prefersReducedMotion}
                />
              )}
              <button
                type="button"
                aria-pressed={isPlaying}
                onClick={() => onTogglePreview(twin.id, twin.topTrack.title)}
                aria-label={
                  isPlaying
                    ? `Pause ${twin.topTrack.title}`
                    : `Preview ${twin.topTrack.title}`
                }
                className={cn(
                  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200",
                  focusRingOnDarkClasses
                )}
              >
                {isPlaying ? (
                  <Pause
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Play
                    aria-hidden="true"
                    className="ml-0.5 h-4 w-4"
                    strokeWidth={1.75}
                  />
                )}
              </button>
            </div>
          </div>

          {/* Frosted Shared Tracks */}
          <div className="mt-3.5 space-y-1.5">
            <p className="text-xs font-medium text-zinc-300">Shared Tracks</p>
            <div className="divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/[0.05] backdrop-blur-md">
              {twin.sharedTracks.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SpinningMusicDisc
                      albumColor={track.albumColor}
                      reducedMotion={prefersReducedMotion}
                    />
                    <span className="truncate font-semibold text-white">
                      {track.title}
                    </span>
                    <span className="truncate text-zinc-300">
                      · {track.artist}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-zinc-200 tabular-nums">
                    {track.duration}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Glassy Vibe Tags */}
          <div className="mt-3.5 flex flex-wrap gap-2">
            {twin.vibeTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-zinc-100"
              >
                #{tag}
              </span>
            ))}
          </div>
        </div>

        {/* Action Footer */}
        <div className="mt-5 grid grid-cols-1 gap-2 border-t border-white/15 pt-4 sm:grid-cols-3">
          <button
            type="button"
            aria-pressed={isConnected}
            onClick={() => onToggleConnect(twin.id, twin.name)}
            className={cn(
              "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition",
              focusRingOnDarkClasses,
              isConnected
                ? "border border-emerald-400/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30"
                : "bg-white text-zinc-950 hover:bg-zinc-200"
            )}
          >
            {isConnected ? (
              <>
                <Check
                  aria-hidden="true"
                  className="h-4 w-4"
                  strokeWidth={1.75}
                />
                <span>Connected</span>
              </>
            ) : (
              <>
                <UserPlus
                  aria-hidden="true"
                  className="h-4 w-4"
                  strokeWidth={1.5}
                />
                <span>Connect</span>
              </>
            )}
          </button>

          <Link
            href="/tap-id"
            onClick={() => playAsmrSfx("click")}
            className={cn(
              "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20",
              focusRingOnDarkClasses
            )}
          >
            <IdCard
              aria-hidden="true"
              className="h-4 w-4 text-zinc-100"
              strokeWidth={1.5}
            />
            <span>Tap ID Check</span>
          </Link>

          <Link
            href="/messages"
            onClick={() => playAsmrSfx("click")}
            className={cn(
              "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20",
              focusRingOnDarkClasses
            )}
          >
            <MessageCircle
              aria-hidden="true"
              className="h-4 w-4 text-zinc-100"
              strokeWidth={1.5}
            />
            <span>Message</span>
          </Link>
        </div>
      </div>
    </motion.article>
  );
}

function MusicTwinDetailModal({
  twin,
  matchPercent,
  isConnected,
  isPlaying,
  prefersReducedMotion,
  onClose,
  onConnectSpotify,
  onToggleConnect,
  onTogglePreview,
}: {
  twin: MusicTwinProfile;
  matchPercent: number | null;
  isConnected: boolean;
  isPlaying: boolean;
  prefersReducedMotion: boolean;
  onClose: () => void;
  onConnectSpotify: () => void;
  onToggleConnect: (twinId: string, twinName: string) => void;
  onTogglePreview: (twinId: string, trackTitle: string) => void;
}) {
  const avatarAccent = useAvatarAccent(twin.avatarUrl);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  const progressColor = `rgb(${avatarAccent.r}, ${avatarAccent.g}, ${avatarAccent.b})`;

  return (
    <motion.div
      key="music-twin-modal-backdrop"
      initial={prefersReducedMotion ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="music-twin-modal-title"
        initial={
          prefersReducedMotion ? false : { opacity: 0, scale: 0.95, y: 10 }
        }
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={
          prefersReducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 8 }
        }
        transition={{
          duration: prefersReducedMotion ? 0 : 0.22,
          ease: [0.22, 1, 0.36, 1],
        }}
        onClick={(event) => event.stopPropagation()}
        style={{
          borderColor: `rgba(${avatarAccent.r}, ${avatarAccent.g}, ${avatarAccent.b}, 0.42)`,
        }}
        className="relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-3xl border bg-[#121216] text-white shadow-2xl"
      >
        {/* Dynamic avatar-derived smoked-glass glow + top specular sheen */}
        <div
          aria-hidden="true"
          style={{ backgroundImage: buildDarkGlassGlow(avatarAccent) }}
          className="pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_32%)]"
        />

        {/* Header Bar */}
        <div className="relative z-10 flex items-center justify-between gap-3 border-b border-white/15 px-5 py-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
              <SpotifyIcon className="h-3.5 w-3.5" />
              <span>Spotify</span>
            </span>
            <span className="text-xs font-semibold text-zinc-200 tabular-nums">
              {twin.rfidCode}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              playAsmrSfx("click");
              onClose();
            }}
            aria-label="Close modal"
            className={cn(
              "inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20",
              focusRingOnDarkClasses
            )}
          >
            <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Scrollable Modal Body */}
        <div className="subtle-scrollbar relative z-10 flex-1 space-y-5 overflow-y-auto p-5">
          {/* Identity Hero */}
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Image
                src={twin.avatarUrl}
                alt={twin.name}
                width={80}
                height={80}
                unoptimized
                style={{
                  boxShadow: `0 0 0 3px rgba(${avatarAccent.r}, ${avatarAccent.g}, ${avatarAccent.b}, 0.5)`,
                }}
                className="h-20 w-20 shrink-0 rounded-full bg-zinc-900 object-cover"
              />
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2
                    id="music-twin-modal-title"
                    className="text-xl font-bold tracking-tight text-white"
                  >
                    {twin.name}
                  </h2>
                  <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-semibold text-zinc-100">
                    {twin.college}
                  </span>
                </div>
                <p className="text-xs font-medium text-zinc-300">
                  {twin.handle} · {twin.course}
                </p>
                <p className="text-xs font-medium text-zinc-200">
                  {twin.listeningAura}
                </p>
              </div>
            </div>

            <MatchRing
              percent={matchPercent}
              reducedMotion={prefersReducedMotion}
            />
          </div>

          {/* Taste Match Progress Bar or Connect Prompt */}
          {matchPercent !== null ? (
            <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur-md">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-zinc-200">
                  Music Taste Compatibility
                </span>
                <span className="font-bold text-white tabular-nums">
                  {matchPercent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-valuenow={matchPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label="Music taste compatibility"
                className="mt-2.5 h-2.5 w-full overflow-hidden rounded-full bg-white/15"
              >
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { width: `${matchPercent}%` }
                      : { width: 0 }
                  }
                  animate={{ width: `${matchPercent}%` }}
                  transition={
                    prefersReducedMotion
                      ? { duration: 0 }
                      : { duration: 0.65, ease: [0.22, 1, 0.36, 1] }
                  }
                  style={{
                    backgroundImage: `linear-gradient(90deg, ${progressColor}, #F87171)`,
                  }}
                  className="h-full rounded-full"
                />
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur-md">
              <div className="flex items-start gap-2.5">
                <SpotifyIcon className="mt-0.5 h-5 w-5 shrink-0 text-[#1ED760]" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-white">
                    Connect Spotify to see your match
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                    Sign in with your Spotify account to calculate your real
                    music taste compatibility with {twin.name}.
                  </p>
                  <button
                    type="button"
                    onClick={onConnectSpotify}
                    className={cn(
                      "mt-3 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/15 bg-[#147D39] px-5 text-xs font-semibold text-white transition hover:bg-[#199445]",
                      focusRingOnDarkClasses
                    )}
                  >
                    <SpotifyIcon className="h-4 w-4" />
                    <span>Connect Spotify</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Frosted Top Track Mini Player */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-3.5 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <div
                aria-hidden="true"
                className={cn(
                  "flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-xs",
                  twin.topTrack.albumColor
                )}
              >
                <Music2 className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-300">Top Track</p>
                <p className="truncate text-sm font-bold text-white">
                  {twin.topTrack.title}
                </p>
                <p className="truncate text-xs text-zinc-200 tabular-nums">
                  {twin.topTrack.artist} · {twin.topTrack.duration}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {isPlaying && (
                <EqualizerBars
                  active
                  barColor="bg-emerald-400"
                  reducedMotion={prefersReducedMotion}
                />
              )}
              <button
                type="button"
                aria-pressed={isPlaying}
                onClick={() => onTogglePreview(twin.id, twin.topTrack.title)}
                aria-label={
                  isPlaying
                    ? `Pause ${twin.topTrack.title}`
                    : `Preview ${twin.topTrack.title}`
                }
                className={cn(
                  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200",
                  focusRingOnDarkClasses
                )}
              >
                {isPlaying ? (
                  <Pause
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Play
                    aria-hidden="true"
                    className="ml-0.5 h-4 w-4"
                    strokeWidth={1.75}
                  />
                )}
              </button>
            </div>
          </div>

          {/* Frosted Shared Tracks List */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-zinc-200">
              Shared Tracks ({twin.sharedTracks.length})
            </h3>
            <div className="divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/[0.05] backdrop-blur-md">
              {twin.sharedTracks.map((track) => (
                <div
                  key={track.id}
                  className="flex items-center justify-between gap-2 px-3.5 py-3 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <SpinningMusicDisc
                      albumColor={track.albumColor}
                      reducedMotion={prefersReducedMotion}
                    />
                    <span className="truncate font-semibold text-white">
                      {track.title}
                    </span>
                    <span className="truncate text-zinc-300">
                      · {track.artist}
                    </span>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-zinc-200 tabular-nums">
                    {track.duration}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Glassy Vibe Tags */}
          <div className="space-y-2">
            <h3 className="text-xs font-semibold text-zinc-200">Vibe Tags</h3>
            <div className="flex flex-wrap gap-2">
              {twin.vibeTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-zinc-100"
                >
                  #{tag}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Fixed Bottom Action Footer */}
        <div className="relative z-10 grid grid-cols-1 gap-2 border-t border-white/15 bg-[#121216]/95 p-4 backdrop-blur-md sm:grid-cols-3">
          <button
            type="button"
            aria-pressed={isConnected}
            onClick={() => onToggleConnect(twin.id, twin.name)}
            className={cn(
              "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition",
              focusRingOnDarkClasses,
              isConnected
                ? "border border-emerald-400/45 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30"
                : "bg-white text-zinc-950 hover:bg-zinc-200"
            )}
          >
            {isConnected ? (
              <>
                <Check
                  aria-hidden="true"
                  className="h-4 w-4"
                  strokeWidth={1.75}
                />
                <span>Connected</span>
              </>
            ) : (
              <>
                <UserPlus
                  aria-hidden="true"
                  className="h-4 w-4"
                  strokeWidth={1.5}
                />
                <span>Connect</span>
              </>
            )}
          </button>

          <Link
            href="/tap-id"
            onClick={() => playAsmrSfx("click")}
            className={cn(
              "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20",
              focusRingOnDarkClasses
            )}
          >
            <IdCard
              aria-hidden="true"
              className="h-4 w-4 text-zinc-100"
              strokeWidth={1.5}
            />
            <span>Tap ID Check</span>
          </Link>

          <Link
            href="/messages"
            onClick={() => playAsmrSfx("click")}
            className={cn(
              "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/20",
              focusRingOnDarkClasses
            )}
          >
            <MessageCircle
              aria-hidden="true"
              className="h-4 w-4 text-zinc-100"
              strokeWidth={1.5}
            />
            <span>Message</span>
          </Link>
        </div>
      </motion.div>
    </motion.div>
  );
}

function resolveCardAccent(
  avatarAccent: AvatarAccent,
  accentTheme: MusicCardAccentTheme
): AvatarAccent {
  if (accentTheme === "auto") return avatarAccent;
  const preset = ACCENT_THEME_PRESETS.find((item) => item.id === accentTheme);
  return preset?.rgb ?? avatarAccent;
}

function YourMusicCard({
  profile,
  card,
  spotifyConnected,
  isPlaying,
  prefersReducedMotion,
  onEdit,
  onTogglePreview,
}: {
  profile: UserProfile;
  card: UserMusicCard;
  spotifyConnected: boolean;
  isPlaying: boolean;
  prefersReducedMotion: boolean;
  onEdit: () => void;
  onTogglePreview: (twinId: string, trackTitle: string) => void;
}) {
  const avatarAccent = useAvatarAccent(
    profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl
  );
  const resolvedAccent = resolveCardAccent(avatarAccent, card.accentTheme);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();

  return (
    <article
      aria-label="Your Music Card"
      onClick={(event) => {
        if ((event.target as HTMLElement).closest("button, a")) return;
        playAsmrSfx("click");
        onEdit();
      }}
      style={{
        borderColor: `rgba(${resolvedAccent.r}, ${resolvedAccent.g}, ${resolvedAccent.b}, 0.42)`,
      }}
      className="relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border bg-[#121216] p-5 text-white shadow-lg transition hover:brightness-[1.05] sm:p-6"
    >
      <div
        aria-hidden="true"
        style={{ backgroundImage: buildDarkGlassGlow(resolvedAccent) }}
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_36%)]"
      />

      <div className="relative z-10 flex flex-1 flex-col justify-between">
        <div>
          {/* Card Header */}
          <div className="flex items-start justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3.5">
              <Image
                src={profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl}
                alt={fullName}
                width={56}
                height={56}
                unoptimized
                style={{
                  boxShadow: `0 0 0 2px rgba(${resolvedAccent.r}, ${resolvedAccent.g}, ${resolvedAccent.b}, 0.55)`,
                }}
                className="h-14 w-14 shrink-0 rounded-full bg-zinc-900 object-cover"
              />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h2 className="truncate text-base font-bold text-white">
                    {fullName}
                  </h2>
                  <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-semibold text-zinc-100">
                    {profile.college}
                  </span>
                </div>
                <p className="truncate text-xs text-zinc-300">
                  {profile.handle} · {profile.course}
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-2">
                  {spotifyConnected && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                      <SpotifyIcon className="h-3.5 w-3.5" />
                      <span>Spotify</span>
                    </span>
                  )}
                  <span className="truncate text-xs font-medium text-zinc-200">
                    {card.listeningAura}
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playAsmrSfx("click");
                onEdit();
              }}
              aria-label="Edit your Music Card"
              className={cn(
                "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 text-xs font-semibold text-white transition hover:bg-white/20",
                focusRingOnDarkClasses
              )}
            >
              <Pencil
                aria-hidden="true"
                className="h-3.5 w-3.5"
                strokeWidth={1.5}
              />
              <span>Edit Card</span>
            </button>
          </div>

          {/* Frosted Top Track Mini Player */}
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-3 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <div
                aria-hidden="true"
                className={cn(
                  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-xs",
                  card.topTrack.albumColor
                )}
              >
                <Music2 className="h-5 w-5" strokeWidth={1.5} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-medium text-zinc-300">Top Track</p>
                <p className="truncate text-sm font-bold text-white">
                  {card.topTrack.title}
                </p>
                <p className="truncate text-xs text-zinc-200 tabular-nums">
                  {card.topTrack.artist} · {card.topTrack.duration}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {isPlaying && (
                <EqualizerBars
                  active
                  barColor="bg-emerald-400"
                  reducedMotion={prefersReducedMotion}
                />
              )}
              <button
                type="button"
                aria-pressed={isPlaying}
                onClick={() =>
                  onTogglePreview("my-music-card", card.topTrack.title)
                }
                aria-label={
                  isPlaying
                    ? `Pause ${card.topTrack.title}`
                    : `Preview ${card.topTrack.title}`
                }
                className={cn(
                  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200",
                  focusRingOnDarkClasses
                )}
              >
                {isPlaying ? (
                  <Pause
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Play
                    aria-hidden="true"
                    className="ml-0.5 h-4 w-4"
                    strokeWidth={1.75}
                  />
                )}
              </button>
            </div>
          </div>

          {/* On Repeat List */}
          <div className="mt-3.5 space-y-1.5">
            <p className="text-xs font-medium text-zinc-300">On Repeat</p>
            {card.favoriteTracks.length > 0 ? (
              <div className="divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/[0.05] backdrop-blur-md">
                {card.favoriteTracks.map((track) => (
                  <div
                    key={track.id}
                    className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <SpinningMusicDisc
                        albumColor={track.albumColor}
                        reducedMotion={prefersReducedMotion}
                      />
                      <span className="truncate font-semibold text-white">
                        {track.title}
                      </span>
                      <span className="truncate text-zinc-300">
                        · {track.artist}
                      </span>
                    </div>
                    <span className="shrink-0 text-xs font-medium text-zinc-200 tabular-nums">
                      {track.duration}
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playAsmrSfx("click");
                  onEdit();
                }}
                className={cn(
                  "flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.05] px-3 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10",
                  focusRingOnDarkClasses
                )}
              >
                <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                <span>Add favorite tracks</span>
              </button>
            )}
          </div>
        </div>

        {/* Vibe Tags */}
        {card.vibeTags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {card.vibeTags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-zinc-100"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}

function EditMusicCardModal({
  profile,
  initialCard,
  spotifyConnected,
  spotifyAura,
  syncedTracks,
  prefersReducedMotion,
  onClose,
  onSaved,
}: {
  profile: UserProfile;
  initialCard: UserMusicCard;
  spotifyConnected: boolean;
  spotifyAura: string | null;
  syncedTracks: string[];
  prefersReducedMotion: boolean;
  onClose: () => void;
  onSaved: (savedProfile: UserProfile, savedCard: UserMusicCard) => void;
}) {
  const avatarAccent = useAvatarAccent(
    profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl
  );
  const [draftAura, setDraftAura] = useState(initialCard.listeningAura);
  const [draftTopTrack, setDraftTopTrack] = useState<UserMusicCardTrack>({
    ...initialCard.topTrack,
  });
  const [draftFavorites, setDraftFavorites] = useState<UserMusicCardTrack[]>(
    initialCard.favoriteTracks.map((track) => ({ ...track }))
  );
  const [draftTags, setDraftTags] = useState<string[]>([...initialCard.vibeTags]);
  const [customTagInput, setCustomTagInput] = useState("");
  const [draftTheme, setDraftTheme] = useState<MusicCardAccentTheme>(
    initialCard.accentTheme
  );
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, saving]);

  const previewAccent = resolveCardAccent(avatarAccent, draftTheme);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();

  const availableTags = useMemo(() => {
    const seen = new Set<string>();
    const list: string[] = [];
    for (const tag of [...SUGGESTED_VIBE_TAGS, ...draftTags]) {
      const cleaned = tag.replace(/^#+/, "").trim();
      const key = cleaned.toLowerCase();
      if (!cleaned || seen.has(key)) continue;
      seen.add(key);
      list.push(cleaned);
    }
    return list;
  }, [draftTags]);

  function handleImportSpotify() {
    if (syncedTracks.length === 0) return;
    playAsmrSfx("select");
    const parsed = syncedTracks.slice(0, 5).map((entry, idx) =>
      parseTrackString(entry, idx)
    );
    if (parsed[0]) {
      setDraftTopTrack(parsed[0]);
    }
    setDraftFavorites(parsed.slice(1, 5));
    if (spotifyAura?.trim()) {
      setDraftAura(spotifyAura.trim().slice(0, 60));
    }
    setFormError(null);
  }

  function handleAddFavoriteTrack() {
    if (draftFavorites.length >= 4) return;
    playAsmrSfx("tap");
    const nextIndex = draftFavorites.length + 1;
    setDraftFavorites((prev) => [
      ...prev,
      {
        id: `track-${Date.now()}-${nextIndex}`,
        title: "",
        artist: "",
        duration: "3:30",
        albumColor:
          ALBUM_COLOR_PRESETS[nextIndex % ALBUM_COLOR_PRESETS.length].gradient,
      },
    ]);
  }

  function handleUpdateFavoriteTrack(
    id: string,
    patch: Partial<UserMusicCardTrack>
  ) {
    setDraftFavorites((prev) =>
      prev.map((track) => (track.id === id ? { ...track, ...patch } : track))
    );
  }

  function handleRemoveFavoriteTrack(id: string) {
    playAsmrSfx("tap");
    setDraftFavorites((prev) => prev.filter((track) => track.id !== id));
  }

  function handleToggleTag(tag: string) {
    playAsmrSfx("tap");
    setDraftTags((prev) => {
      const exists = prev.some((t) => t.toLowerCase() === tag.toLowerCase());
      if (exists) {
        return prev.filter((t) => t.toLowerCase() !== tag.toLowerCase());
      }
      if (prev.length >= 6) {
        setFormError("You can select up to 6 vibe tags.");
        return prev;
      }
      setFormError(null);
      return [...prev, tag];
    });
  }

  function handleAddCustomTag() {
    const cleaned = customTagInput.replace(/^#+/, "").trim().slice(0, 28);
    if (!cleaned) return;
    if (draftTags.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setCustomTagInput("");
      return;
    }
    if (draftTags.length >= 6) {
      setFormError("You can select up to 6 vibe tags.");
      return;
    }
    playAsmrSfx("tap");
    setDraftTags((prev) => [...prev, cleaned]);
    setCustomTagInput("");
    setFormError(null);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const trimmedAura = draftAura.trim();
    const trimmedTopTitle = draftTopTrack.title.trim();
    const trimmedTopArtist = draftTopTrack.artist.trim();

    if (!trimmedAura) {
      setFormError("Listening aura is required.");
      return;
    }
    if (!trimmedTopTitle || !trimmedTopArtist) {
      setFormError("Top track title and artist are required.");
      return;
    }

    const cleanedFavorites: UserMusicCardTrack[] = [];
    for (let i = 0; i < draftFavorites.length; i += 1) {
      const row = draftFavorites[i];
      const title = row.title.trim();
      const artist = row.artist.trim();
      if (!title && !artist) continue;
      if (!title || !artist) {
        setFormError(
          `On Repeat track ${i + 1} needs both a title and an artist.`
        );
        return;
      }
      cleanedFavorites.push({
        ...row,
        title,
        artist,
        duration: row.duration.trim() || "3:30",
      });
    }

    setSaving(true);
    try {
      const res = await fetch("/api/music/card", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          listeningAura: trimmedAura,
          topTrack: {
            id: "top-track",
            title: trimmedTopTitle,
            artist: trimmedTopArtist,
            duration: draftTopTrack.duration.trim() || "3:30",
            albumColor: draftTopTrack.albumColor,
          },
          favoriteTracks: cleanedFavorites,
          vibeTags: draftTags,
          accentTheme: draftTheme,
        }),
      });

      const data = (await res.json()) as {
        ok?: boolean;
        profile?: UserProfile;
        musicCard?: UserMusicCard;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.profile || !data.musicCard) {
        setFormError(
          data.error ?? "Unable to save your Music Card. Please try again."
        );
        setSaving(false);
        return;
      }

      playAsmrSfx("select");
      onSaved(data.profile, data.musicCard);
    } catch {
      setFormError(
        "Network error while saving your Music Card. Please try again."
      );
      setSaving(false);
    }
  }

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-music-card-title"
        initial={
          prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 20, scale: 0.98 }
        }
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={
          prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16, scale: 0.98 }
        }
        transition={{
          duration: prefersReducedMotion ? 0 : 0.22,
          ease: [0.22, 1, 0.36, 1],
        }}
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-zinc-200 bg-white shadow-2xl sm:rounded-3xl"
      >
        {/* Sticky Header */}
        <div className="flex items-center justify-between gap-3 border-b border-zinc-200 px-5 py-4">
          <h2
            id="edit-music-card-title"
            className="text-lg font-bold tracking-tight text-zinc-950"
          >
            Edit Music Card
          </h2>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            aria-label="Close edit Music Card modal"
            className={cn(
              "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-900 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50",
              focusRingClasses
            )}
          >
            <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col"
        >
          {/* Scrollable Body */}
          <div className="subtle-scrollbar flex-1 space-y-6 overflow-y-auto px-5 py-5">
            {/* Live Smoked-Glass Card Preview */}
            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-800">
                Live Preview
              </p>
              <div
                style={{
                  borderColor: `rgba(${previewAccent.r}, ${previewAccent.g}, ${previewAccent.b}, 0.45)`,
                }}
                className="relative overflow-hidden rounded-3xl border bg-[#121216] p-4 text-white shadow-md sm:p-5"
              >
                <div
                  aria-hidden="true"
                  style={{ backgroundImage: buildDarkGlassGlow(previewAccent) }}
                  className="pointer-events-none absolute inset-0"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_36%)]"
                />
                <div className="relative z-10 space-y-3">
                  <div className="flex items-center gap-3">
                    <Image
                      src={profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl}
                      alt={fullName}
                      width={44}
                      height={44}
                      unoptimized
                      style={{
                        boxShadow: `0 0 0 2px rgba(${previewAccent.r}, ${previewAccent.g}, ${previewAccent.b}, 0.55)`,
                      }}
                      className="h-11 w-11 shrink-0 rounded-full object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {fullName}
                      </p>
                      <p className="truncate text-xs text-zinc-200">
                        {draftAura.trim() || "Campus Rotation"}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-2.5">
                    <div
                      aria-hidden="true"
                      className={cn(
                        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white",
                        draftTopTrack.albumColor
                      )}
                    >
                      <Music2 className="h-4 w-4" strokeWidth={1.5} />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-white">
                        {draftTopTrack.title.trim() || "Your Top Track"}
                      </p>
                      <p className="truncate text-xs text-zinc-200 tabular-nums">
                        {draftTopTrack.artist.trim() || "Artist Name"} ·{" "}
                        {draftTopTrack.duration.trim() || "3:30"}
                      </p>
                    </div>
                  </div>

                  {draftFavorites.some((t) => t.title.trim()) && (
                    <div className="flex flex-wrap gap-2">
                      {draftFavorites
                        .filter((t) => t.title.trim())
                        .slice(0, 4)
                        .map((track) => (
                          <span
                            key={track.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-zinc-100"
                          >
                            <SpinningMusicDisc
                              albumColor={track.albumColor}
                              reducedMotion={prefersReducedMotion}
                            />
                            <span className="max-w-[140px] truncate">
                              {track.title.trim()}
                            </span>
                          </span>
                        ))}
                    </div>
                  )}

                  {draftTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {draftTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-zinc-100"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {spotifyConnected && syncedTracks.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <span className="text-xs font-medium text-emerald-950">
                  Pull your synced Spotify top tracks and listening aura into
                  this card.
                </span>
                <button
                  type="button"
                  onClick={handleImportSpotify}
                  className={cn(
                    "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-[#147D39] px-4 text-xs font-semibold text-white transition hover:bg-[#0F642C]",
                    focusRingClasses
                  )}
                >
                  <SpotifyIcon className="h-3.5 w-3.5" />
                  <span>Import from Spotify</span>
                </button>
              </div>
            )}

            {/* Card Glow Theme */}
            <fieldset>
              <legend className="mb-2 text-xs font-semibold text-zinc-900">
                Card Glow Theme
              </legend>
              <div
                role="radiogroup"
                aria-label="Card Glow Theme"
                className="grid grid-cols-2 gap-2 sm:grid-cols-3"
              >
                {ACCENT_THEME_PRESETS.map((preset) => {
                  const selected = draftTheme === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => {
                        playAsmrSfx("tap");
                        setDraftTheme(preset.id);
                      }}
                      className={cn(
                        "inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border px-3 text-xs font-semibold transition",
                        focusRingClasses,
                        selected
                          ? "border-[#7B1113] bg-rose-50 text-zinc-950"
                          : "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-500"
                      )}
                    >
                      <span
                        aria-hidden="true"
                        style={{ backgroundColor: preset.swatchHex }}
                        className="h-4 w-4 shrink-0 rounded-full ring-1 ring-black/15"
                      />
                      <span className="truncate">{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            {/* Listening Aura */}
            <label className="block">
              <span className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-900">
                <span className="inline-flex items-center gap-1.5">
                  <Sparkles
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[#7B1113]"
                    strokeWidth={1.5}
                  />
                  <span>Listening Aura</span>
                </span>
                <span className="font-normal text-zinc-600 tabular-nums">
                  {draftAura.length}/60
                </span>
              </span>
              <input
                type="text"
                required
                maxLength={60}
                value={draftAura}
                onChange={(e) => setDraftAura(e.target.value)}
                placeholder="e.g. Midnight OPM & Lo-Fi"
                className={cn(
                  "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-zinc-50 px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-600 focus-visible:border-zinc-950 focus-visible:bg-white sm:text-sm",
                  focusRingClasses
                )}
              />
            </label>

            {/* Top Track */}
            <fieldset className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-4">
              <legend className="px-1 text-xs font-semibold text-zinc-900">
                Top Track
              </legend>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-zinc-800">
                    Song Title
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={draftTopTrack.title}
                    onChange={(e) =>
                      setDraftTopTrack((prev) => ({
                        ...prev,
                        title: e.target.value,
                      }))
                    }
                    placeholder="e.g. Palagi"
                    className={cn(
                      "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-600 sm:text-sm",
                      focusRingClasses
                    )}
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-zinc-800">
                    Artist
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={draftTopTrack.artist}
                    onChange={(e) =>
                      setDraftTopTrack((prev) => ({
                        ...prev,
                        artist: e.target.value,
                      }))
                    }
                    placeholder="e.g. TJ Monterde"
                    className={cn(
                      "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-600 sm:text-sm",
                      focusRingClasses
                    )}
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[120px_1fr]">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-zinc-800">
                    Duration
                  </span>
                  <input
                    type="text"
                    maxLength={12}
                    value={draftTopTrack.duration}
                    onChange={(e) =>
                      setDraftTopTrack((prev) => ({
                        ...prev,
                        duration: e.target.value,
                      }))
                    }
                    placeholder="3:38"
                    className={cn(
                      "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-950 tabular-nums placeholder:text-zinc-600 sm:text-sm",
                      focusRingClasses
                    )}
                  />
                </label>

                <div>
                  <span className="mb-1 block text-xs font-medium text-zinc-800">
                    Cover Gradient
                  </span>
                  <div className="flex min-h-[44px] flex-wrap items-center gap-2">
                    {ALBUM_COLOR_PRESETS.map((preset) => {
                      const active =
                        draftTopTrack.albumColor === preset.gradient;
                      return (
                        <button
                          key={preset.id}
                          type="button"
                          aria-pressed={active}
                          aria-label={preset.label}
                          title={preset.label}
                          onClick={() => {
                            playAsmrSfx("tap");
                            setDraftTopTrack((prev) => ({
                              ...prev,
                              albumColor: preset.gradient,
                            }));
                          }}
                          className={cn(
                            "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br transition",
                            preset.gradient,
                            focusRingClasses,
                            active
                              ? "ring-2 ring-zinc-950 ring-offset-2"
                              : "opacity-80 hover:opacity-100"
                          )}
                        >
                          {active && (
                            <Check
                              aria-hidden="true"
                              className="h-4 w-4 text-white"
                              strokeWidth={2.5}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </fieldset>

            {/* On Repeat Tracks */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-900">
                  On Repeat Tracks ({draftFavorites.length}/4)
                </span>
                {draftFavorites.length < 4 && (
                  <button
                    type="button"
                    onClick={handleAddFavoriteTrack}
                    className={cn(
                      "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-400 bg-white px-3.5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-50",
                      focusRingClasses
                    )}
                  >
                    <Plus
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                      strokeWidth={1.75}
                    />
                    <span>Add track</span>
                  </button>
                )}
              </div>

              {draftFavorites.length === 0 ? (
                <p className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-3 text-xs text-zinc-700">
                  No On Repeat tracks yet. Add up to 4 songs to show as spinning
                  discs on your card.
                </p>
              ) : (
                <div className="space-y-3">
                  {draftFavorites.map((track, index) => (
                    <div
                      key={track.id}
                      className="space-y-2.5 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-800">
                          Track {index + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleRemoveFavoriteTrack(track.id)}
                          aria-label={`Remove track ${index + 1}`}
                          className={cn(
                            "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-rose-50 hover:text-[#7B1113]",
                            focusRingClasses
                          )}
                        >
                          <Trash2
                            aria-hidden="true"
                            className="h-4 w-4"
                            strokeWidth={1.5}
                          />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_92px]">
                        <input
                          type="text"
                          maxLength={80}
                          value={track.title}
                          aria-label={`Track ${index + 1} title`}
                          onChange={(e) =>
                            handleUpdateFavoriteTrack(track.id, {
                              title: e.target.value,
                            })
                          }
                          placeholder="Song title"
                          className={cn(
                            "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-600 sm:text-sm",
                            focusRingClasses
                          )}
                        />
                        <input
                          type="text"
                          maxLength={80}
                          value={track.artist}
                          aria-label={`Track ${index + 1} artist`}
                          onChange={(e) =>
                            handleUpdateFavoriteTrack(track.id, {
                              artist: e.target.value,
                            })
                          }
                          placeholder="Artist"
                          className={cn(
                            "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-600 sm:text-sm",
                            focusRingClasses
                          )}
                        />
                        <input
                          type="text"
                          maxLength={12}
                          value={track.duration}
                          aria-label={`Track ${index + 1} duration`}
                          onChange={(e) =>
                            handleUpdateFavoriteTrack(track.id, {
                              duration: e.target.value,
                            })
                          }
                          placeholder="3:30"
                          className={cn(
                            "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-white px-3 py-2 text-base text-zinc-950 tabular-nums placeholder:text-zinc-600 sm:text-sm",
                            focusRingClasses
                          )}
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {ALBUM_COLOR_PRESETS.map((preset) => {
                          const active = track.albumColor === preset.gradient;
                          return (
                            <button
                              key={preset.id}
                              type="button"
                              aria-pressed={active}
                              aria-label={`Track ${index + 1} disc color: ${preset.label}`}
                              onClick={() => {
                                playAsmrSfx("tap");
                                handleUpdateFavoriteTrack(track.id, {
                                  albumColor: preset.gradient,
                                });
                              }}
                              className={cn(
                                "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full bg-gradient-to-br transition",
                                preset.gradient,
                                focusRingClasses,
                                active
                                  ? "ring-2 ring-zinc-950 ring-offset-2"
                                  : "opacity-80 hover:opacity-100"
                              )}
                            >
                              {active && (
                                <Check
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-white"
                                  strokeWidth={2.5}
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Vibe Tags */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-900">
                  Vibe Tags
                </span>
                <span className="text-xs text-zinc-600 tabular-nums">
                  {draftTags.length}/6 selected
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {availableTags.map((tag) => {
                  const selected = draftTags.some(
                    (item) => item.toLowerCase() === tag.toLowerCase()
                  );
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleToggleTag(tag)}
                      className={cn(
                        "inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition",
                        focusRingClasses,
                        selected
                          ? "border-[#7B1113] bg-[#7B1113] text-white"
                          : "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-500"
                      )}
                    >
                      {selected && (
                        <Check
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                          strokeWidth={1.75}
                        />
                      )}
                      <span>#{tag}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <label htmlFor="custom-vibe-tag" className="sr-only">
                  Add a custom vibe tag
                </label>
                <input
                  id="custom-vibe-tag"
                  type="text"
                  maxLength={28}
                  value={customTagInput}
                  onChange={(e) => setCustomTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      handleAddCustomTag();
                    }
                  }}
                  placeholder="Add custom vibe tag..."
                  className={cn(
                    "min-h-[44px] flex-1 rounded-xl border border-zinc-400 bg-zinc-50 px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-600 focus-visible:bg-white sm:text-sm",
                    focusRingClasses
                  )}
                />
                <button
                  type="button"
                  onClick={handleAddCustomTag}
                  className={cn(
                    "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800",
                    focusRingClasses
                  )}
                >
                  <Plus
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                  />
                  <span>Add</span>
                </button>
              </div>
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900"
              >
                {formError}
              </p>
            )}
          </div>

          {/* Sticky Footer */}
          <div className="flex items-center justify-end gap-2.5 border-t border-zinc-200 bg-zinc-50 px-5 py-3.5">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className={cn(
                "inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-400 bg-white px-5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-60",
                focusRingClasses
              )}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className={cn(
                "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-6 text-xs font-semibold text-white transition hover:bg-[#5E0D0F] disabled:cursor-not-allowed disabled:opacity-60",
                focusRingClasses
              )}
            >
              {saving && (
                <Loader2
                  aria-hidden="true"
                  className="h-4 w-4 animate-spin"
                  strokeWidth={1.5}
                />
              )}
              <span>{saving ? "Saving..." : "Save Music Card"}</span>
            </button>
          </div>
        </form>
      </motion.div>
    </motion.div>
  );
}

export function MusicTwinExperience() {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const activeProfile = storedProfile ?? DEMO_USER_PROFILE;

  const [spotifyStatus, setSpotifyStatus] = useState<SpotifyStatusState>({
    loaded: false,
    configured: false,
    connected: false,
    redirectUri: "",
    displayName: null,
    topArtists: [],
    topTracks: [],
    listeningAura: null,
  });
  const [spotifyBusy, setSpotifyBusy] = useState(false);
  const [spotifyFeedback, setSpotifyFeedback] =
    useState<SpotifyFeedbackState | null>(null);

  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [playingTwinId, setPlayingTwinId] = useState<string | null>(null);
  const [connectedTwins, setConnectedTwins] = useState<Record<string, boolean>>(
    () => {
      const initial: Record<string, boolean> = {};
      for (const twin of SEED_MUSIC_TWINS) {
        initial[twin.id] = twin.connected;
      }
      return initial;
    }
  );
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [selectedTwin, setSelectedTwin] = useState<MusicTwinProfile | null>(
    null
  );
  const [isEditCardOpen, setIsEditCardOpen] = useState(false);

  // Sync real Spotify OAuth status and handle redirect query params on mount
  useEffect(() => {
    let cancelled = false;

    const url = new URL(window.location.href);
    const resultParam = url.searchParams.get("spotify");
    if (resultParam) {
      url.searchParams.delete("spotify");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }

    async function loadSpotifyStatus() {
      try {
        const res = await fetch("/api/music/spotify/status", {
          cache: "no-store",
        });
        const data = (await res.json()) as SpotifyStatusApiResponse;
        if (cancelled) return;

        if (data.profile) {
          saveStoredProfile(data.profile);
        }

        const nextConnected = Boolean(data.connected);
        const nextConfigured = Boolean(data.configured);
        const nextRedirectUri =
          data.redirectUri ||
          `${window.location.origin}/api/music/spotify/callback`;

        setSpotifyStatus({
          loaded: true,
          configured: nextConfigured,
          connected: nextConnected,
          redirectUri: nextRedirectUri,
          displayName: data.spotifyDisplayName ?? null,
          topArtists: Array.isArray(data.topArtists) ? data.topArtists : [],
          topTracks: Array.isArray(data.topTracks) ? data.topTracks : [],
          listeningAura: data.listeningAura ?? null,
        });

        if (resultParam === "connected" && nextConnected) {
          setSpotifyFeedback({
            kind: "success",
            title: "Spotify connected",
            message:
              "Your real Spotify top tracks and listening aura are synced. Match percentages are now unlocked.",
          });
          setLiveAnnouncement("Spotify connected. Match percentages unlocked.");
        } else if (resultParam === "cancelled") {
          setSpotifyFeedback({
            kind: "error",
            title: "Spotify connection cancelled",
            message:
              "You cancelled the Spotify sign-in request. Connect anytime to unlock match percentages.",
          });
        } else if (resultParam === "not_configured") {
          setSpotifyFeedback({
            kind: "setup",
            title: "Spotify Developer keys required",
            message: `Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to your .env.local file and register ${nextRedirectUri} in your Spotify Developer Dashboard.`,
          });
        } else if (resultParam === "error") {
          setSpotifyFeedback({
            kind: "error",
            title: "Could not connect Spotify",
            message:
              "Something went wrong during Spotify sign-in. Make sure your redirect URI matches and try again.",
          });
        }
      } catch {
        if (!cancelled) {
          setSpotifyStatus((prev) => ({
            ...prev,
            loaded: true,
            redirectUri: `${window.location.origin}/api/music/spotify/callback`,
          }));
        }
      }
    }

    void loadSpotifyStatus();

    return () => {
      cancelled = true;
    };
  }, []);

  const spotifyConnected = spotifyStatus.loaded
    ? spotifyStatus.connected
    : activeProfile.connectedMusicProviders.includes("spotify");

  const syncedTracks = useMemo(
    () =>
      spotifyStatus.topTracks.length > 0
        ? spotifyStatus.topTracks
        : activeProfile.topTracks ?? [],
    [spotifyStatus.topTracks, activeProfile.topTracks]
  );

  const userMusicCard = useMemo(
    () =>
      buildDefaultMusicCard(
        activeProfile,
        spotifyStatus.listeningAura,
        syncedTracks
      ),
    [activeProfile, spotifyStatus.listeningAura, syncedTracks]
  );

  const matchSourceTracks = useMemo(
    () =>
      syncedTracks.length > 0
        ? syncedTracks
        : formatMusicCardTrackStrings(userMusicCard),
    [syncedTracks, userMusicCard]
  );

  const twinMatchScores = useMemo(() => {
    const scores: Record<string, number | null> = {};
    for (const twin of SEED_MUSIC_TWINS) {
      scores[twin.id] = computeDynamicMatchPercent(
        twin,
        activeProfile,
        spotifyConnected,
        matchSourceTracks
      );
    }
    return scores;
  }, [activeProfile, spotifyConnected, matchSourceTracks]);

  function handleConnectSpotify() {
    playAsmrSfx("select");
    if (spotifyStatus.loaded && !spotifyStatus.configured) {
      const callbackUrl =
        spotifyStatus.redirectUri ||
        `${window.location.origin}/api/music/spotify/callback`;
      setSpotifyFeedback({
        kind: "setup",
        title: "Spotify Developer keys required",
        message: `Add SPOTIFY_CLIENT_ID and SPOTIFY_CLIENT_SECRET to your .env.local file and register ${callbackUrl} in your Spotify Developer Dashboard.`,
      });
      setLiveAnnouncement(
        "Spotify OAuth is not configured yet. Add Spotify Developer keys to .env.local."
      );
      return;
    }

    setSpotifyBusy(true);
    setSpotifyFeedback(null);
    window.location.assign(
      new URL("/api/music/spotify/connect", window.location.origin).toString()
    );
  }

  async function handleDisconnectSpotify() {
    playAsmrSfx("select");
    setSpotifyBusy(true);
    setSpotifyFeedback(null);

    try {
      const res = await fetch("/api/music/spotify/status", {
        method: "DELETE",
      });
      const data = (await res.json()) as {
        ok?: boolean;
        profile?: UserProfile | null;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        setSpotifyFeedback({
          kind: "error",
          title: "Could not disconnect Spotify",
          message: data.error ?? "Please try again in a moment.",
        });
        setSpotifyBusy(false);
        return;
      }

      if (data.profile) {
        saveStoredProfile(data.profile);
      } else if (storedProfile) {
        saveStoredProfile({
          ...storedProfile,
          connectedMusicProviders: [],
        });
      }

      setSpotifyStatus((prev) => ({
        ...prev,
        connected: false,
        displayName: null,
        topArtists: [],
        topTracks: [],
        listeningAura: null,
      }));
      setLiveAnnouncement("Spotify disconnected. Match percentages locked.");
    } catch {
      setSpotifyFeedback({
        kind: "error",
        title: "Could not disconnect Spotify",
        message: "Network error while disconnecting Spotify. Please try again.",
      });
    } finally {
      setSpotifyBusy(false);
    }
  }

  function handleToggleTwinConnect(twinId: string, twinName: string) {
    playAsmrSfx("select");
    const nextState = !connectedTwins[twinId];
    setConnectedTwins((prev) => ({
      ...prev,
      [twinId]: nextState,
    }));
    setLiveAnnouncement(
      nextState
        ? `Connected with ${twinName}.`
        : `Disconnected from ${twinName}.`
    );
  }

  function handleTogglePreview(twinId: string, trackTitle: string) {
    playAsmrSfx("select");
    const nextPlaying = playingTwinId === twinId ? null : twinId;
    setPlayingTwinId(nextPlaying);
    setLiveAnnouncement(
      nextPlaying ? `Previewing ${trackTitle}.` : `Paused ${trackTitle}.`
    );
  }

  function handleSelectFilter(tabId: FilterTab, label: string) {
    playAsmrSfx("tap");
    setFilterTab(tabId);
    const count = SEED_MUSIC_TWINS.filter((twin) => {
      if (tabId === "connected" && !connectedTwins[twin.id]) return false;
      if (
        tabId === "top90" &&
        (!spotifyConnected || (twinMatchScores[twin.id] ?? 0) < 90)
      ) {
        return false;
      }
      const q = searchQuery.trim().toLowerCase();
      if (!q) return true;
      return [
        twin.name,
        twin.handle,
        twin.college,
        twin.course,
        twin.listeningAura,
        twin.topTrack.title,
        twin.topTrack.artist,
        ...twin.vibeTags,
        ...twin.sharedTracks.map((t) => `${t.title} ${t.artist}`),
      ]
        .join(" ")
        .toLowerCase()
        .includes(q);
    }).length;
    setLiveAnnouncement(
      `Showing ${count} ${count === 1 ? "Music Twin" : "Music Twins"} for ${label}.`
    );
  }

  const filteredTwins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SEED_MUSIC_TWINS.filter((twin) => {
      if (filterTab === "connected" && !connectedTwins[twin.id]) return false;
      if (
        filterTab === "top90" &&
        (!spotifyConnected || (twinMatchScores[twin.id] ?? 0) < 90)
      ) {
        return false;
      }

      if (!q) return true;
      const haystack = [
        twin.name,
        twin.handle,
        twin.college,
        twin.course,
        twin.listeningAura,
        twin.topTrack.title,
        twin.topTrack.artist,
        ...twin.vibeTags,
        ...twin.sharedTracks.map((t) => `${t.title} ${t.artist}`),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [filterTab, searchQuery, spotifyConnected, twinMatchScores, connectedTwins]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Live status announcer for screen readers */}
      <p role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </p>

      {/* Top Editorial Header */}
      <header className="mb-6 flex items-start justify-between gap-4 border-b border-zinc-200 pb-5 sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Music Twin
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-700">
            Connect your Spotify account to compute your listening aura and meet
            Angelites sharing your exact rotation.
          </p>
        </div>

        <Link
          href="/profile"
          onClick={() => playAsmrSfx("click")}
          aria-label={`Open profile for ${activeProfile.firstName} ${activeProfile.lastName}`}
          title={`${activeProfile.firstName} ${activeProfile.lastName}`}
          className={cn(
            "group relative inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition",
            focusRingClasses
          )}
        >
          <Image
            src={activeProfile.avatarUrl || DEMO_USER_PROFILE.avatarUrl}
            alt={`${activeProfile.firstName} ${activeProfile.lastName}`}
            width={44}
            height={44}
            unoptimized
            className="h-11 w-11 rounded-full object-cover ring-2 ring-zinc-300 transition group-hover:ring-[#7B1113]"
          />
        </Link>
      </header>

      {/* Your Music Card & Spotify OAuth Section */}
      <section
        aria-label="Your Music Card and Spotify Connection"
        className="mb-8 grid grid-cols-1 gap-4 lg:grid-cols-2"
      >
        <YourMusicCard
          profile={activeProfile}
          card={userMusicCard}
          spotifyConnected={spotifyConnected}
          isPlaying={playingTwinId === "my-music-card"}
          prefersReducedMotion={prefersReducedMotion}
          onEdit={() => setIsEditCardOpen(true)}
          onTogglePreview={handleTogglePreview}
        />

        {/* Dark Smoked-Glass Spotify Card */}
        <div
          className={cn(
            "relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-[#121216] p-5 text-white shadow-lg transition sm:p-6",
            spotifyConnected
              ? "border-emerald-400/45"
              : "border-zinc-800 hover:border-zinc-700"
          )}
        >
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0",
              spotifyConnected
                ? "bg-[radial-gradient(circle_at_top_right,rgba(20,125,57,0.45),transparent_62%)]"
                : "bg-[radial-gradient(circle_at_top_right,rgba(123,17,19,0.42),transparent_62%)]"
            )}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_36%)]"
          />

          <div className="relative z-10 flex flex-1 flex-col justify-between">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3.5">
                <SpotifyIcon className="h-11 w-11 shrink-0 text-[#1ED760]" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5">
                    <h3 className="text-lg font-bold text-white">Spotify</h3>
                    <span
                      className={cn(
                        "inline-flex items-center gap-1 text-xs font-semibold",
                        spotifyConnected ? "text-emerald-300" : "text-zinc-300"
                      )}
                    >
                      {spotifyConnected && (
                        <Check
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                          strokeWidth={2}
                        />
                      )}
                      <span>
                        {spotifyConnected
                          ? spotifyStatus.displayName
                            ? `Connected as ${spotifyStatus.displayName}`
                            : "Connected"
                          : "Not connected"}
                      </span>
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs leading-relaxed text-zinc-300 sm:text-sm">
                    Sign in with Spotify to sync your real top tracks, top
                    artists, and listening aura with verified Angelites.
                  </p>
                </div>
              </div>

              <EqualizerBars
                active={spotifyConnected}
                barColor="bg-emerald-400"
                reducedMotion={prefersReducedMotion}
              />
            </div>

            {/* Frosted Listening Aura & Synced Rotation */}
            <div className="mt-4 rounded-2xl border border-white/15 bg-white/[0.06] px-4 py-3.5 backdrop-blur-md">
              <p className="text-xs font-medium text-zinc-300">
                {spotifyConnected ? "Synced Listening Aura" : "Aura Preview"}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-white">
                {spotifyConnected
                  ? spotifyStatus.listeningAura || "Live Spotify Rotation"
                  : "Connect Spotify to unlock live taste matching"}
              </p>
              {spotifyConnected && syncedTracks.length > 0 && (
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-200">
                  On Repeat: {syncedTracks.slice(0, 3).join(" · ")}
                </p>
              )}
              {spotifyConnected && spotifyStatus.topArtists.length > 0 && (
                <div className="mt-2.5 flex flex-wrap gap-1.5">
                  {spotifyStatus.topArtists.map((artist) => (
                    <span
                      key={artist}
                      className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-100"
                    >
                      {artist}
                    </span>
                  ))}
                </div>
              )}
            </div>

            {/* OAuth Feedback / Setup Alert */}
            {spotifyFeedback && (
              <div
                role={spotifyFeedback.kind === "success" ? "status" : "alert"}
                className={cn(
                  "mt-4 flex items-start gap-2.5 rounded-2xl border p-3.5 text-xs leading-relaxed",
                  spotifyFeedback.kind === "success"
                    ? "border-emerald-400/40 bg-emerald-950/60 text-emerald-100"
                    : "border-amber-300/40 bg-amber-950/60 text-amber-100"
                )}
              >
                {spotifyFeedback.kind === "success" ? (
                  <Check
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300"
                    strokeWidth={2}
                  />
                ) : (
                  <AlertCircle
                    aria-hidden="true"
                    className="mt-0.5 h-4 w-4 shrink-0 text-amber-300"
                    strokeWidth={1.75}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-white">
                    {spotifyFeedback.title}
                  </p>
                  <p className="mt-0.5 break-words">{spotifyFeedback.message}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSpotifyFeedback(null)}
                  aria-label="Dismiss notice"
                  className={cn(
                    "inline-flex min-h-[36px] min-w-[36px] shrink-0 cursor-pointer items-center justify-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white",
                    focusRingOnDarkClasses
                  )}
                >
                  <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-zinc-300">
                {spotifyConnected
                  ? "Connected via Spotify OAuth 2.0 (PKCE)"
                  : "Free Spotify account supported via OAuth 2.0"}
              </span>

              {spotifyConnected ? (
                <button
                  type="button"
                  disabled={spotifyBusy}
                  onClick={handleDisconnectSpotify}
                  className={cn(
                    "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-60",
                    focusRingOnDarkClasses
                  )}
                >
                  {spotifyBusy ? (
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin"
                      strokeWidth={1.5}
                    />
                  ) : (
                    <Check
                      aria-hidden="true"
                      className="h-4 w-4 text-emerald-300"
                      strokeWidth={1.75}
                    />
                  )}
                  <span>Disconnect Spotify</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={spotifyBusy}
                  onClick={handleConnectSpotify}
                  className={cn(
                    "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-white/15 bg-[#147D39] px-6 text-xs font-semibold text-white transition hover:bg-[#199445] disabled:cursor-not-allowed disabled:opacity-60",
                    focusRingOnDarkClasses
                  )}
                >
                  {spotifyBusy ? (
                    <>
                      <Loader2
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.5}
                      />
                      <span>Redirecting to Spotify...</span>
                    </>
                  ) : (
                    <>
                      <SpotifyIcon className="h-4 w-4" />
                      <span>Connect Spotify</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Music Twin Discovery Controls */}
      <section aria-labelledby="music-discovery-heading">
        <h2
          id="music-discovery-heading"
          className="mb-3 text-sm font-semibold text-zinc-950"
        >
          Discover Music Twins
        </h2>

        <div className="mb-5 flex flex-col gap-3 border-b border-zinc-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
          {/* Underline Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter Music Twins"
            className="no-scrollbar flex items-center gap-1 overflow-x-auto"
          >
            {FILTER_TABS.map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectFilter(tab.id, tab.label)}
                  className={cn(
                    "relative inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center px-3.5 text-sm font-semibold transition-colors",
                    focusRingClasses,
                    active
                      ? "text-zinc-950"
                      : "text-zinc-700 hover:bg-zinc-50 hover:text-zinc-950"
                  )}
                >
                  <span>{tab.label}</span>
                  {active && (
                    <motion.span
                      layoutId="music-filter-underline"
                      aria-hidden="true"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 32 }
                      }
                      className="absolute right-2 bottom-0 left-2 h-[2.5px] rounded-full bg-[#7B1113]"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-72">
            <label htmlFor="music-twin-search" className="sr-only">
              Search Music Twins
            </label>
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-700"
              strokeWidth={1.5}
            />
            <input
              id="music-twin-search"
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search artists, vibes, college..."
              className={cn(
                "min-h-[44px] w-full rounded-2xl border border-zinc-400 bg-white pr-11 pl-10 text-sm text-zinc-950 transition placeholder:text-zinc-600 focus-visible:border-zinc-950",
                focusRingClasses
              )}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setLiveAnnouncement("Search cleared.");
                }}
                aria-label="Clear search"
                className={cn(
                  "absolute top-1/2 right-0.5 inline-flex min-h-[44px] min-w-[44px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950",
                  focusRingClasses
                )}
              >
                <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        {/* Locked match helper note when Spotify is not connected */}
        {!spotifyConnected &&
          !(filterTab === "top90" && filteredTwins.length === 0) && (
            <p className="mb-4 flex items-center gap-2 text-xs font-medium text-zinc-700">
              <SpotifyIcon className="h-4 w-4 shrink-0 text-[#147D39]" />
              <span>
                Connect Spotify above to unlock live match percentages.
              </span>
            </p>
          )}

        {/* Discovery Grid (Dark Smoked-Glass Cards) */}
        <AnimatePresence mode="popLayout">
          {filteredTwins.length === 0 ? (
            <motion.div
              key="empty-twins"
              initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
              className="mx-auto max-w-md px-4 py-12 text-center"
            >
              {filterTab === "top90" && !spotifyConnected ? (
                <>
                  <SpotifyIcon className="mx-auto mb-3 h-11 w-11 text-[#147D39]" />
                  <p className="text-base font-bold tracking-tight text-zinc-950">
                    Connect Spotify to see 90%+ matches
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                    Link your Spotify account to calculate your real listening
                    compatibility with Angelites.
                  </p>
                  <div className="mt-5 flex justify-center">
                    <button
                      type="button"
                      disabled={spotifyBusy}
                      onClick={handleConnectSpotify}
                      className={cn(
                        "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#147D39] px-6 text-sm font-semibold text-white transition hover:bg-[#0F642C] disabled:cursor-not-allowed disabled:opacity-60",
                        focusRingClasses
                      )}
                    >
                      <SpotifyIcon className="h-4 w-4" />
                      <span>Connect Spotify</span>
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div
                    aria-hidden="true"
                    className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-800"
                  >
                    <Music2 className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                  <p className="text-base font-bold tracking-tight text-zinc-950">
                    No Angelite Music Twins match that filter
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                    Try clearing your search or switching back to All.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("click");
                      setSearchQuery("");
                      setFilterTab("all");
                      setLiveAnnouncement("Filters reset. Showing all Music Twins.");
                    }}
                    className={cn(
                      "mt-5 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-400 bg-white px-5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-50",
                      focusRingClasses
                    )}
                  >
                    Reset filters
                  </button>
                </>
              )}
            </motion.div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredTwins.map((twin) => (
                <MusicTwinCard
                  key={twin.id}
                  twin={twin}
                  matchPercent={twinMatchScores[twin.id] ?? null}
                  isConnected={Boolean(connectedTwins[twin.id])}
                  isPlaying={playingTwinId === twin.id}
                  prefersReducedMotion={prefersReducedMotion}
                  onOpenModal={setSelectedTwin}
                  onToggleConnect={handleToggleTwinConnect}
                  onTogglePreview={handleTogglePreview}
                />
              ))}
            </div>
          )}
        </AnimatePresence>
      </section>

      <AnimatePresence>
        {isEditCardOpen && (
          <EditMusicCardModal
            key={userMusicCard.updatedAt ?? "edit-music-card"}
            profile={activeProfile}
            initialCard={userMusicCard}
            spotifyConnected={spotifyConnected}
            spotifyAura={spotifyStatus.listeningAura}
            syncedTracks={syncedTracks}
            prefersReducedMotion={prefersReducedMotion}
            onClose={() => setIsEditCardOpen(false)}
            onSaved={(savedProfile) => {
              saveStoredProfile(savedProfile);
              setIsEditCardOpen(false);
              setLiveAnnouncement("Music card saved.");
            }}
          />
        )}
      </AnimatePresence>

      <AnimatePresence>
        {selectedTwin && (
          <MusicTwinDetailModal
            key={selectedTwin.id}
            twin={selectedTwin}
            matchPercent={twinMatchScores[selectedTwin.id] ?? null}
            isConnected={Boolean(connectedTwins[selectedTwin.id])}
            isPlaying={playingTwinId === selectedTwin.id}
            prefersReducedMotion={prefersReducedMotion}
            onClose={() => setSelectedTwin(null)}
            onConnectSpotify={handleConnectSpotify}
            onToggleConnect={handleToggleTwinConnect}
            onTogglePreview={handleTogglePreview}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
