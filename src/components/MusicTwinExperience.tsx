"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  AudioLines,
  Check,
  Disc3,
  IdCard,
  MessageCircle,
  Music2,
  Pause,
  Play,
  Radio,
  Search,
  ShieldCheck,
  UserPlus,
  X,
} from "lucide-react";
import { CAMPUS_SPOTS, HAU_COLLEGES } from "@/lib/constants";
import { DEMO_USER_PROFILE, SEED_MUSIC_TWINS } from "@/lib/db";
import {
  cn,
  getStoredProfile,
  playAsmrSfx,
  saveStoredProfile,
  subscribeStoredProfile,
} from "@/lib/utils";
import type { HauCollege, MusicProvider, MusicTwinProfile } from "@/types";
import { SessionShareModal } from "@/components/SessionShareModal";

type FilterTab = "all" | "spotify" | "apple" | "top90";

interface StreamingProviderConfig {
  id: MusicProvider;
  name: string;
  tagline: string;
  auraLabel: string;
  accentBg: string;
  accentText: string;
  ringColor: string;
  barColor: string;
}

const STREAMING_PROVIDERS: StreamingProviderConfig[] = [
  {
    id: "spotify",
    name: "Spotify",
    tagline: "Sync your daily mixes, OPM Indie rotations & top artists",
    auraLabel: "Midnight OPM Indie & Chill Study Beats",
    accentBg: "bg-[#1DB954]",
    accentText: "text-[#1DB954]",
    ringColor: "border-[#1DB954]/30 bg-[#1DB954]/[0.05]",
    barColor: "bg-[#1DB954]",
  },
  {
    id: "apple",
    name: "Apple Music",
    tagline: "Import Lossless favorites, Replay stats & late night R&B",
    auraLabel: "Golden Hour R&B & Acoustic Replay",
    accentBg: "bg-[#FA243C]",
    accentText: "text-[#FA243C]",
    ringColor: "border-[#FA243C]/30 bg-[#FA243C]/[0.05]",
    barColor: "bg-[#FA243C]",
  },
];

const FILTER_TABS: Array<{ id: FilterTab; label: string }> = [
  { id: "all", label: "All" },
  { id: "spotify", label: "Spotify" },
  { id: "apple", label: "Apple Music" },
  { id: "top90", label: "90%+ Match" },
];

const COLLEGE_SPOT_MAP: Record<HauCollege, string> = {
  SOC: "GGN Ground Floor",
  SNAMS: "PGN Building Lobby",
  SEA: "Covered Court",
  SHTM: "Main Cafeteria",
  SBA: "HAU Chapel Plaza",
  CCJEF: "SJH Study Hall",
  BED: "Plaza of Martyrs",
};

const EQUALIZER_BARS = [
  { id: "eq-1", peak: 18, rest: 6, duration: 0.72 },
  { id: "eq-2", peak: 24, rest: 10, duration: 0.56 },
  { id: "eq-3", peak: 14, rest: 7, duration: 0.84 },
  { id: "eq-4", peak: 22, rest: 8, duration: 0.62 },
  { id: "eq-5", peak: 16, rest: 5, duration: 0.78 },
];

function EqualizerBars({
  active,
  barColor,
}: {
  active: boolean;
  barColor: string;
}) {
  return (
    <div
      className="flex h-6 items-end gap-1"
      aria-label={active ? "Audio aura synced" : "Audio aura paused"}
    >
      {EQUALIZER_BARS.map((bar) => (
        <motion.span
          key={bar.id}
          animate={
            active
              ? {
                  height: [bar.rest, bar.peak, Math.round(bar.peak * 0.55), bar.peak],
                }
              : { height: 5 }
          }
          transition={
            active
              ? {
                  duration: bar.duration,
                  repeat: Infinity,
                  repeatType: "mirror",
                  ease: "easeInOut",
                }
              : { duration: 0.2 }
          }
          className={cn(
            "w-1 rounded-full transition-colors",
            active ? barColor : "bg-zinc-300"
          )}
        />
      ))}
    </div>
  );
}

function MatchRing({ percent }: { percent: number }) {
  const radius = 21;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (percent / 100) * circumference;

  return (
    <div className="relative flex h-14 w-14 shrink-0 items-center justify-center">
      <svg className="h-14 w-14 -rotate-90" viewBox="0 0 52 52">
        <circle
          cx="26"
          cy="26"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          className="text-zinc-100"
        />
        <motion.circle
          cx="26"
          cy="26"
          r={radius}
          fill="none"
          stroke={percent >= 90 ? "#7B1113" : "#E5A823"}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xs font-bold leading-none text-zinc-950">
          {percent}%
        </span>
        <span className="mt-0.5 text-[9px] font-medium text-zinc-500">
          Match
        </span>
      </div>
    </div>
  );
}

