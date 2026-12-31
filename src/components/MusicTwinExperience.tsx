"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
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
  Search,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { SearchInputWithDissolve } from "@/components/SearchInputWithDissolve";
import { MusicTwinSkeleton, SkeletonReveal } from "@/components/SkeletonReveal";
import SongClipTrimmer from "@/components/SongClipTrimmer";
import {
  type AvatarAccent,
  buildDarkGlassGlow,
  useAvatarAccent,
} from "@/lib/avatarColor";
import {
  ACCENT_THEME_PRESETS,
  SUGGESTED_VIBE_TAGS,
  buildDefaultMusicCard,
  isMusicCardSetupComplete,
} from "@/lib/musicCard";
import type { MusicSearchResult } from "@/lib/musicSearch";
import { DEMO_USER_PROFILE } from "@/lib/db";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import {
  cn,
  getStoredProfile,
  playAsmrSfx,
  profileHrefFromHandle,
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

interface PickerFeedbackState {
  kind: "success" | "error";
  message: string;
}

const QUICK_PICK_ARTISTS = [
  "TJ Monterde",
  "Cup of Joe",
  "BINI",
  "Laufey",
  "NIKI",
  "SZA",
];

interface MusicTwinsApiResponse {
  ok?: boolean;
  unlocked?: boolean;
  viewerProfile?: UserProfile | null;
  twins?: MusicTwinProfile[];
  error?: string;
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

const SYNTH_WAVE_BARS = [
  { id: "sw-1", maxHeight: 14, minScale: 0.3, midScale: 0.68, delay: 0.0, duration: 1.15 },
  { id: "sw-2", maxHeight: 20, minScale: 0.24, midScale: 0.82, delay: 0.09, duration: 1.02 },
  { id: "sw-3", maxHeight: 26, minScale: 0.22, midScale: 0.56, delay: 0.18, duration: 1.28 },
  { id: "sw-4", maxHeight: 30, minScale: 0.28, midScale: 0.88, delay: 0.27, duration: 0.94 },
  { id: "sw-5", maxHeight: 24, minScale: 0.22, midScale: 0.62, delay: 0.36, duration: 1.18 },
  { id: "sw-6", maxHeight: 32, minScale: 0.26, midScale: 0.74, delay: 0.45, duration: 0.9 },
  { id: "sw-7", maxHeight: 24, minScale: 0.22, midScale: 0.64, delay: 0.54, duration: 1.22 },
  { id: "sw-8", maxHeight: 30, minScale: 0.28, midScale: 0.86, delay: 0.63, duration: 0.96 },
  { id: "sw-9", maxHeight: 26, minScale: 0.22, midScale: 0.54, delay: 0.72, duration: 1.26 },
  { id: "sw-10", maxHeight: 20, minScale: 0.24, midScale: 0.8, delay: 0.81, duration: 1.04 },
  { id: "sw-11", maxHeight: 14, minScale: 0.3, midScale: 0.66, delay: 0.9, duration: 1.14 },
];

const SPOTIFY_LINK_PATTERN =
  /https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/[a-zA-Z0-9]+/i;

const focusRingClasses =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]";

const focusRingOnDarkClasses =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

function resolveCardAccent(
  avatarAccent: AvatarAccent,
  accentTheme?: MusicCardAccentTheme
): AvatarAccent {
  if (!accentTheme || accentTheme === "auto") return avatarAccent;
  const preset = ACCENT_THEME_PRESETS.find((item) => item.id === accentTheme);
  return preset?.rgb ?? avatarAccent;
}

function getProviderLabel(provider: MusicTwinProfile["provider"]): string {
  if (provider === "haumeyt") return "Music Card";
  return "Verified Taste";
}

function SpinningMusicDisc({
  albumColor,
  artworkUrl,
  reducedMotion,
}: {
  albumColor: string;
  artworkUrl?: string;
  reducedMotion: boolean;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-950 ring-1 ring-white/25",
        !reducedMotion && "animate-[spin_4s_linear_infinite]"
      )}
    >
      <span className="pointer-events-none absolute inset-0 rounded-full bg-[conic-gradient(from_0deg,rgba(255,255,255,0.28)_0deg,transparent_55deg,rgba(255,255,255,0.22)_180deg,transparent_235deg)]" />
      <span
        className={cn(
          "relative flex h-4 w-4 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br",
          albumColor
        )}
      >
        {artworkUrl ? (
          <Image
            src={artworkUrl}
            alt=""
            width={16}
            height={16}
            unoptimized
            className="h-full w-full object-cover"
          />
        ) : null}
        <span className="pointer-events-none absolute h-1.5 w-1.5 rounded-full bg-[#121216] ring-1 ring-white/60" />
      </span>
    </span>
  );
}

function TrackArtworkTile({
  artworkUrl,
  albumColor,
  title,
  sizeClass = "h-11 w-11",
}: {
  artworkUrl?: string;
  albumColor: string;
  title: string;
  sizeClass?: string;
}) {
  if (artworkUrl) {
    return (
      <div
        className={cn(
          "relative shrink-0 overflow-hidden rounded-xl bg-zinc-900 ring-1 ring-white/15 shadow-xs",
          sizeClass
        )}
      >
        <Image
          src={artworkUrl}
          alt={`${title} album cover`}
          fill
          sizes="48px"
          className="object-cover"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-xs",
        albumColor,
        sizeClass
      )}
    >
      <Music2 className="h-5 w-5" strokeWidth={1.5} />
    </div>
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

function SynthWaveVisualizer({
  connected,
  reducedMotion,
}: {
  connected: boolean;
  reducedMotion: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex h-8 shrink-0 items-center gap-[3px]",
        connected
          ? "drop-shadow-[0_0_6px_rgba(30,215,96,0.5)]"
          : "drop-shadow-[0_0_4px_rgba(30,215,96,0.28)]"
      )}
    >
      {SYNTH_WAVE_BARS.map((bar) => (
        <motion.span
          key={bar.id}
          style={{ height: bar.maxHeight }}
          initial={{ scaleY: reducedMotion ? 0.7 : bar.minScale }}
          animate={
            reducedMotion
              ? { scaleY: 0.7 }
              : {
                  scaleY: [
                    bar.minScale,
                    1,
                    bar.midScale * 0.65,
                    bar.midScale,
                    bar.minScale * 1.1,
                  ],
                }
          }
          transition={
            reducedMotion
              ? { duration: 0 }
              : {
                  duration: connected ? bar.duration * 0.82 : bar.duration,
                  delay: bar.delay,
                  repeat: Infinity,
                  repeatType: "mirror",
                  ease: "easeInOut",
                }
          }
          className={cn(
            "w-[3px] origin-center rounded-full bg-gradient-to-b from-emerald-300 via-[#1ED760] to-emerald-400/85 will-change-transform",
            connected ? "opacity-100" : "opacity-80"
          )}
        />
      ))}
    </div>
  );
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
        aria-label="Set up your Music Card to see match percentage"
        title="Set up your Music Card to unlock match %"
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
          <Music2
            aria-hidden="true"
            className="h-5 w-5 text-zinc-200"
            strokeWidth={1.5}
          />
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
          stroke={percent >= 90 ? "#34D399" : "#F87171"}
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
              : { duration: 0.7, ease: [0.22, 1, 0.36, 1] }
          }
        />
      </svg>
      <span className="absolute text-sm font-bold text-white tabular-nums">
        {percent}%
      </span>
    </div>
  );
}