export function MusicTwinExperience() {
  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const activeProfile = storedProfile ?? DEMO_USER_PROFILE;

  const [providerOverrides, setProviderOverrides] = useState<MusicProvider[] | null>(
    null
  );
  const connectedProviders =
    providerOverrides ?? activeProfile.connectedMusicProviders;

  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [playingTwinId, setPlayingTwinId] = useState<string | null>(null);
  const [connectedTwins, setConnectedTwins] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {};
    for (const twin of SEED_MUSIC_TWINS) {
      initial[twin.id] = twin.connected;
    }
    return initial;
  });
  const [shareTwin, setShareTwin] = useState<MusicTwinProfile | null>(null);

  function handleToggleProvider(provider: MusicProvider) {
    playAsmrSfx("select");
    const isConnected = connectedProviders.includes(provider);
    const nextProviders = isConnected
      ? connectedProviders.filter((p) => p !== provider)
      : [...connectedProviders, provider];

    setProviderOverrides(nextProviders);
    if (storedProfile) {
      saveStoredProfile({
        ...storedProfile,
        connectedMusicProviders: nextProviders,
      });
    }
  }

  function handleToggleTwinConnect(twinId: string) {
    playAsmrSfx("select");
    setConnectedTwins((prev) => ({
      ...prev,
      [twinId]: !prev[twinId],
    }));
  }

  function handleTogglePreview(twinId: string) {
    playAsmrSfx("select");
    setPlayingTwinId((prev) => (prev === twinId ? null : twinId));
  }

  const filteredTwins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return SEED_MUSIC_TWINS.filter((twin) => {
      if (filterTab === "spotify" && twin.provider !== "spotify") return false;
      if (filterTab === "apple" && twin.provider !== "apple") return false;
      if (filterTab === "top90" && twin.matchPercent < 90) return false;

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
  }, [filterTab, searchQuery]);

  const activeCampusSpot = shareTwin
    ? COLLEGE_SPOT_MAP[shareTwin.college] ?? CAMPUS_SPOTS[0]
    : CAMPUS_SPOTS[0];

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Top Editorial Header */}
      <div className="mb-6 flex flex-col gap-4 border-b border-zinc-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Music Twin
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Link Spotify or Apple Music to compute your listening aura and meet Angelites sharing your exact rotation.
          </p>
        </div>

        <Link
          href="/tap-id"
          onClick={() => playAsmrSfx("click")}
          className="inline-flex items-center gap-2 self-start rounded-full border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-900 shadow-2xs transition hover:border-zinc-950 sm:self-auto"
        >
          <IdCard className="h-4 w-4 text-[#7B1113]" strokeWidth={1.5} />
          <span>Verify via Tap ID</span>
        </Link>
      </div>

      {/* Streaming Services Section (Spotify & Apple Music) */}
      <section aria-label="Streaming Service Connections" className="mb-8">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-xs font-semibold text-zinc-700">
            Streaming Connections ({connectedProviders.length}/2 Synced)
          </h2>
          <span className="inline-flex items-center gap-1 text-xs font-medium text-zinc-600">
            <AudioLines className="h-3.5 w-3.5 text-[#7B1113]" strokeWidth={1.5} />
            {connectedProviders.length > 0 ? "Listening Aura Active" : "Connect a service"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {STREAMING_PROVIDERS.map((provider) => {
            const isConnected = connectedProviders.includes(provider.id);

            return (
              <motion.div
                key={provider.id}
                layout
                className={cn(
                  "relative overflow-hidden rounded-3xl border bg-white p-5 transition",
                  isConnected
                    ? provider.ringColor
                    : "border-zinc-200/90 hover:border-zinc-300"
                )}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-sm",
                        provider.accentBg
                      )}
                    >
                      {provider.id === "spotify" ? (
                        <Disc3 className="h-5 w-5" strokeWidth={1.5} />
                      ) : (
                        <Radio className="h-5 w-5" strokeWidth={1.5} />
                      )}
                    </span>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-bold text-zinc-950">
                          {provider.name}
                        </h3>
                        <span
                          className={cn(
                            "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                            isConnected
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-zinc-100 text-zinc-500"
                          )}
                        >
                          {isConnected ? "Connected" : "Not Connected"}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-zinc-600">
                        {provider.tagline}
                      </p>
                    </div>
                  </div>

                  <EqualizerBars
                    active={isConnected}
                    barColor={provider.barColor}
                  />
                </div>

                {/* Synced Listening Aura Preview */}
                <div className="mt-4 rounded-2xl border border-zinc-200/70 bg-white/80 px-3.5 py-2.5">
                  <p className="text-xs font-medium text-zinc-600">
                    {isConnected ? "Synced Listening Aura" : "Aura Preview"}
                  </p>
                  <p className="mt-0.5 text-xs font-semibold text-zinc-900">
                    {isConnected
                      ? provider.auraLabel
                      : `Connect ${provider.name} to unlock live taste matching`}
                  </p>
                  {isConnected && activeProfile.topTracks.length > 0 && (
                    <p className="mt-1 truncate text-[11px] text-zinc-500">
                      On Repeat: {activeProfile.topTracks.slice(0, 2).join(" • ")}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex items-center justify-between gap-3">
                  <span className="text-[11px] text-zinc-500">
                    {isConnected ? "Auto-updates with campus matches" : "1-tap OAuth demo sync"}
                  </span>

                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.94 }}
                    transition={{ type: "spring", stiffness: 450, damping: 24 }}
                    onClick={() => handleToggleProvider(provider.id)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition",
                      isConnected
                        ? "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
                        : cn(provider.accentBg, "text-white shadow-xs hover:opacity-95")
                    )}
                  >
                    {isConnected ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
                        <span>Disconnect</span>
                      </>
                    ) : (
                      <>
                        <Music2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Connect {provider.name}</span>
                      </>
                    )}
                  </motion.button>
                </div>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Music Twin Discovery Controls */}
      <section aria-label="Music Twin Discovery">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Filter Tabs */}
          <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto rounded-2xl border border-zinc-200 bg-white p-1">
            {FILTER_TABS.map((tab) => {
              const active = filterTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    playAsmrSfx("tap");
                    setFilterTab(tab.id);
                  }}
                  className={cn(
                    "relative shrink-0 rounded-xl px-3.5 py-1.5 text-xs font-semibold transition",
                    active ? "text-white" : "text-zinc-600 hover:text-zinc-950"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="music-filter-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-xl bg-zinc-950"
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search Bar */}
          <div className="relative w-full sm:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search artists, vibes, college..."
              aria-label="Search Music Twins"
              className="w-full rounded-2xl border border-zinc-200 bg-white py-2 pr-9 pl-10 text-xs text-zinc-900 placeholder:text-zinc-400 outline-none transition focus:border-zinc-950"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.5} />
              </button>
            )}
          </div>
        </div>

        {/* Discovery Grid */}
        <AnimatePresence mode="popLayout">
          {filteredTwins.length === 0 ? (
            <motion.div
              key="empty-twins"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="rounded-3xl border border-dashed border-zinc-300 bg-white p-10 text-center"
            >
              <Music2
                className="mx-auto mb-2.5 h-8 w-8 text-zinc-400"
                strokeWidth={1.5}
              />
              <p className="text-sm font-semibold text-zinc-900">
                No Angelite Music Twins match that filter
              </p>
              <p className="mt-1 text-xs text-zinc-500">
                Try clearing your search or switching back to All.
              </p>
            </motion.div>
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {filteredTwins.map((twin) => {
                const collegeMeta = HAU_COLLEGES.find(
                  (c) => c.code === twin.college
                );
                const isConnected = Boolean(connectedTwins[twin.id]);
                const isPlaying = playingTwinId === twin.id;

                return (
                  <motion.article
                    key={twin.id}
                    layout
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                    className="flex flex-col justify-between rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-2xs transition hover:border-zinc-300"
                  >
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
                            className="h-14 w-14 shrink-0 rounded-full border border-zinc-200 object-cover"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3 className="truncate text-base font-bold text-zinc-950">
                                {twin.name}
                              </h3>
                              <span
                                className={cn(
                                  "rounded-md border px-1.5 py-0.5 text-[10px] font-semibold",
                                  collegeMeta?.badgeBg ??
                                    "border-zinc-200 bg-zinc-100 text-zinc-700"
                                )}
                              >
                                {twin.college}
                              </span>
                            </div>
                            <p className="truncate text-xs text-zinc-500">
                              {twin.handle} • {twin.course}
                            </p>
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
                                  twin.provider === "spotify"
                                    ? "bg-[#1DB954]/10 text-[#15803D]"
                                    : "bg-[#FA243C]/10 text-[#BE123C]"
                                )}
                              >
                                {twin.provider === "spotify" ? (
                                  <Disc3 className="h-3 w-3" strokeWidth={1.5} />
                                ) : (
                                  <Radio className="h-3 w-3" strokeWidth={1.5} />
                                )}
                                {twin.provider === "spotify"
                                  ? "Spotify"
                                  : "Apple Music"}
                              </span>
                              <span className="truncate text-[11px] font-medium text-zinc-600">
                                {twin.listeningAura}
                              </span>
                            </div>
                          </div>
                        </div>

                        <MatchRing percent={twin.matchPercent} />
                      </div>

                      {/* Top Track Mini Player */}
                      <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-zinc-200/80 bg-zinc-50/80 p-3">
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={cn(
                              "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-xs",
                              twin.topTrack.albumColor
                            )}
                          >
                            <Music2 className="h-5 w-5" strokeWidth={1.5} />
                          </div>
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-zinc-600">
                              Top Track
                            </p>
                            <p className="truncate text-xs font-bold text-zinc-950">
                              {twin.topTrack.title}
                            </p>
                            <p className="truncate text-[11px] text-zinc-600">
                              {twin.topTrack.artist} • {twin.topTrack.duration}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                          {isPlaying && (
                            <EqualizerBars
                              active
                              barColor={
                                twin.provider === "spotify"
                                  ? "bg-[#1DB954]"
                                  : "bg-[#FA243C]"
                              }
                            />
                          )}
                          <button
                            type="button"
                            onClick={() => handleTogglePreview(twin.id)}
                            aria-label={
                              isPlaying
                                ? `Pause ${twin.topTrack.title}`
                                : `Preview ${twin.topTrack.title}`
                            }
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-zinc-950 text-white transition hover:bg-zinc-800 active:scale-95"
                          >
                            {isPlaying ? (
                              <Pause className="h-4 w-4" strokeWidth={1.5} />
                            ) : (
                              <Play className="ml-0.5 h-4 w-4" strokeWidth={1.5} />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Shared Tracks */}
                      <div className="mt-3.5 space-y-1.5">
                        <p className="text-[11px] font-medium text-zinc-600">
                          Shared Tracks
                        </p>
                        <div className="divide-y divide-zinc-100 rounded-2xl border border-zinc-100 bg-white">
                          {twin.sharedTracks.map((track) => (
                            <div
                              key={track.id}
                              className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={cn(
                                    "h-2.5 w-2.5 shrink-0 rounded-full bg-gradient-to-br",
                                    track.albumColor
                                  )}
                                />
                                <span className="truncate font-medium text-zinc-900">
                                  {track.title}
                                </span>
                                <span className="truncate text-zinc-500">
                                  • {track.artist}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] text-zinc-400">
                                {track.duration}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Vibe Tags */}
                      <div className="mt-3.5 flex flex-wrap gap-1.5">
                        {twin.vibeTags.map((tag) => (
                          <span
                            key={tag}
                            className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-0.5 text-[11px] font-medium text-zinc-700"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    </div>

                    {/* Action Footer */}
                    <div className="mt-5 space-y-2 border-t border-zinc-100 pt-4">
                      <div className="grid grid-cols-3 gap-2">
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.95 }}
                          onClick={() => handleToggleTwinConnect(twin.id)}
                          className={cn(
                            "inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition",
                            isConnected
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-800"
                              : "bg-[#7B1113] text-white hover:bg-[#650e10]"
                          )}
                        >
                          {isConnected ? (
                            <>
                              <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                              <span>Connected</span>
                            </>
                          ) : (
                            <>
                              <UserPlus className="h-3.5 w-3.5" strokeWidth={1.5} />
                              <span>Connect</span>
                            </>
                          )}
                        </motion.button>

                        <Link
                          href="/tap-id"
                          onClick={() => playAsmrSfx("click")}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs font-semibold text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50"
                        >
                          <IdCard className="h-3.5 w-3.5 text-[#7B1113]" strokeWidth={1.5} />
                          <span>Tap ID Check</span>
                        </Link>

                        <Link
                          href="/messages"
                          onClick={() => playAsmrSfx("click")}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-2.5 py-2 text-xs font-semibold text-zinc-800 transition hover:border-zinc-400 hover:bg-zinc-50"
                        >
                          <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>Message</span>
                        </Link>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          playAsmrSfx("click");
                          setShareTwin(twin);
                        }}
                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#7B1113]/20 bg-[#7B1113]/[0.04] px-3 py-2 text-[11px] font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/10"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Share Session Details for Campus Meetup</span>
                      </button>
                    </div>
                  </motion.article>
                );
              })}
            </div>
          )}
        </AnimatePresence>
      </section>

      <SessionShareModal
        key={shareTwin ? `${shareTwin.id}-open` : "music-share-closed"}
        open={Boolean(shareTwin)}
        onClose={() => setShareTwin(null)}
        defaultPartnerName={shareTwin?.name}
        defaultCampusSpot={activeCampusSpot}
      />
    </div>
  );
}