function isExpiredPreviewUrl(url?: string): boolean {
  if (!url) return true;
  const match = url.match(/(?:^|[?&#~])exp=(\d+)/i);
  if (!match) return false;
  const expSec = Number.parseInt(match[1], 10);
  if (!Number.isFinite(expSec)) return false;
  return expSec <= Math.floor(Date.now() / 1000) + 60;
}

function isExpiringPreviewHost(url?: string): boolean {
  if (!url) return false;
  return /dzcdn\.net|(?:^|[?&#~])(?:hdnea=)?exp=/i.test(url);
}

interface PlayPreviewRequest {
  key: string;
  title: string;
  artist: string;
  previewUrl?: string;
  clipStartSec?: number;
  clipDurationSec?: number;
}

function formatClipTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function formatClipRangeBadge(
  start?: number,
  duration?: number
): string | null {
  if (typeof start !== "number" || typeof duration !== "number") return null;
  if (!Number.isFinite(start) || !Number.isFinite(duration) || duration < 5) {
    return null;
  }
  const safeStart = Math.max(0, start);
  const safeEnd = Math.min(30, safeStart + duration);
  return `Clip ${formatClipTime(safeStart)} to ${formatClipTime(safeEnd)}`;
}

function YourMusicCard({
  profile,
  card,
  matchesUnlocked,
  playingKey,
  loadingPreviewKey,
  prefersReducedMotion,
  onEdit,
  onTogglePreview,
}: {
  profile: UserProfile;
  card: UserMusicCard;
  matchesUnlocked: boolean;
  playingKey: string | null;
  loadingPreviewKey: string | null;
  prefersReducedMotion: boolean;
  onEdit: () => void;
  onTogglePreview: (req: PlayPreviewRequest) => void;
}) {
  const avatarAccent = useAvatarAccent(
    profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl
  );
  const resolvedAccent = resolveCardAccent(avatarAccent, card.accentTheme);
  const fullName = `${profile.firstName} ${profile.lastName}`.trim();
  const isPlaying = playingKey === "my-music-card";
  const isLoading = loadingPreviewKey === "my-music-card";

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
      className="relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border bg-[#121216] p-4 text-white shadow-lg transition hover:brightness-[1.05] sm:p-6"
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
          {/* Row 1: Avatar + Full Name/Handle + Compact Edit Button */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Image
                src={profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl}
                alt={fullName}
                width={56}
                height={56}
                loading="eager"
                unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
                style={{
                  boxShadow: `0 0 0 2px rgba(${resolvedAccent.r}, ${resolvedAccent.g}, ${resolvedAccent.b}, 0.55)`,
                }}
                className="h-12 w-12 shrink-0 rounded-full bg-zinc-900 object-cover sm:h-14 sm:w-14"
              />
              <div className="min-w-0 flex-1">
                <h2 className="line-clamp-1 text-base font-bold leading-snug text-white">
                  {fullName}
                </h2>
                <p className="truncate text-xs text-zinc-300">
                  {profile.handle} · {profile.course}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                playAsmrSfx("click");
                onEdit();
              }}
              aria-label="Edit your Music Card"
              title="Edit Card"
              className={cn(
                "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 text-xs font-semibold text-white transition hover:bg-white/20 sm:w-auto sm:px-4",
                focusRingOnDarkClasses
              )}
            >
              <Pencil
                aria-hidden="true"
                className="h-4 w-4 sm:h-3.5 sm:w-3.5"
                strokeWidth={1.5}
              />
              <span className="hidden sm:inline">Edit Card</span>
            </button>
          </div>

          {/* Row 2: Full-width Badges + Un-truncated Listening Aura */}
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-semibold text-zinc-100">
              {profile.college}
            </span>
            {matchesUnlocked && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-semibold text-emerald-200">
                <Check aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
                <span>Ready</span>
              </span>
            )}
            <span className="text-xs font-medium leading-snug text-zinc-200">
              {card.listeningAura}
            </span>
          </div>

          {/* Frosted Top Track Mini Player */}
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-3 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <TrackArtworkTile
                artworkUrl={card.topTrack.artworkUrl}
                albumColor={card.topTrack.albumColor}
                title={card.topTrack.title}
                sizeClass="h-11 w-11"
              />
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
                disabled={isLoading}
                onClick={() =>
                  onTogglePreview({
                    key: "my-music-card",
                    title: card.topTrack.title,
                    artist: card.topTrack.artist,
                    previewUrl: card.topTrack.previewUrl,
                    clipStartSec: card.topTrack.clipStartSec,
                    clipDurationSec: card.topTrack.clipDurationSec,
                  })
                }
                aria-label={
                  isPlaying
                    ? `Pause preview of ${card.topTrack.title}`
                    : `Play 30 second preview of ${card.topTrack.title}`
                }
                className={cn(
                  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-70",
                  focusRingOnDarkClasses
                )}
              >
                {isLoading ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                    strokeWidth={1.75}
                  />
                ) : isPlaying ? (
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

          {/* On Repeat List (fixed height so the card never grows) */}
          <div className="mt-3.5 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-medium text-zinc-300">On Repeat</p>
              {card.favoriteTracks.length > 2 && (
                <span className="text-xs text-zinc-300 tabular-nums">
                  {card.favoriteTracks.length} songs · Scroll
                </span>
              )}
            </div>
            {card.favoriteTracks.length > 0 ? (
              <div className="no-scrollbar h-[96px] divide-y divide-white/10 overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-white/[0.05] backdrop-blur-md">
                {card.favoriteTracks.map((track) => {
                  const trackKey = `my-music-card-repeat-${track.id}`;
                  const isTrackPlaying = playingKey === trackKey;
                  const isTrackLoading = loadingPreviewKey === trackKey;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      disabled={isTrackLoading}
                      aria-pressed={isTrackPlaying}
                      aria-label={
                        isTrackPlaying
                          ? `Pause preview of ${track.title} by ${track.artist}`
                          : `Play 30s preview of ${track.title} by ${track.artist}`
                      }
                      onClick={() =>
                        onTogglePreview({
                          key: trackKey,
                          title: track.title,
                          artist: track.artist,
                          previewUrl: track.previewUrl,
                          clipStartSec: track.clipStartSec,
                          clipDurationSec: track.clipDurationSec,
                        })
                      }
                      className={cn(
                        "flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-white/10 disabled:opacity-70",
                        focusRingOnDarkClasses,
                        isTrackPlaying && "bg-emerald-500/15"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SpinningMusicDisc
                          albumColor={track.albumColor}
                          artworkUrl={track.artworkUrl}
                          reducedMotion={prefersReducedMotion}
                        />
                        <span className="truncate font-semibold text-white">
                          {track.title}
                        </span>
                        <span className="truncate text-zinc-300">
                          · {track.artist}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-medium text-zinc-200 tabular-nums">
                          {track.duration}
                        </span>
                        {isTrackLoading ? (
                          <Loader2
                            aria-hidden="true"
                            className="h-3.5 w-3.5 animate-spin text-emerald-300"
                            strokeWidth={1.75}
                          />
                        ) : isTrackPlaying ? (
                          <Pause
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-emerald-300"
                            strokeWidth={2}
                          />
                        ) : (
                          <Play
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-zinc-300"
                            strokeWidth={1.75}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  playAsmrSfx("click");
                  onEdit();
                }}
                className={cn(
                  "flex h-[96px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-2xl border border-white/15 bg-white/[0.05] px-3 py-2.5 text-xs font-medium text-zinc-200 transition hover:bg-white/10",
                  focusRingOnDarkClasses
                )}
              >
                <Search aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                <span>Search and add songs</span>
              </button>
            )}
          </div>
        </div>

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

function MusicTwinCard({
  twin,
  matchPercent,
  isConnected,
  playingKey,
  loadingPreviewKey,
  prefersReducedMotion,
  onOpenModal,
  onToggleConnect,
  onTogglePreview,
}: {
  twin: MusicTwinProfile;
  matchPercent: number | null;
  isConnected: boolean;
  playingKey: string | null;
  loadingPreviewKey: string | null;
  prefersReducedMotion: boolean;
  onOpenModal: (twin: MusicTwinProfile) => void;
  onToggleConnect: (twin: MusicTwinProfile) => void;
  onTogglePreview: (req: PlayPreviewRequest) => void;
}) {
  const avatarAccent = useAvatarAccent(twin.avatarUrl);
  const resolvedAccent = resolveCardAccent(avatarAccent, twin.accentTheme);
  const isPlaying = playingKey === twin.id;
  const isLoadingPreview = loadingPreviewKey === twin.id;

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
        borderColor: `rgba(${resolvedAccent.r}, ${resolvedAccent.g}, ${resolvedAccent.b}, 0.34)`,
      }}
      className="relative flex cursor-pointer flex-col justify-between overflow-hidden rounded-3xl border bg-[#121216] p-4 text-white shadow-lg transition hover:brightness-[1.06] sm:p-5"
    >
      <div
        aria-hidden="true"
        style={{ backgroundImage: buildDarkGlassGlow(resolvedAccent) }}
        className="pointer-events-none absolute inset-0 transition-opacity duration-500"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.05),transparent_32%)]"
      />

      <div className="relative z-10 flex flex-1 flex-col justify-between">
        <div>
          {/* Row 1: Avatar + Full Name/Handle + MatchRing */}
          <div className="flex items-center justify-between gap-2.5">
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <Image
                src={twin.avatarUrl}
                alt={twin.name}
                width={56}
                height={56}
                unoptimized={shouldUnoptimizeImage(twin.avatarUrl)}
                style={{
                  boxShadow: `0 0 0 2px rgba(${resolvedAccent.r}, ${resolvedAccent.g}, ${resolvedAccent.b}, 0.45)`,
                }}
                className="h-12 w-12 shrink-0 rounded-full bg-zinc-900 object-cover sm:h-14 sm:w-14"
              />
              <div className="min-w-0 flex-1">
                <h3 className="line-clamp-1 text-base font-bold leading-snug text-white">
                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("click");
                      onOpenModal(twin);
                    }}
                    aria-label={`View ${twin.name}'s full Music Twin profile`}
                    className={cn(
                      "max-w-full cursor-pointer truncate rounded-sm text-left text-base font-bold text-white hover:underline",
                      focusRingOnDarkClasses
                    )}
                  >
                    {twin.name}
                  </button>
                </h3>
                <p className="truncate text-xs text-zinc-300">
                  {twin.handle} · {twin.course}
                </p>
              </div>
            </div>

            <MatchRing
              percent={matchPercent}
              reducedMotion={prefersReducedMotion}
            />
          </div>

          {/* Row 2: Full-width Badges + Listening Aura */}
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <span className="rounded-md border border-white/20 bg-white/10 px-2 py-0.5 text-xs font-semibold text-zinc-100">
              {twin.college}
            </span>
            <span className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-zinc-100">
              {getProviderLabel(twin.provider)}
            </span>
            <span className="text-xs font-medium leading-snug text-zinc-200">
              {twin.listeningAura}
            </span>
          </div>

          {/* Frosted Top Track Mini Player */}
          <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-3 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <TrackArtworkTile
                artworkUrl={twin.topTrack.artworkUrl}
                albumColor={twin.topTrack.albumColor}
                title={twin.topTrack.title}
                sizeClass="h-11 w-11"
              />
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
                disabled={isLoadingPreview}
                onClick={() =>
                  onTogglePreview({
                    key: twin.id,
                    title: twin.topTrack.title,
                    artist: twin.topTrack.artist,
                    previewUrl: twin.topTrack.previewUrl,
                    clipStartSec: twin.topTrack.clipStartSec,
                    clipDurationSec: twin.topTrack.clipDurationSec,
                  })
                }
                aria-label={
                  isPlaying
                    ? `Pause preview of ${twin.topTrack.title}`
                    : `Play 30 second preview of ${twin.topTrack.title}`
                }
                className={cn(
                  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-70",
                  focusRingOnDarkClasses
                )}
              >
                {isLoadingPreview ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                    strokeWidth={1.75}
                  />
                ) : isPlaying ? (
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

          {/* On Repeat / Shared Tracks (fixed height, clickable to play) */}
          {twin.sharedTracks.length > 0 && (
            <div className="mt-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-medium text-zinc-300">On Repeat</p>
                {twin.sharedTracks.length > 2 && (
                  <span className="text-xs text-zinc-300 tabular-nums">
                    {twin.sharedTracks.length} songs · Scroll
                  </span>
                )}
              </div>
              <div className="no-scrollbar h-[96px] divide-y divide-white/10 overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-white/[0.05] backdrop-blur-md">
                {twin.sharedTracks.map((track) => {
                  const trackKey = `${twin.id}-repeat-${track.id}`;
                  const isTrackPlaying = playingKey === trackKey;
                  const isTrackLoading = loadingPreviewKey === trackKey;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      disabled={isTrackLoading}
                      aria-pressed={isTrackPlaying}
                      aria-label={
                        isTrackPlaying
                          ? `Pause preview of ${track.title} by ${track.artist}`
                          : `Play 30s preview of ${track.title} by ${track.artist}`
                      }
                      onClick={() =>
                        onTogglePreview({
                          key: trackKey,
                          title: track.title,
                          artist: track.artist,
                          previewUrl: track.previewUrl,
                          clipStartSec: track.clipStartSec,
                          clipDurationSec: track.clipDurationSec,
                        })
                      }
                      className={cn(
                        "flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left text-xs transition hover:bg-white/10 disabled:opacity-70",
                        focusRingOnDarkClasses,
                        isTrackPlaying && "bg-emerald-500/15"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SpinningMusicDisc
                          albumColor={track.albumColor}
                          artworkUrl={track.artworkUrl}
                          reducedMotion={prefersReducedMotion}
                        />
                        <span className="truncate font-semibold text-white">
                          {track.title}
                        </span>
                        <span className="truncate text-zinc-300">
                          · {track.artist}
                        </span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-xs font-medium text-zinc-200 tabular-nums">
                          {track.duration}
                        </span>
                        {isTrackLoading ? (
                          <Loader2
                            aria-hidden="true"
                            className="h-3.5 w-3.5 animate-spin text-emerald-300"
                            strokeWidth={1.75}
                          />
                        ) : isTrackPlaying ? (
                          <Pause
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-emerald-300"
                            strokeWidth={2}
                          />
                        ) : (
                          <Play
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-zinc-300"
                            strokeWidth={1.75}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {twin.vibeTags.length > 0 && (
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
          )}
        </div>

        <div className="mt-5 grid grid-cols-3 gap-2 border-t border-white/15 pt-4">
          <button
            type="button"
            aria-pressed={isConnected}
            onClick={() => onToggleConnect(twin)}
            className={cn(
              "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition sm:px-3",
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
            <span>Tap ID</span>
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
  playingKey,
  loadingPreviewKey,
  prefersReducedMotion,
  onClose,
  onSetupCard,
  onToggleConnect,
  onTogglePreview,
}: {
  twin: MusicTwinProfile;
  matchPercent: number | null;
  isConnected: boolean;
  playingKey: string | null;
  loadingPreviewKey: string | null;
  prefersReducedMotion: boolean;
  onClose: () => void;
  onSetupCard: () => void;
  onToggleConnect: (twin: MusicTwinProfile) => void;
  onTogglePreview: (req: PlayPreviewRequest) => void;
}) {
  const avatarAccent = useAvatarAccent(twin.avatarUrl);
  const resolvedAccent = resolveCardAccent(avatarAccent, twin.accentTheme);
  const progressColor = matchPercent !== null && matchPercent >= 90 ? "#34D399" : "#F87171";
  const isPlaying = playingKey === twin.id;
  const isLoadingPreview = loadingPreviewKey === twin.id;

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose]);

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/80 p-0 backdrop-blur-xs sm:items-center sm:p-4"
    >
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="music-twin-modal-title"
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
        style={{
          borderColor: `rgba(${resolvedAccent.r}, ${resolvedAccent.g}, ${resolvedAccent.b}, 0.42)`,
        }}
        className="relative flex max-h-[90dvh] w-full max-w-lg flex-col overflow-hidden rounded-t-3xl border bg-[#121216] text-white shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
      >
        <div
          aria-hidden="true"
          style={{ backgroundImage: buildDarkGlassGlow(resolvedAccent) }}
          className="pointer-events-none absolute inset-0"
        />

        {/* Header Close Row */}
        <div className="relative z-10 flex items-center justify-between border-b border-white/15 px-5 py-3.5">
          <span className="text-xs font-semibold text-zinc-200">
            {getProviderLabel(twin.provider)} · Music Twin
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Music Twin profile"
            className={cn(
              "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-white/20 bg-white/10 text-white transition hover:bg-white/20",
              focusRingOnDarkClasses
            )}
          >
            <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="no-scrollbar relative z-10 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-4">
              <Image
                src={twin.avatarUrl}
                alt={twin.name}
                width={80}
                height={80}
                unoptimized={shouldUnoptimizeImage(twin.avatarUrl)}
                style={{
                  boxShadow: `0 0 0 3px rgba(${resolvedAccent.r}, ${resolvedAccent.g}, ${resolvedAccent.b}, 0.5)`,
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
                  <Link
                    href={profileHrefFromHandle(twin.handle)}
                    onClick={() => {
                      playAsmrSfx("tap");
                      onClose();
                    }}
                    className="hover:text-white hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {twin.handle}
                  </Link>{" "}
                  · {twin.course}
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

              {((twin.sharedTrackTitles?.length ?? 0) > 0 ||
                (twin.sharedArtists?.length ?? 0) > 0 ||
                (twin.sharedVibes?.length ?? 0) > 0) && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {twin.sharedTrackTitles?.map((title) => (
                    <span
                      key={`track-${title}`}
                      className="inline-flex items-center gap-1 rounded-full border border-emerald-400/40 bg-emerald-500/20 px-2.5 py-0.5 text-xs font-semibold text-emerald-100"
                    >
                      <Music2
                        aria-hidden="true"
                        className="h-3 w-3"
                        strokeWidth={1.75}
                      />
                      <span>{title}</span>
                    </span>
                  ))}
                  {twin.sharedArtists?.map((artist) => (
                    <span
                      key={`artist-${artist}`}
                      className="rounded-full border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-100"
                    >
                      {artist}
                    </span>
                  ))}
                  {twin.sharedVibes?.map((vibe) => (
                    <span
                      key={`vibe-${vibe}`}
                      className="rounded-full border border-white/20 bg-white/10 px-2.5 py-0.5 text-xs font-medium text-zinc-100"
                    >
                      #{vibe}
                    </span>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/15 bg-white/[0.06] p-4 backdrop-blur-md">
              <p className="text-sm font-semibold text-white">
                Complete your Music Card to see your match
              </p>
              <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                Pick 1 Anthem (Top Track) and at least 2 On Repeat songs to
                calculate your compatibility score with {twin.name}.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSetupCard();
                }}
                className={cn(
                  "mt-3 inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-white px-5 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-200",
                  focusRingOnDarkClasses
                )}
              >
                <Search aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                <span>Set up Music Card</span>
              </button>
            </div>
          )}

          {/* Top Track Mini Player */}
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] p-3.5 backdrop-blur-md">
            <div className="flex min-w-0 items-center gap-3">
              <TrackArtworkTile
                artworkUrl={twin.topTrack.artworkUrl}
                albumColor={twin.topTrack.albumColor}
                title={twin.topTrack.title}
                sizeClass="h-12 w-12"
              />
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
                disabled={isLoadingPreview}
                onClick={() =>
                  onTogglePreview({
                    key: twin.id,
                    title: twin.topTrack.title,
                    artist: twin.topTrack.artist,
                    previewUrl: twin.topTrack.previewUrl,
                    clipStartSec: twin.topTrack.clipStartSec,
                    clipDurationSec: twin.topTrack.clipDurationSec,
                  })
                }
                aria-label={
                  isPlaying
                    ? `Pause preview of ${twin.topTrack.title}`
                    : `Play 30 second preview of ${twin.topTrack.title}`
                }
                className={cn(
                  "flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200 disabled:opacity-70",
                  focusRingOnDarkClasses
                )}
              >
                {isLoadingPreview ? (
                  <Loader2
                    aria-hidden="true"
                    className="h-4 w-4 animate-spin"
                    strokeWidth={1.75}
                  />
                ) : isPlaying ? (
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

          {/* On Repeat List (clickable to play) */}
          {twin.sharedTracks.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-medium text-zinc-300">On Repeat</p>
              <div className="divide-y divide-white/10 rounded-2xl border border-white/15 bg-white/[0.05]">
                {twin.sharedTracks.map((track) => {
                  const trackKey = `${twin.id}-repeat-${track.id}`;
                  const isTrackPlaying = playingKey === trackKey;
                  const isTrackLoading = loadingPreviewKey === trackKey;
                  return (
                    <button
                      key={track.id}
                      type="button"
                      disabled={isTrackLoading}
                      aria-pressed={isTrackPlaying}
                      aria-label={
                        isTrackPlaying
                          ? `Pause preview of ${track.title} by ${track.artist}`
                          : `Play 30s preview of ${track.title} by ${track.artist}`
                      }
                      onClick={() =>
                        onTogglePreview({
                          key: trackKey,
                          title: track.title,
                          artist: track.artist,
                          previewUrl: track.previewUrl,
                          clipStartSec: track.clipStartSec,
                          clipDurationSec: track.clipDurationSec,
                        })
                      }
                      className={cn(
                        "flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs transition hover:bg-white/10 disabled:opacity-70",
                        focusRingOnDarkClasses,
                        isTrackPlaying && "bg-emerald-500/15"
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <SpinningMusicDisc
                          albumColor={track.albumColor}
                          artworkUrl={track.artworkUrl}
                          reducedMotion={prefersReducedMotion}
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-white">
                            {track.title}
                          </p>
                          <p className="truncate text-zinc-300">{track.artist}</p>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-medium text-zinc-200 tabular-nums">
                          {track.duration}
                        </span>
                        {isTrackLoading ? (
                          <Loader2
                            aria-hidden="true"
                            className="h-3.5 w-3.5 animate-spin text-emerald-300"
                            strokeWidth={1.75}
                          />
                        ) : isTrackPlaying ? (
                          <Pause
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-emerald-300"
                            strokeWidth={2}
                          />
                        ) : (
                          <Play
                            aria-hidden="true"
                            className="h-3.5 w-3.5 text-zinc-300"
                            strokeWidth={1.75}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {twin.vibeTags.length > 0 && (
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
          )}
        </div>

        {/* Fixed Modal Footer */}
        <div className="relative z-10 grid grid-cols-1 gap-2 border-t border-white/15 bg-[#121216]/95 p-4 backdrop-blur-md sm:grid-cols-3">
          <button
            type="button"
            aria-pressed={isConnected}
            onClick={() => onToggleConnect(twin)}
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
            href={profileHrefFromHandle(twin.handle)}
            onClick={() => {
              playAsmrSfx("click");
              onClose();
            }}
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
            <span>View Profile</span>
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

function EditMusicCardModal({
  profile,
  initialCard,
  playingKey,
  loadingPreviewKey,
  prefersReducedMotion,
  onClose,
  onSaved,
  onTogglePreview,
  onStopPreview,
}: {
  profile: UserProfile;
  initialCard: UserMusicCard;
  playingKey: string | null;
  loadingPreviewKey: string | null;
  prefersReducedMotion: boolean;
  onClose: () => void;
  onSaved: (savedProfile: UserProfile, savedCard: UserMusicCard) => void;
  onTogglePreview: (req: PlayPreviewRequest) => void;
  onStopPreview: (prefix?: string) => void;
}) {
  const avatarAccent = useAvatarAccent(
    profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl
  );
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  const [songQuery, setSongQuery] = useState("");
  const [searchResults, setSearchResults] = useState<MusicSearchResult[]>([]);
  const [searchSource, setSearchSource] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  type TrimmingTarget =
    | { kind: "top" }
    | { kind: "repeat"; trackId: string };

  const [trimmingTarget, setTrimmingTarget] = useState<TrimmingTarget | null>(
    null
  );

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(() => {
      searchInputRef.current?.focus({ preventScroll: true });
    });
    return () => {
      window.cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !saving) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, saving]);

  const runSongSearch = useCallback(async (raw: string) => {
    const q = raw.trim();
    if (q.length < 2) {
      onStopPreview("search-");
      setSearchResults([]);
      setSearchSource(null);
      setSearchError(null);
      setSearching(false);
      return;
    }

    onStopPreview("search-");
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(
        `/api/music/search?q=${encodeURIComponent(q)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        source?: string;
        results?: MusicSearchResult[];
        error?: string;
      };
      if (!res.ok || !data.ok) {
        onStopPreview("search-");
        setSearchError(data.error ?? "Unable to search songs right now.");
        setSearchResults([]);
        return;
      }
      setSearchSource(data.source ?? "catalog");
      const found = Array.isArray(data.results) ? data.results : [];
      setSearchResults(found);

      // Shortcut: pasting a Spotify song link auto-adds the exact matched song.
      if (data.source === "spotify" && found[0]) {
        const topMatch = found[0];
        playAsmrSfx("select");
        setDraftFavorites((prev) => {
          const alreadyExists = prev.some(
            (item) =>
              item.title.toLowerCase() === topMatch.title.toLowerCase() &&
              item.artist.toLowerCase() === topMatch.artist.toLowerCase()
          );
          if (alreadyExists || prev.length >= 4) return prev;
          return [
            ...prev,
            {
              id: topMatch.id,
              title: topMatch.title,
              artist: topMatch.artist,
              duration: topMatch.duration,
              albumColor: topMatch.albumColor,
              artworkUrl: topMatch.artworkUrl,
              previewUrl: topMatch.previewUrl,
              genre: topMatch.genre,
              spotifyUrl: topMatch.spotifyUrl,
            },
          ];
        });
      }
    } catch {
      setSearchError("Network error while searching songs. Please try again.");
    } finally {
      setSearching(false);
    }
  }, [onStopPreview]);

  useEffect(() => {
    const q = songQuery.trim();
    if (q.length < 2) {
      return;
    }
    const isSpotifyLink = SPOTIFY_LINK_PATTERN.test(q);
    const delayMs = isSpotifyLink ? 60 : 320;
    const timer = window.setTimeout(() => {
      void runSongSearch(q);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [runSongSearch, songQuery]);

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

  function handleSetAsTopTrack(track: MusicSearchResult) {
    playAsmrSfx("select");
    setDraftTopTrack({
      id: "top-track",
      title: track.title,
      artist: track.artist,
      duration: track.duration,
      albumColor: track.albumColor,
      artworkUrl: track.artworkUrl,
      previewUrl: track.previewUrl,
      genre: track.genre,
      spotifyUrl: track.spotifyUrl,
    });
    if (track.genre && draftTags.length < 6) {
      setDraftTags((prev) =>
        prev.some((t) => t.toLowerCase() === track.genre!.toLowerCase())
          ? prev
          : [...prev, track.genre!]
      );
    }
    setFormError(null);
  }

  function handleAddToOnRepeat(track: MusicSearchResult) {
    const alreadyExists = draftFavorites.some(
      (item) =>
        item.title.toLowerCase() === track.title.toLowerCase() &&
        item.artist.toLowerCase() === track.artist.toLowerCase()
    );
    if (alreadyExists) return;
    if (draftFavorites.length >= 4) {
      setFormError("You can add up to 4 tracks in On Repeat. Remove one first.");
      return;
    }
    playAsmrSfx("select");
    setDraftFavorites((prev) => [
      ...prev,
      {
        id: track.id,
        title: track.title,
        artist: track.artist,
        duration: track.duration,
        albumColor: track.albumColor,
        artworkUrl: track.artworkUrl,
        previewUrl: track.previewUrl,
        genre: track.genre,
        spotifyUrl: track.spotifyUrl,
      },
    ]);
    setFormError(null);
  }

  function handleRemoveFavoriteTrack(id: string) {
    playAsmrSfx("tap");
    setDraftFavorites((prev) => prev.filter((track) => track.id !== id));
    if (trimmingTarget?.kind === "repeat" && trimmingTarget.trackId === id) {
      setTrimmingTarget(null);
    }
  }

  function handleClearTopTrack() {
    playAsmrSfx("tap");
    setDraftTopTrack((prev) => ({
      id: "top-track",
      title: "",
      artist: "",
      duration: "",
      albumColor: prev.albumColor,
    }));
    if (trimmingTarget?.kind === "top") {
      setTrimmingTarget(null);
    }
  }

  function handleToggleTrimmer(target: TrimmingTarget) {
    playAsmrSfx("tap");
    onStopPreview();
    setTrimmingTarget((prev) => {
      if (!prev) return target;
      if (prev.kind === "top" && target.kind === "top") return null;
      if (
        prev.kind === "repeat" &&
        target.kind === "repeat" &&
        prev.trackId === target.trackId
      ) {
        return null;
      }
      return target;
    });
  }

  function handleApplyTopClip(clip: {
    clipStartSec: number;
    clipDurationSec: number;
    previewUrl?: string;
  }) {
    setDraftTopTrack((prev) => ({
      ...prev,
      clipStartSec: clip.clipStartSec,
      clipDurationSec: clip.clipDurationSec,
      ...(clip.previewUrl ? { previewUrl: clip.previewUrl } : {}),
    }));
    setTrimmingTarget(null);
  }

  function handleApplyRepeatClip(
    trackId: string,
    clip: {
      clipStartSec: number;
      clipDurationSec: number;
      previewUrl?: string;
    }
  ) {
    setDraftFavorites((prev) =>
      prev.map((item) =>
        item.id === trackId
          ? {
              ...item,
              clipStartSec: clip.clipStartSec,
              clipDurationSec: clip.clipDurationSec,
              ...(clip.previewUrl ? { previewUrl: clip.previewUrl } : {}),
            }
          : item
      )
    );
    setTrimmingTarget(null);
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
            ...draftTopTrack,
            id: "top-track",
            title: trimmedTopTitle,
            artist: trimmedTopArtist,
            duration: draftTopTrack.duration.trim() || "3:30",
          },
          favoriteTracks: cleanedFavorites,
          vibeTags: draftTags,
          accentTheme: draftTheme,
          ...(initialCard.topArtists
            ? { topArtists: initialCard.topArtists }
            : {}),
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
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
      onClick={(event) => {
        if (event.target === event.currentTarget && !saving) onClose();
      }}
      className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/75 p-0 backdrop-blur-xs sm:items-center sm:p-4"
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
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-3xl border border-zinc-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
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

        <form onSubmit={handleSubmit} className="flex min-h-0 flex-1 flex-col">
          <div className="no-scrollbar flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-5">
            {/* Live Smoked-Glass Preview */}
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
                <div className="relative z-10 space-y-3">
                  <div className="flex items-center gap-3">
                    <Image
                      src={profile.avatarUrl || DEMO_USER_PROFILE.avatarUrl}
                      alt={fullName}
                      width={44}
                      height={44}
                      unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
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
                    <TrackArtworkTile
                      artworkUrl={draftTopTrack.artworkUrl}
                      albumColor={draftTopTrack.albumColor}
                      title={draftTopTrack.title}
                      sizeClass="h-10 w-10"
                    />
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
                              artworkUrl={track.artworkUrl}
                              reducedMotion={prefersReducedMotion}
                            />
                            <span className="max-w-[140px] truncate">
                              {track.title.trim()}
                            </span>
                          </span>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Instant Song & Artist Search + Spotify Link Paste */}
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="music-card-song-search"
                  className="mb-1.5 block text-xs font-semibold text-zinc-900"
                >
                  Search songs or paste a Spotify link
                </label>
                <SearchInputWithDissolve
                  inputRef={searchInputRef}
                  id="music-card-song-search"
                  value={songQuery}
                  loading={searching}
                  onValueChange={(val) => {
                    setSongQuery(val);
                    if (val.trim().length < 2) {
                      onStopPreview("search-");
                      setSearchResults([]);
                      setSearchSource(null);
                      setSearchError(null);
                    }
                  }}
                  onClear={() => {
                    onStopPreview("search-");
                    setSearchResults([]);
                    setSearchSource(null);
                    setSearchError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void runSongSearch(songQuery);
                    }
                  }}
                  placeholder="Search a song, artist, or Spotify link"
                  clearLabel="Clear song search"
                  iconClassName="text-zinc-600"
                  inputClassName={cn(
                    "min-h-[44px] w-full rounded-xl border border-zinc-400 bg-zinc-50 pr-11 pl-10 text-base text-zinc-950 placeholder:text-zinc-600 focus-visible:border-zinc-950 focus-visible:bg-white sm:text-sm",
                    focusRingClasses
                  )}
                  overlayClassName="text-base sm:text-sm"
                />
                <p className="mt-1.5 text-xs text-zinc-600">
                  Instant cover art, exact duration, and 30s audio previews.
                </p>
              </div>

              {searchError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
                >
                  {searchError}
                </p>
              )}

              {searchResults.length > 0 && (
                <div className="divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-zinc-50">
                  <div className="flex items-center justify-between px-3.5 py-2 text-xs font-semibold text-zinc-700">
                    <span>
                      {searchSource === "spotify"
                        ? "Matched from Spotify link"
                        : "Search results"}
                    </span>
                    <span className="tabular-nums">{searchResults.length} found</span>
                  </div>
                  {searchResults.map((track) => {
                    const previewKey = `search-${track.id}`;
                    const isTrackPlaying = playingKey === previewKey;
                    const isTrackLoading = loadingPreviewKey === previewKey;
                    const isTop =
                      draftTopTrack.title.toLowerCase() ===
                        track.title.toLowerCase() &&
                      draftTopTrack.artist.toLowerCase() ===
                        track.artist.toLowerCase();
                    const isAdded = draftFavorites.some(
                      (item) =>
                        item.title.toLowerCase() === track.title.toLowerCase() &&
                        item.artist.toLowerCase() === track.artist.toLowerCase()
                    );

                    return (
                      <div
                        key={track.id}
                        className="flex flex-col gap-2.5 px-3.5 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <TrackArtworkTile
                            artworkUrl={track.artworkUrl}
                            albumColor={track.albumColor}
                            title={track.title}
                            sizeClass="h-11 w-11"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-zinc-950">
                              {track.title}
                            </p>
                            <p className="truncate text-xs text-zinc-700 tabular-nums">
                              {track.artist} · {track.duration}
                              {track.genre ? ` · ${track.genre}` : ""}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            disabled={isTrackLoading}
                            aria-pressed={isTrackPlaying}
                            aria-label={
                              isTrackPlaying
                                ? `Pause preview of ${track.title}`
                                : `Preview ${track.title}`
                            }
                            onClick={() =>
                              onTogglePreview({
                                key: previewKey,
                                title: track.title,
                                artist: track.artist,
                                previewUrl: track.previewUrl,
                              })
                            }
                            className={cn(
                              "inline-flex h-10 w-10 min-h-[40px] min-w-[40px] cursor-pointer items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-950 transition hover:bg-zinc-100",
                              focusRingClasses
                            )}
                          >
                            {isTrackLoading ? (
                              <Loader2
                                aria-hidden="true"
                                className="h-3.5 w-3.5 animate-spin"
                                strokeWidth={1.75}
                              />
                            ) : isTrackPlaying ? (
                              <Pause
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                            ) : (
                              <Play
                                aria-hidden="true"
                                className="ml-0.5 h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSetAsTopTrack(track)}
                            className={cn(
                              "inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold transition",
                              focusRingClasses,
                              isTop
                                ? "bg-zinc-950 text-white"
                                : "border border-zinc-300 bg-white text-zinc-950 hover:bg-zinc-100"
                            )}
                          >
                            {isTop && (
                              <Check
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                                strokeWidth={2}
                              />
                            )}
                            <span>Top Track</span>
                          </button>

                          <button
                            type="button"
                            disabled={isAdded}
                            onClick={() => handleAddToOnRepeat(track)}
                            className={cn(
                              "inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold transition disabled:cursor-default",
                              focusRingClasses,
                              isAdded
                                ? "border border-emerald-300 bg-emerald-50 text-emerald-900"
                                : "bg-[#7B1113] text-white hover:bg-[#5E0D0F]"
                            )}
                          >
                            {isAdded ? (
                              <>
                                <Check
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5"
                                  strokeWidth={2}
                                />
                                <span>Added</span>
                              </>
                            ) : (
                              <span>Add</span>
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Tracks Summary */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-900">
                  Your Rotation ({draftFavorites.length}/4 On Repeat)
                </span>
                <span className="text-xs text-zinc-600">
                  Pick 1 Top Track and 2 On Repeat to unlock matches
                </span>
              </div>

              <div
                className={cn(
                  "space-y-2.5 rounded-2xl border p-3 transition-colors",
                  trimmingTarget?.kind === "top"
                    ? "border-[#7B1113]/50 bg-rose-50/50"
                    : "border-zinc-200 bg-zinc-50/80"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-3">
                    <TrackArtworkTile
                      artworkUrl={draftTopTrack.artworkUrl}
                      albumColor={draftTopTrack.albumColor}
                      title={draftTopTrack.title}
                      sizeClass="h-10 w-10"
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#7B1113]">
                        Top Track
                      </p>
                      <p className="truncate text-sm font-semibold text-zinc-950">
                        {draftTopTrack.title || "Select a Top Track above"}
                      </p>
                      <p className="truncate text-xs text-zinc-700 tabular-nums">
                        {draftTopTrack.artist
                          ? `${draftTopTrack.artist}${draftTopTrack.duration ? ` · ${draftTopTrack.duration}` : ""}`
                          : "Search a song above to set your Top Track"}
                        {formatClipRangeBadge(
                          draftTopTrack.clipStartSec,
                          draftTopTrack.clipDurationSec
                        ) && (
                          <span className="ml-1.5 font-semibold text-[#7B1113]">
                            ·{" "}
                            {formatClipRangeBadge(
                              draftTopTrack.clipStartSec,
                              draftTopTrack.clipDurationSec
                            )}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-0.5">
                    <button
                      type="button"
                      disabled={!draftTopTrack.title.trim()}
                      aria-label={`Choose which part of ${draftTopTrack.title || "Top Track"} plays`}
                      aria-pressed={trimmingTarget?.kind === "top"}
                      title="Pick song clip"
                      onClick={() => handleToggleTrimmer({ kind: "top" })}
                      className={cn(
                        "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40",
                        focusRingClasses,
                        trimmingTarget?.kind === "top"
                          ? "bg-[#7B1113] text-white"
                          : "text-zinc-700 hover:bg-zinc-200/70 hover:text-zinc-950"
                      )}
                    >
                      <Pencil
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.5}
                      />
                    </button>
                    <button
                      type="button"
                      disabled={
                        !draftTopTrack.title.trim() &&
                        !draftTopTrack.artist.trim()
                      }
                      onClick={handleClearTopTrack}
                      aria-label="Remove Top Track"
                      className={cn(
                        "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-rose-50 hover:text-[#7B1113] disabled:cursor-not-allowed disabled:opacity-40",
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
                </div>

                <AnimatePresence initial={false}>
                  {trimmingTarget?.kind === "top" &&
                    draftTopTrack.title.trim() && (
                      <motion.div
                        key="trimmer-top"
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, height: 0 }
                        }
                        animate={{ opacity: 1, height: "auto" }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, height: 0 }
                        }
                        transition={{ duration: 0.22, ease: "easeOut" }}
                        className="overflow-hidden"
                      >
                        <SongClipTrimmer
                          track={draftTopTrack}
                          reducedMotion={Boolean(prefersReducedMotion)}
                          onApply={handleApplyTopClip}
                          onCancel={() => setTrimmingTarget(null)}
                        />
                      </motion.div>
                    )}
                </AnimatePresence>
              </div>

              {draftFavorites.length > 0 && (
                <div className="divide-y divide-zinc-200 overflow-hidden rounded-2xl border border-zinc-200 bg-white">
                  {draftFavorites.map((track, index) => {
                    const isTrimmingThis =
                      trimmingTarget?.kind === "repeat" &&
                      trimmingTarget.trackId === track.id;
                    const clipBadge = formatClipRangeBadge(
                      track.clipStartSec,
                      track.clipDurationSec
                    );
                    return (
                      <div
                        key={track.id}
                        className={cn(
                          "space-y-2.5 px-3 py-2 transition-colors",
                          isTrimmingThis && "bg-rose-50/50"
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <TrackArtworkTile
                              artworkUrl={track.artworkUrl}
                              albumColor={track.albumColor}
                              title={track.title || `Track ${index + 1}`}
                              sizeClass="h-9 w-9"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-zinc-950">
                                {track.title || `Track ${index + 1}`}
                              </p>
                              <p className="truncate text-xs text-zinc-700 tabular-nums">
                                {track.artist || "Artist"} · {track.duration}
                                {clipBadge && (
                                  <span className="ml-1.5 font-semibold text-[#7B1113]">
                                    · {clipBadge}
                                  </span>
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button
                              type="button"
                              aria-label={`Choose which part of ${track.title || `track ${index + 1}`} plays`}
                              aria-pressed={isTrimmingThis}
                              title="Pick song clip"
                              onClick={() =>
                                handleToggleTrimmer({
                                  kind: "repeat",
                                  trackId: track.id,
                                })
                              }
                              className={cn(
                                "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full transition",
                                focusRingClasses,
                                isTrimmingThis
                                  ? "bg-[#7B1113] text-white"
                                  : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                              )}
                            >
                              <Pencil
                                aria-hidden="true"
                                className="h-4 w-4"
                                strokeWidth={1.5}
                              />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveFavoriteTrack(track.id)}
                              aria-label={`Remove ${track.title || `track ${index + 1}`}`}
                              className={cn(
                                "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-rose-50 hover:text-[#7B1113]",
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
                        </div>

                        <AnimatePresence initial={false}>
                          {isTrimmingThis && (
                            <motion.div
                              key={`trimmer-${track.id}`}
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, height: 0 }
                              }
                              animate={{ opacity: 1, height: "auto" }}
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, height: 0 }
                              }
                              transition={{ duration: 0.22, ease: "easeOut" }}
                              className="overflow-hidden pb-1"
                            >
                              <SongClipTrimmer
                                track={track}
                                reducedMotion={Boolean(prefersReducedMotion)}
                                onApply={(clip) =>
                                  handleApplyRepeatClip(track.id, clip)
                                }
                                onCancel={() => setTrimmingTarget(null)}
                              />
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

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
              <span className="mb-1.5 flex items-center justify-between text-xs font-semibold text-zinc-900">
                <span>Listening Aura</span>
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
                    "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-zinc-950 px-4 text-xs font-semibold text-white transition hover:bg-zinc-800",
                    focusRingClasses
                  )}
                >
                  Add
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

  const [viewerProfile, setViewerProfile] = useState<UserProfile | null>(null);
  const activeProfile = viewerProfile ?? storedProfile ?? DEMO_USER_PROFILE;

  const [twins, setTwins] = useState<MusicTwinProfile[]>([]);
  const [twinsLoaded, setTwinsLoaded] = useState(false);
  const [twinsUnlocked, setTwinsUnlocked] = useState(false);
  const [twinsError, setTwinsError] = useState<string | null>(null);

  // Built-in zero-friction inline Song Picker state
  const quickSearchInputRef = useRef<HTMLInputElement | null>(null);
  const [pickerQuery, setPickerQuery] = useState("");
  const [pickerResults, setPickerResults] = useState<MusicSearchResult[]>([]);
  const [pickerSource, setPickerSource] = useState<string | null>(null);
  const [pickerSearching, setPickerSearching] = useState(false);
  const [pickerSaving, setPickerSaving] = useState(false);
  const [pickerFeedback, setPickerFeedback] =
    useState<PickerFeedbackState | null>(null);
  const lastAutoAddedLinkRef = useRef<string | null>(null);

  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [selectedTwin, setSelectedTwin] = useState<MusicTwinProfile | null>(
    null
  );
  const [isEditCardOpen, setIsEditCardOpen] = useState(false);

  // Real 30-second audio preview playback state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const resolvedPreviewCacheRef = useRef<Map<string, string>>(new Map());
  const playbackRequestIdRef = useRef(0);
  const activeAudioKeyRef = useRef<string | null>(null);
  const activeClipWindowRef = useRef<{ startSec: number; endSec: number } | null>(
    null
  );
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [loadingPreviewKey, setLoadingPreviewKey] = useState<string | null>(
    null
  );
  const [previewNotice, setPreviewNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!previewNotice) return;
    const timer = window.setTimeout(() => setPreviewNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [previewNotice]);

  useEffect(() => {
    const audio = new Audio();
    audio.preload = "metadata";
    audioRef.current = audio;

    const handleEnded = () => {
      activeAudioKeyRef.current = null;
      activeClipWindowRef.current = null;
      setPlayingKey(null);
    };
    const handleTimeUpdate = () => {
      const win = activeClipWindowRef.current;
      if (win && audio.currentTime >= win.endSec) {
        audio.pause();
        activeAudioKeyRef.current = null;
        activeClipWindowRef.current = null;
        setPlayingKey(null);
      }
    };
    const handleError = () => {
      if (!activeAudioKeyRef.current) return;
      activeAudioKeyRef.current = null;
      activeClipWindowRef.current = null;
      setPlayingKey(null);
      setLoadingPreviewKey(null);
      setLiveAnnouncement("Audio preview unavailable for this track.");
    };

    audio.addEventListener("ended", handleEnded);
    audio.addEventListener("timeupdate", handleTimeUpdate);
    audio.addEventListener("error", handleError);

    return () => {
      playbackRequestIdRef.current += 1;
      activeAudioKeyRef.current = null;
      activeClipWindowRef.current = null;
      audio.pause();
      audio.src = "";
      audio.removeEventListener("ended", handleEnded);
      audio.removeEventListener("timeupdate", handleTimeUpdate);
      audio.removeEventListener("error", handleError);
      audioRef.current = null;
    };
  }, []);

  const stopPreview = useCallback((prefix?: string) => {
    const currentKey = activeAudioKeyRef.current;
    if (prefix && (!currentKey || !currentKey.startsWith(prefix))) {
      return;
    }
    playbackRequestIdRef.current += 1;
    activeAudioKeyRef.current = null;
    activeClipWindowRef.current = null;
    const audio = audioRef.current;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // Ignore if media is not yet seekable
      }
    }
    setPlayingKey(null);
    setLoadingPreviewKey(null);
  }, []);

  const fetchTwins = useCallback(async () => {
    try {
      const res = await fetch("/api/music/twins", { cache: "no-store" });
      const data = (await res.json()) as MusicTwinsApiResponse;
      if (!res.ok || !data.ok) {
        setTwinsError(data.error ?? "Unable to load Music Twins.");
        return;
      }
      if (data.viewerProfile) {
        setViewerProfile(data.viewerProfile);
        saveStoredProfile(data.viewerProfile);
      }
      const nextTwins = Array.isArray(data.twins) ? data.twins : [];
      const unlocked = Boolean(data.unlocked);
      setTwinsUnlocked(unlocked);
      setTwins(nextTwins);
      setTwinsError(null);
      try {
        window.sessionStorage.setItem(
          "haumeyt_top_music_twin_v1",
          JSON.stringify({ unlocked, topTwin: nextTwins[0] ?? null })
        );
      } catch {
        // Ignore sessionStorage quota errors cleanly.
      }
    } catch {
      setTwinsError("Network error while loading Music Twins.");
    } finally {
      setTwinsLoaded(true);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchTwins();
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchTwins]);

  const userMusicCard = useMemo(
    () => buildDefaultMusicCard(activeProfile),
    [activeProfile]
  );

  const matchesUnlocked =
    twinsUnlocked || isMusicCardSetupComplete(activeProfile);

  const fetchFreshPreviewUrl = useCallback(
    async (title: string, artist: string): Promise<string | undefined> => {
      const cacheKey = `${title.trim().toLowerCase()}::${artist.trim().toLowerCase()}`;
      try {
        const res = await fetch(
          `/api/music/search?q=${encodeURIComponent(`${title} ${artist}`)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return undefined;
        const data = (await res.json()) as {
          ok?: boolean;
          results?: MusicSearchResult[];
        };
        const candidates = (data.results ?? []).filter(
          (item) => Boolean(item.previewUrl) && !isExpiredPreviewUrl(item.previewUrl)
        );
        const preferred =
          candidates.find((item) => !isExpiringPreviewHost(item.previewUrl)) ??
          candidates[0];
        if (preferred?.previewUrl) {
          resolvedPreviewCacheRef.current.set(cacheKey, preferred.previewUrl);
          return preferred.previewUrl;
        }
        return undefined;
      } catch {
        return undefined;
      }
    },
    []
  );

  const handleTogglePreview = useCallback(
    async (req: PlayPreviewRequest) => {
      const audio = audioRef.current;
      if (!audio) return;

      if (playingKey === req.key) {
        playbackRequestIdRef.current += 1;
        activeAudioKeyRef.current = null;
        audio.pause();
        setPlayingKey(null);
        setLoadingPreviewKey(null);
        setPreviewNotice(null);
        setLiveAnnouncement(`Paused ${req.title}.`);
        return;
      }

      playAsmrSfx("tap");
      const requestId = ++playbackRequestIdRef.current;
      activeAudioKeyRef.current = req.key;
      audio.pause();
      setPlayingKey(null);
      setPreviewNotice(null);

      const cacheKey = `${req.title.trim().toLowerCase()}::${req.artist.trim().toLowerCase()}`;
      const cachedUrl = resolvedPreviewCacheRef.current.get(cacheKey);
      let candidateUrl =
        cachedUrl && !isExpiredPreviewUrl(cachedUrl)
          ? cachedUrl
          : req.previewUrl && !isExpiredPreviewUrl(req.previewUrl)
            ? req.previewUrl
            : undefined;
      let usedFreshLookup = false;

      if (!candidateUrl) {
        setLoadingPreviewKey(req.key);
        candidateUrl = await fetchFreshPreviewUrl(req.title, req.artist);
        usedFreshLookup = true;
        if (playbackRequestIdRef.current === requestId) {
          setLoadingPreviewKey(null);
        }
      }

      if (playbackRequestIdRef.current !== requestId) {
        return;
      }

      if (!candidateUrl) {
        activeAudioKeyRef.current = null;
        const msg = `No 30-second audio preview found for ${req.title}.`;
        setPreviewNotice(msg);
        setLiveAnnouncement(msg);
        return;
      }

      const startSec =
        typeof req.clipStartSec === "number" && req.clipStartSec > 0
          ? req.clipStartSec
          : 0;
      const endSec =
        typeof req.clipDurationSec === "number" && req.clipDurationSec >= 5
          ? Math.min(30, startSec + req.clipDurationSec)
          : null;

      const attemptPlayUrl = async (url: string): Promise<boolean> => {
        activeClipWindowRef.current =
          endSec !== null ? { startSec, endSec } : null;
        audio.src = url;
        audio.load();

        if (startSec > 0) {
          await new Promise<void>((resolve) => {
            if (audio.readyState >= 1) {
              resolve();
              return;
            }
            const timer = window.setTimeout(() => {
              audio.removeEventListener("loadedmetadata", onReady);
              audio.removeEventListener("error", onReady);
              resolve();
            }, 5000);
            const onReady = () => {
              window.clearTimeout(timer);
              audio.removeEventListener("loadedmetadata", onReady);
              audio.removeEventListener("error", onReady);
              resolve();
            };
            audio.addEventListener("loadedmetadata", onReady, { once: true });
            audio.addEventListener("error", onReady, { once: true });
          });
          if (playbackRequestIdRef.current !== requestId) {
            return false;
          }
          const maxSeek = Number.isFinite(audio.duration)
            ? Math.max(0, audio.duration - 1)
            : 29;
          try {
            audio.currentTime = Math.min(startSec, maxSeek);
          } catch {
            // Continue playback from start if seek is not yet available.
          }
        }

        await audio.play();
        return playbackRequestIdRef.current === requestId;
      };

      try {
        const started = await attemptPlayUrl(candidateUrl);
        if (!started) {
          if (playbackRequestIdRef.current !== requestId) {
            audio.pause();
          }
          return;
        }
        setPlayingKey(req.key);
        setLiveAnnouncement(`Playing preview of ${req.title} by ${req.artist}.`);
      } catch {
        if (playbackRequestIdRef.current !== requestId) return;

        // Retry once with a fresh preview URL in case a stored CDN link expired.
        if (!usedFreshLookup) {
          setLoadingPreviewKey(req.key);
          const freshUrl = await fetchFreshPreviewUrl(req.title, req.artist);
          if (playbackRequestIdRef.current === requestId) {
            setLoadingPreviewKey(null);
          }
          if (playbackRequestIdRef.current !== requestId) return;
          if (freshUrl && freshUrl !== candidateUrl) {
            try {
              const retried = await attemptPlayUrl(freshUrl);
              if (retried) {
                setPlayingKey(req.key);
                setLiveAnnouncement(
                  `Playing preview of ${req.title} by ${req.artist}.`
                );
                return;
              }
            } catch {
              // Fall through to error notice below.
            }
          }
        }

        if (playbackRequestIdRef.current === requestId) {
          activeAudioKeyRef.current = null;
          activeClipWindowRef.current = null;
          setPlayingKey(null);
          const msg = `Could not play preview of ${req.title}.`;
          setPreviewNotice(msg);
          setLiveAnnouncement(msg);
        }
      }
    },
    [fetchFreshPreviewUrl, playingKey]
  );

  const persistMusicCard = useCallback(
    async (nextCard: UserMusicCard, successMessage: string) => {
      setPickerSaving(true);
      setPickerFeedback(null);
      try {
        const res = await fetch("/api/music/card", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            listeningAura: nextCard.listeningAura,
            topTrack: nextCard.topTrack,
            favoriteTracks: nextCard.favoriteTracks,
            vibeTags: nextCard.vibeTags,
            accentTheme: nextCard.accentTheme,
            ...(nextCard.topArtists ? { topArtists: nextCard.topArtists } : {}),
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          profile?: UserProfile;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.profile) {
          setPickerFeedback({
            kind: "error",
            message:
              data.error ?? "Sign in with your HAU email to save your songs.",
          });
          setLiveAnnouncement(
            data.error ?? "Could not save song to your Music Card."
          );
          return false;
        }
        setViewerProfile(data.profile);
        saveStoredProfile(data.profile);
        setPickerFeedback({ kind: "success", message: successMessage });
        setLiveAnnouncement(successMessage);
        void fetchTwins();
        return true;
      } catch {
        setPickerFeedback({
          kind: "error",
          message: "Network error while saving your Music Card.",
        });
        return false;
      } finally {
        setPickerSaving(false);
      }
    },
    [fetchTwins]
  );

  const handleQuickSetAnthem = useCallback(
    async (track: MusicSearchResult, fromSpotifyLink = false) => {
      playAsmrSfx("select");
      const nextTags =
        track.genre &&
        userMusicCard.vibeTags.length < 6 &&
        !userMusicCard.vibeTags.some(
          (t) => t.toLowerCase() === track.genre!.toLowerCase()
        )
          ? [...userMusicCard.vibeTags, track.genre]
          : userMusicCard.vibeTags;
      const nextCard: UserMusicCard = {
        ...userMusicCard,
        topTrack: {
          id: "top-track",
          title: track.title,
          artist: track.artist,
          duration: track.duration,
          albumColor: track.albumColor,
          artworkUrl: track.artworkUrl,
          previewUrl: track.previewUrl,
          genre: track.genre,
          spotifyUrl: track.spotifyUrl,
        },
        vibeTags: nextTags,
      };
      await persistMusicCard(
        nextCard,
        fromSpotifyLink
          ? `Added "${track.title}" from Spotify link as your Anthem.`
          : `Set "${track.title}" as your Anthem.`
      );
    },
    [persistMusicCard, userMusicCard]
  );

  const handleQuickAddRepeat = useCallback(
    async (track: MusicSearchResult, fromSpotifyLink = false) => {
      const exists = userMusicCard.favoriteTracks.some(
        (item) =>
          item.title.toLowerCase() === track.title.toLowerCase() &&
          item.artist.toLowerCase() === track.artist.toLowerCase()
      );
      if (exists) {
        setPickerFeedback({
          kind: "success",
          message: `"${track.title}" is already in your On Repeat list.`,
        });
        return;
      }
      if (userMusicCard.favoriteTracks.length >= 4) {
        setPickerFeedback({
          kind: "error",
          message:
            "On Repeat is full (4/4). Open Edit Card to swap out a track.",
        });
        return;
      }
      playAsmrSfx("select");
      const nextCard: UserMusicCard = {
        ...userMusicCard,
        favoriteTracks: [
          ...userMusicCard.favoriteTracks,
          {
            id: track.id,
            title: track.title,
            artist: track.artist,
            duration: track.duration,
            albumColor: track.albumColor,
            artworkUrl: track.artworkUrl,
            previewUrl: track.previewUrl,
            genre: track.genre,
            spotifyUrl: track.spotifyUrl,
          },
        ],
      };
      await persistMusicCard(
        nextCard,
        fromSpotifyLink
          ? `Auto-added "${track.title}" from Spotify link.`
          : `Added "${track.title}" to On Repeat.`
      );
    },
    [persistMusicCard, userMusicCard]
  );

  const runPickerSearch = useCallback(
    async (raw: string) => {
      const q = raw.trim();
      if (q.length < 2) {
        stopPreview("picker-");
        setPickerResults([]);
        setPickerSource(null);
        setPickerSearching(false);
        return;
      }

      setPickerSearching(true);
      setPickerFeedback(null);
      try {
        const res = await fetch(
          `/api/music/search?q=${encodeURIComponent(q)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          ok?: boolean;
          source?: string;
          results?: MusicSearchResult[];
          error?: string;
        };
        if (!res.ok || !data.ok) {
          stopPreview("picker-");
          setPickerFeedback({
            kind: "error",
            message: data.error ?? "Could not search songs right now.",
          });
          setPickerResults([]);
          return;
        }
        const results = Array.isArray(data.results) ? data.results.slice(0, 6) : [];
        setPickerSource(data.source ?? "catalog");
        setPickerResults(results);
        if (
          activeAudioKeyRef.current?.startsWith("picker-") &&
          !results.some((item) => `picker-${item.id}` === activeAudioKeyRef.current)
        ) {
          stopPreview("picker-");
        }

        // Shortcut: pasting a Spotify song link auto-adds the exact matched song immediately.
        if (
          data.source === "spotify" &&
          results[0] &&
          lastAutoAddedLinkRef.current !== q
        ) {
          lastAutoAddedLinkRef.current = q;
          if (!activeProfile.musicCard?.topTrack?.title?.trim()) {
            void handleQuickSetAnthem(results[0], true);
          } else {
            void handleQuickAddRepeat(results[0], true);
          }
        }
      } catch {
        setPickerFeedback({
          kind: "error",
          message: "Network error while searching songs. Please try again.",
        });
      } finally {
        setPickerSearching(false);
      }
    },
    [
      activeProfile.musicCard,
      handleQuickAddRepeat,
      handleQuickSetAnthem,
      stopPreview,
    ]
  );

  useEffect(() => {
    const q = pickerQuery.trim();
    if (q.length < 2) return;
    const isSpotifyLink = SPOTIFY_LINK_PATTERN.test(q);
    const delayMs = isSpotifyLink ? 60 : 300;
    const timer = window.setTimeout(() => {
      void runPickerSearch(q);
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [pickerQuery, runPickerSearch]);

  const handleToggleTwinConnect = useCallback(
    async (twin: MusicTwinProfile) => {
      playAsmrSfx("select");
      const prevConnected = twin.connected;
      const nextConnected = !prevConnected;

      setTwins((prev) =>
        prev.map((item) =>
          item.id === twin.id ? { ...item, connected: nextConnected } : item
        )
      );
      setSelectedTwin((prev) =>
        prev && prev.id === twin.id ? { ...prev, connected: nextConnected } : prev
      );
      setLiveAnnouncement(
        nextConnected
          ? `Connected with ${twin.name}.`
          : `Disconnected from ${twin.name}.`
      );

      if (!twin.email) return;

      try {
        const res = await fetch("/api/profile/follow", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ targetEmail: twin.email }),
        });
        if (!res.ok) {
          throw new Error("Follow request failed");
        }
      } catch {
        setTwins((prev) =>
          prev.map((item) =>
            item.id === twin.id ? { ...item, connected: prevConnected } : item
          )
        );
        setSelectedTwin((prev) =>
          prev && prev.id === twin.id
            ? { ...prev, connected: prevConnected }
            : prev
        );
        setLiveAnnouncement(`Could not update connection with ${twin.name}.`);
      }
    },
    []
  );

  const filteredTwins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return twins.filter((twin) => {
      if (filterTab === "connected" && !twin.connected) return false;
      if (
        filterTab === "top90" &&
        (!matchesUnlocked || twin.matchPercent < 90)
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
  }, [filterTab, matchesUnlocked, searchQuery, twins]);

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      <p role="status" aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </p>

      <AnimatePresence initial={false}>
        {previewNotice && (
          <motion.p
            key={previewNotice}
            role="alert"
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: prefersReducedMotion ? 0.12 : 0.2 }}
            className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-900"
          >
            {previewNotice}
          </motion.p>
        )}
      </AnimatePresence>

      {/* Top Editorial Header */}
      <header className="mb-6 flex items-start justify-between gap-4 border-b border-zinc-200 pb-5 sm:items-end">
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Music Twin
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-700">
            Find your Music Twin and connect maybe there&apos;s another chapter
            you could unlock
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
            loading="eager"
            unoptimized={shouldUnoptimizeImage(activeProfile.avatarUrl)}
            className="h-11 w-11 rounded-full object-cover ring-2 ring-zinc-300 transition group-hover:ring-[#7B1113]"
          />
        </Link>
      </header>

      {/* Your Music Card & Taste Sync Hub */}
      <section
        aria-label="Your Music Card and Music Sync"
        className="mb-8 grid grid-cols-1 items-start gap-4 lg:grid-cols-2"
      >
        <YourMusicCard
          profile={activeProfile}
          card={userMusicCard}
          matchesUnlocked={matchesUnlocked}
          playingKey={playingKey}
          loadingPreviewKey={loadingPreviewKey}
          prefersReducedMotion={prefersReducedMotion}
          onEdit={() => setIsEditCardOpen(true)}
          onTogglePreview={handleTogglePreview}
        />

        {/* Dark Smoked-Glass Sync Hub Card with SynthWaveVisualizer */}
        <div
          className={cn(
            "relative flex flex-col justify-between overflow-hidden rounded-3xl border bg-[#121216] p-4 text-white shadow-lg transition sm:p-6",
            matchesUnlocked
              ? "border-emerald-400/45"
              : "border-zinc-800 hover:border-zinc-700"
          )}
        >
          <div
            aria-hidden="true"
            className={cn(
              "pointer-events-none absolute inset-0",
              matchesUnlocked
                ? "bg-[radial-gradient(circle_at_top_right,rgba(20,125,57,0.42),transparent_62%)]"
                : "bg-[radial-gradient(circle_at_top_right,rgba(123,17,19,0.42),transparent_62%)]"
            )}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.06),transparent_36%)]"
          />

          <div className="relative z-10 flex flex-1 flex-col justify-between gap-4">
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-white">
                    Pick Your Rotation
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-zinc-200 sm:text-sm">
                    {matchesUnlocked
                      ? "Tap any song below to update your Anthem or On Repeat in one tap."
                      : "Pick 1 Anthem and 2 On Repeat songs, or paste a Spotify link, to unlock match scores."}
                  </p>
                </div>

                <SynthWaveVisualizer
                  connected={matchesUnlocked}
                  reducedMotion={prefersReducedMotion}
                />
              </div>

              {/* Built-in Instant Song Search + Spotify Link Paste */}
              <div>
                <label htmlFor="quick-song-picker" className="sr-only">
                  Search songs or paste a Spotify song link
                </label>
                <SearchInputWithDissolve
                  inputRef={quickSearchInputRef}
                  id="quick-song-picker"
                  surface="dark"
                  value={pickerQuery}
                  loading={pickerSearching}
                  onValueChange={(val) => {
                    setPickerQuery(val);
                    if (val.trim().length < 2) {
                      stopPreview("picker-");
                      setPickerResults([]);
                      setPickerSource(null);
                      lastAutoAddedLinkRef.current = null;
                    }
                  }}
                  onClear={() => {
                    stopPreview("picker-");
                    setPickerResults([]);
                    setPickerSource(null);
                    lastAutoAddedLinkRef.current = null;
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void runPickerSearch(pickerQuery);
                    }
                  }}
                  placeholder="Search a song, artist, or Spotify link"
                  clearLabel="Clear quick song search"
                  inputClassName={cn(
                    "min-h-[44px] w-full rounded-full border border-white/25 bg-black/40 pr-11 pl-10 text-base text-white placeholder:text-zinc-400 focus-visible:border-white sm:text-sm",
                    focusRingOnDarkClasses
                  )}
                  overlayClassName="text-base sm:text-sm"
                />
              </div>

              {/* Quick-pick artist chips or live song results */}
              {pickerResults.length > 0 ? (
                <div className="no-scrollbar max-h-56 divide-y divide-white/10 overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-black/35 backdrop-blur-md">
                  {pickerSource === "spotify" && (
                    <div className="px-3 py-1.5 text-xs font-medium text-emerald-200">
                      Matched from Spotify link
                    </div>
                  )}
                  {pickerResults.map((track) => {
                    const previewKey = `picker-${track.id}`;
                    const isTrackPlaying = playingKey === previewKey;
                    const isTrackLoading = loadingPreviewKey === previewKey;
                    const isAnthem =
                      activeProfile.musicCard?.topTrack?.title?.toLowerCase() ===
                        track.title.toLowerCase() &&
                      activeProfile.musicCard?.topTrack?.artist?.toLowerCase() ===
                        track.artist.toLowerCase();
                    const isRepeat = Boolean(
                      activeProfile.musicCard?.favoriteTracks?.some(
                        (item) =>
                          item.title.toLowerCase() === track.title.toLowerCase() &&
                          item.artist.toLowerCase() === track.artist.toLowerCase()
                      )
                    );

                    return (
                      <div
                        key={track.id}
                        className="flex flex-col gap-2.5 px-3 py-3 sm:flex-row sm:items-center sm:justify-between"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <TrackArtworkTile
                            artworkUrl={track.artworkUrl}
                            albumColor={track.albumColor}
                            title={track.title}
                            sizeClass="h-10 w-10"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-white">
                              {track.title}
                            </p>
                            <p className="truncate text-xs text-zinc-300 tabular-nums">
                              {track.artist} · {track.duration}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center justify-end gap-1.5">
                          <button
                            type="button"
                            disabled={isTrackLoading}
                            aria-pressed={isTrackPlaying}
                            aria-label={
                              isTrackPlaying
                                ? `Pause preview of ${track.title}`
                                : `Play 30 second preview of ${track.title}`
                            }
                            onClick={() =>
                              void handleTogglePreview({
                                key: previewKey,
                                title: track.title,
                                artist: track.artist,
                                previewUrl: track.previewUrl,
                              })
                            }
                            className={cn(
                              "inline-flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 text-white transition hover:bg-white/20 sm:h-9 sm:w-9 sm:min-h-[36px] sm:min-w-[36px]",
                              focusRingOnDarkClasses
                            )}
                          >
                            {isTrackLoading ? (
                              <Loader2
                                aria-hidden="true"
                                className="h-3.5 w-3.5 animate-spin"
                                strokeWidth={1.75}
                              />
                            ) : isTrackPlaying ? (
                              <Pause
                                aria-hidden="true"
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                            ) : (
                              <Play
                                aria-hidden="true"
                                className="ml-0.5 h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                            )}
                          </button>
                          <button
                            type="button"
                            disabled={pickerSaving}
                            onClick={() => void handleQuickSetAnthem(track)}
                            className={cn(
                              "inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold transition disabled:opacity-60 sm:min-h-[36px] sm:px-2.5",
                              focusRingOnDarkClasses,
                              isAnthem
                                ? "bg-white text-zinc-950"
                                : "border border-white/25 bg-white/10 text-white hover:bg-white/20"
                            )}
                          >
                            {isAnthem && (
                              <Check aria-hidden="true" className="h-3 w-3" strokeWidth={2.5} />
                            )}
                            <span>Anthem</span>
                          </button>
                          <button
                            type="button"
                            disabled={pickerSaving || isRepeat}
                            onClick={() => void handleQuickAddRepeat(track)}
                            className={cn(
                              "inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold transition disabled:cursor-default disabled:opacity-75 sm:min-h-[36px] sm:px-2.5",
                              focusRingOnDarkClasses,
                              isRepeat
                                ? "border border-emerald-400/40 bg-emerald-500/20 text-emerald-100"
                                : "bg-[#7B1113] text-white hover:bg-[#991619]"
                            )}
                          >
                            {isRepeat ? (
                              <Check aria-hidden="true" className="h-3 w-3" strokeWidth={2.5} />
                            ) : null}
                            <span>{isRepeat ? "Added" : "Add"}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  <p className="text-xs font-semibold text-zinc-200">
                    Popular artists
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_PICK_ARTISTS.map((artist) => (
                      <button
                        key={artist}
                        type="button"
                        onClick={() => {
                          playAsmrSfx("tap");
                          setPickerQuery(artist);
                          void runPickerSearch(artist);
                        }}
                        className={cn(
                          "min-h-[44px] cursor-pointer rounded-full border border-white/25 bg-white/10 px-4 text-xs font-semibold text-white transition hover:border-white/50 hover:bg-white/20",
                          focusRingOnDarkClasses
                        )}
                      >
                        {artist}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {pickerFeedback && (
                <div
                  role={pickerFeedback.kind === "success" ? "status" : "alert"}
                  className={cn(
                    "flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs font-medium",
                    pickerFeedback.kind === "success"
                      ? "border-emerald-400/40 bg-emerald-950/60 text-emerald-100"
                      : "border-amber-300/40 bg-amber-950/60 text-amber-100"
                  )}
                >
                  <span className="inline-flex min-w-0 items-center gap-2">
                    {pickerFeedback.kind === "success" ? (
                      <Check
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-emerald-300"
                        strokeWidth={2}
                      />
                    ) : (
                      <AlertCircle
                        aria-hidden="true"
                        className="h-4 w-4 shrink-0 text-amber-300"
                        strokeWidth={1.75}
                      />
                    )}
                    <span className="truncate">{pickerFeedback.message}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setPickerFeedback(null)}
                    aria-label="Dismiss message"
                    className={cn(
                      "inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-white/80 hover:bg-white/10",
                      focusRingOnDarkClasses
                    )}
                  >
                    <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-2.5 border-t border-white/15 pt-4 sm:flex-row sm:items-center sm:justify-end">
              {pickerSaving && (
                <span className="text-xs font-medium text-zinc-200 sm:mr-auto">
                  Saving to your card...
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  playAsmrSfx("click");
                  setIsEditCardOpen(true);
                }}
                className={cn(
                  "inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center rounded-full border border-white/25 bg-white/10 px-5 text-xs font-semibold text-white transition hover:bg-white/20 sm:w-auto",
                  focusRingOnDarkClasses
                )}
              >
                Customize Card
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Music Twin Discovery Grid */}
      <section aria-labelledby="music-discovery-heading">
        <h2
          id="music-discovery-heading"
          className="mb-3 text-sm font-semibold text-zinc-950"
        >
          Discover Music Twins
        </h2>

        <div className="mb-5 flex flex-col gap-3 border-b border-zinc-200 pb-3 sm:flex-row sm:items-end sm:justify-between">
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
                  onClick={() => {
                    playAsmrSfx("tap");
                    setFilterTab(tab.id);
                    setLiveAnnouncement(`Filtered to ${tab.label}.`);
                  }}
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

          <div className="w-full sm:w-72">
            <label htmlFor="music-twin-search" className="sr-only">
              Search Music Twins
            </label>
            <SearchInputWithDissolve
              id="music-twin-search"
              value={searchQuery}
              onValueChange={setSearchQuery}
              onClear={() => setLiveAnnouncement("Search cleared.")}
              placeholder="Search Angelites, artists, vibes..."
              clearLabel="Clear search"
              iconClassName="text-zinc-700"
              inputClassName={cn(
                "min-h-[44px] w-full rounded-2xl border border-zinc-400 bg-white pr-11 pl-10 text-sm text-zinc-950 placeholder:text-zinc-600 focus-visible:border-zinc-950",
                focusRingClasses
              )}
            />
          </div>
        </div>

        {!matchesUnlocked &&
          !(filterTab === "top90" && filteredTwins.length === 0) && (
            <p className="mb-4 flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-700">
              <Music2
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-[#7B1113]"
                strokeWidth={1.5}
              />
              <span>
                Pick 1 Anthem and 2 On Repeat tracks above to unlock match
                percentages.
              </span>
            </p>
          )}

        {twinsError && (
          <div
            role="alert"
            className="mb-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
          >
            {twinsError}
          </div>
        )}

        <SkeletonReveal
          loading={!twinsLoaded}
          skeleton={<MusicTwinSkeleton count={3} />}
          label="Loading Music Twins..."
        >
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
                {filterTab === "top90" && !matchesUnlocked ? (
                  <>
                    <Music2
                      aria-hidden="true"
                      className="mx-auto mb-3 h-10 w-10 text-[#7B1113]"
                      strokeWidth={1.5}
                    />
                    <p className="text-base font-bold tracking-tight text-zinc-950">
                      Complete your Music Card to see 90%+ matches
                    </p>
                    <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
                      Pick 1 Anthem and at least 2 On Repeat songs to calculate
                      real compatibility with Angelites.
                    </p>
                    <div className="mt-5 flex justify-center">
                      <button
                        type="button"
                        onClick={() => {
                          playAsmrSfx("click");
                          quickSearchInputRef.current?.focus();
                          quickSearchInputRef.current?.scrollIntoView({
                            behavior: prefersReducedMotion ? "auto" : "smooth",
                            block: "center",
                          });
                        }}
                        className={cn(
                          "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-6 text-sm font-semibold text-white transition hover:bg-[#5E0D0F]",
                          focusRingClasses
                        )}
                      >
                        <Search
                          aria-hidden="true"
                          className="h-4 w-4"
                          strokeWidth={1.5}
                        />
                        <span>Pick Your Songs</span>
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
                        setLiveAnnouncement(
                          "Filters reset. Showing all Music Twins."
                        );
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
                    matchPercent={matchesUnlocked && twin.matchPercent >= 0 ? twin.matchPercent : null}
                    isConnected={twin.connected}
                    playingKey={playingKey}
                    loadingPreviewKey={loadingPreviewKey}
                    prefersReducedMotion={prefersReducedMotion}
                    onOpenModal={setSelectedTwin}
                    onToggleConnect={handleToggleTwinConnect}
                    onTogglePreview={handleTogglePreview}
                  />
                ))}
              </div>
            )}
          </AnimatePresence>
        </SkeletonReveal>
      </section>

      {typeof document !== "undefined" &&
        createPortal(
          <>
            <AnimatePresence>
              {isEditCardOpen && (
                <EditMusicCardModal
                  key={userMusicCard.updatedAt ?? "edit-music-card"}
                  profile={activeProfile}
                  initialCard={userMusicCard}
                  playingKey={playingKey}
                  loadingPreviewKey={loadingPreviewKey}
                  prefersReducedMotion={prefersReducedMotion}
                  onClose={() => {
                    stopPreview("search-");
                    setIsEditCardOpen(false);
                  }}
                  onTogglePreview={handleTogglePreview}
                  onStopPreview={stopPreview}
                  onSaved={(savedProfile) => {
                    stopPreview("search-");
                    setViewerProfile(savedProfile);
                    saveStoredProfile(savedProfile);
                    setIsEditCardOpen(false);
                    setLiveAnnouncement("Music card saved.");
                    void fetchTwins();
                  }}
                />
              )}
            </AnimatePresence>

            <AnimatePresence>
              {selectedTwin && (
                <MusicTwinDetailModal
                  key={selectedTwin.id}
                  twin={selectedTwin}
                  matchPercent={
                    matchesUnlocked && selectedTwin.matchPercent >= 0
                      ? selectedTwin.matchPercent
                      : null
                  }
                  isConnected={selectedTwin.connected}
                  playingKey={playingKey}
                  loadingPreviewKey={loadingPreviewKey}
                  prefersReducedMotion={prefersReducedMotion}
                  onClose={() => {
                    stopPreview(selectedTwin.id);
                    setSelectedTwin(null);
                  }}
                  onSetupCard={() => {
                    stopPreview(selectedTwin.id);
                    setIsEditCardOpen(true);
                  }}
                  onToggleConnect={handleToggleTwinConnect}
                  onTogglePreview={handleTogglePreview}
                />
              )}
            </AnimatePresence>
          </>,
          document.body
        )}
    </div>
  );
}
