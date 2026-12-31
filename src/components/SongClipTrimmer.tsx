"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { Loader2, Pause, Play } from "lucide-react";
import { cn, playAsmrSfx } from "@/lib/utils";
import type { UserMusicCardTrack } from "@/types";

const WAVE_BAR_COUNT = 48;
const CLIP_LENGTH_OPTIONS = [10, 15, 20, 30] as const;

function formatSec(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function buildTrackWaveform(seed: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < WAVE_BAR_COUNT; i += 1) {
    hash ^= i * 31 + 17;
    hash = Math.imul(hash, 16777619);
    const rand = Math.abs(hash % 100) / 100;
    const envelope = 0.45 + 0.55 * Math.sin((i / (WAVE_BAR_COUNT - 1)) * Math.PI);
    const pct = Math.round(22 + rand * 72 * envelope);
    bars.push(Math.max(20, Math.min(96, pct)));
  }
  return bars;
}

function isExpiredPreviewUrl(url?: string): boolean {
  if (!url) return true;
  const match = url.match(/(?:^|[?&#~])exp=(\d+)/i);
  if (!match) return false;
  const expSec = Number.parseInt(match[1], 10);
  if (!Number.isFinite(expSec)) return false;
  return expSec <= Math.floor(Date.now() / 1000) + 60;
}

export interface SongClipTrimmerProps {
  track: UserMusicCardTrack;
  reducedMotion?: boolean;
  onApply: (clip: {
    clipStartSec: number;
    clipDurationSec: number;
    previewUrl?: string;
  }) => void;
  onCancel: () => void;
}

export default function SongClipTrimmer({
  track,
  onApply,
  onCancel,
}: SongClipTrimmerProps) {
  const initialDuration =
    typeof track.clipDurationSec === "number" &&
    track.clipDurationSec >= 5 &&
    track.clipDurationSec <= 30
      ? Math.round(track.clipDurationSec)
      : 15;
  const initialStart =
    typeof track.clipStartSec === "number" && track.clipStartSec >= 0
      ? Math.min(Math.max(0, 30 - initialDuration), track.clipStartSec)
      : 0;

  const hasUsableInitialPreview =
    Boolean(track.previewUrl) && !isExpiredPreviewUrl(track.previewUrl);
  const [previewUrl, setPreviewUrl] = useState<string | null>(
    hasUsableInitialPreview ? (track.previewUrl ?? null) : null
  );
  const [resolving, setResolving] = useState(!hasUsableInitialPreview);
  const [totalDuration, setTotalDuration] = useState(30);
  const [clipDuration, setClipDuration] = useState(initialDuration);
  const [clipStart, setClipStart] = useState(initialStart);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playheadSec, setPlayheadSec] = useState(initialStart);
  const [audioUnavailable, setAudioUnavailable] = useState(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const trackElRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);
  const clipStartRef = useRef(initialStart);
  const clipDurationRef = useRef(initialDuration);

  useEffect(() => {
    clipStartRef.current = clipStart;
  }, [clipStart]);

  useEffect(() => {
    clipDurationRef.current = clipDuration;
  }, [clipDuration]);

  const bars = useMemo(
    () => buildTrackWaveform(`${track.title}:${track.artist}`),
    [track.title, track.artist]
  );

  // Resolve a fresh 30s preview URL if missing or expired (e.g. signed Deezer URL)
  useEffect(() => {
    if (hasUsableInitialPreview) return;
    let cancelled = false;
    async function fetchPreview() {
      try {
        const res = await fetch(
          `/api/music/search?q=${encodeURIComponent(`${track.title} ${track.artist}`)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as {
          ok?: boolean;
          results?: Array<{ previewUrl?: string }>;
        };
        const found = data.results?.find(
          (item) => Boolean(item.previewUrl) && !isExpiredPreviewUrl(item.previewUrl)
        );
        if (!cancelled) {
          if (found?.previewUrl) {
            setPreviewUrl(found.previewUrl);
            setAudioUnavailable(false);
          } else {
            setAudioUnavailable(true);
          }
        }
      } catch {
        if (!cancelled) setAudioUnavailable(true);
      } finally {
        if (!cancelled) setResolving(false);
      }
    }
    void fetchPreview();
    return () => {
      cancelled = true;
    };
  }, [hasUsableInitialPreview, track.artist, track.title]);

  // Create isolated preview Audio element and clean up on unmount
  useEffect(() => {
    if (!previewUrl) return;
    const audio = new Audio();
    audio.preload = "metadata";
    audio.src = previewUrl;
    audioRef.current = audio;

    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration) && audio.duration >= 5) {
        const dur = Math.min(30, audio.duration);
        setTotalDuration(dur);
        const maxStart = Math.max(0, dur - clipDurationRef.current);
        if (clipStartRef.current > maxStart) {
          setClipStart(Math.round(maxStart * 10) / 10);
          setPlayheadSec(Math.round(maxStart * 10) / 10);
        }
      }
    };

    const onTimeUpdate = () => {
      const start = clipStartRef.current;
      const end = start + clipDurationRef.current;
      if (audio.currentTime >= end) {
        audio.currentTime = start;
        setPlayheadSec(start);
      } else {
        setPlayheadSec(audio.currentTime);
      }
    };

    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);
    const onError = () => {
      setIsPlaying(false);
      setAudioUnavailable(true);
    };

    audio.addEventListener("loadedmetadata", onLoadedMetadata);
    audio.addEventListener("timeupdate", onTimeUpdate);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("play", onPlay);
    audio.addEventListener("error", onError);

    return () => {
      audio.pause();
      audio.src = "";
      audio.removeEventListener("loadedmetadata", onLoadedMetadata);
      audio.removeEventListener("timeupdate", onTimeUpdate);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("error", onError);
      audioRef.current = null;
    };
  }, [previewUrl]);

  const effectiveClipDuration = Math.min(clipDuration, totalDuration);
  const maxStart = Math.max(0, totalDuration - effectiveClipDuration);
  const safeClipStart = Math.min(maxStart, Math.max(0, clipStart));
  const clipEnd = Math.min(totalDuration, safeClipStart + effectiveClipDuration);

  const playFrom = useCallback(async (startSec: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    try {
      audio.currentTime = Math.max(0, startSec);
      setPlayheadSec(startSec);
      await audio.play();
    } catch {
      setIsPlaying(false);
    }
  }, []);

  async function togglePlay() {
    const audio = audioRef.current;
    if (!audio) return;
    playAsmrSfx("tap");
    if (!audio.paused) {
      audio.pause();
      return;
    }
    const resumeAt =
      playheadSec >= safeClipStart && playheadSec < clipEnd - 0.25
        ? playheadSec
        : safeClipStart;
    await playFrom(resumeAt);
  }

  function updateStartFromClientX(clientX: number) {
    const rect = trackElRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    const centeredStart = ratio * totalDuration - effectiveClipDuration / 2;
    const clamped = Math.min(maxStart, Math.max(0, centeredStart));
    const rounded = Math.round(clamped * 10) / 10;
    setClipStart(rounded);
    setPlayheadSec(rounded);
  }

  function handlePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (resolving) return;
    draggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateStartFromClientX(event.clientX);
  }

  function handlePointerMove(event: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    updateStartFromClientX(event.clientX);
  }

  function handlePointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (previewUrl) {
      void playFrom(clipStartRef.current);
    }
  }

  function handleSliderKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    const step = event.shiftKey ? 3 : 1;
    let next = safeClipStart;
    if (event.key === "ArrowRight") next = Math.min(maxStart, safeClipStart + step);
    else if (event.key === "ArrowLeft")
      next = Math.max(0, safeClipStart - step);
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = maxStart;
    else return;

    event.preventDefault();
    const rounded = Math.round(next * 10) / 10;
    setClipStart(rounded);
    setPlayheadSec(rounded);
    if (isPlaying) {
      void playFrom(rounded);
    }
  }

  function handleSelectLength(nextLen: number) {
    playAsmrSfx("tap");
    const boundedLen = Math.min(nextLen, Math.floor(totalDuration));
    setClipDuration(boundedLen);
    const nextMaxStart = Math.max(0, totalDuration - boundedLen);
    const nextStart = Math.round(Math.min(nextMaxStart, safeClipStart) * 10) / 10;
    setClipStart(nextStart);
    setPlayheadSec(nextStart);
    if (isPlaying) {
      void playFrom(nextStart);
    }
  }

  function handleDone() {
    playAsmrSfx("select");
    audioRef.current?.pause();
    onApply({
      clipStartSec: Math.round(safeClipStart * 10) / 10,
      clipDurationSec: Math.round(effectiveClipDuration),
      ...(previewUrl ? { previewUrl } : {}),
    });
  }

  function handleCancel() {
    playAsmrSfx("tap");
    audioRef.current?.pause();
    onCancel();
  }

  const windowLeftPct =
    totalDuration > 0 ? (safeClipStart / totalDuration) * 100 : 0;
  const windowWidthPct =
    totalDuration > 0 ? (effectiveClipDuration / totalDuration) * 100 : 100;
  const playheadPct =
    totalDuration > 0
      ? Math.min(100, Math.max(0, (playheadSec / totalDuration) * 100))
      : 0;

  return (
    <div
      role="region"
      aria-label={`Choose clip for ${track.title}`}
      className="space-y-3 rounded-2xl border border-zinc-200 bg-zinc-950 p-3.5 text-white shadow-inner"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-xs font-semibold text-white">
            Pick clip to play
          </p>
          <p className="text-[11px] text-zinc-300">
            Drag the bar to choose which part of {track.title || "this song"} plays.
          </p>
        </div>

        {/* Clip Length Pills */}
        <div
          role="group"
          aria-label="Clip duration"
          className="flex items-center gap-1"
        >
          {CLIP_LENGTH_OPTIONS.map((len) => {
            const active = clipDuration === len;
            return (
              <button
                key={len}
                type="button"
                aria-pressed={active}
                onClick={() => handleSelectLength(len)}
                className={cn(
                  "min-h-[30px] cursor-pointer rounded-full px-2.5 text-[11px] font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white",
                  active
                    ? "bg-white text-zinc-950"
                    : "bg-white/10 text-zinc-200 hover:bg-white/20"
                )}
              >
                {len}s
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive IG-Style Waveform Scrubber */}
      <div className="relative">
        <div
          ref={trackElRef}
          role="slider"
          tabIndex={0}
          aria-label="Clip start time"
          aria-valuemin={0}
          aria-valuemax={Math.round(maxStart)}
          aria-valuenow={Math.round(safeClipStart)}
          aria-valuetext={`${formatSec(safeClipStart)} to ${formatSec(clipEnd)}`}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          onKeyDown={handleSliderKeyDown}
          className="relative flex h-14 cursor-grab touch-none items-center justify-between gap-[2px] overflow-hidden rounded-xl bg-white/[0.06] px-2 select-none active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {bars.map((heightPct, idx) => {
            const barSec = (idx / (WAVE_BAR_COUNT - 1)) * totalDuration;
            const inWindow = barSec >= safeClipStart && barSec <= clipEnd;
            return (
              <span
                key={idx}
                aria-hidden="true"
                style={{ height: `${heightPct}%` }}
                className={cn(
                  "w-[3px] rounded-full transition-colors duration-100",
                  inWindow ? "bg-white" : "bg-white/25"
                )}
              />
            );
          })}

          {/* Selected Clip Window Frame */}
          <span
            aria-hidden="true"
            style={{
              left: `${windowLeftPct}%`,
              width: `${windowWidthPct}%`,
            }}
            className="pointer-events-none absolute inset-y-0 rounded-xl border-2 border-[#E5A823] bg-[#7B1113]/25 shadow-[0_0_0_1px_rgba(255,255,255,0.2)]"
          />

          {/* Live Playhead */}
          {isPlaying && (
            <span
              aria-hidden="true"
              style={{ left: `${playheadPct}%` }}
              className="pointer-events-none absolute inset-y-1 w-[2px] -translate-x-1/2 rounded-full bg-white shadow-sm"
            />
          )}
        </div>

        <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-zinc-300 tabular-nums">
          <span>{formatSec(safeClipStart)} to {formatSec(clipEnd)}</span>
          <span>{formatSec(totalDuration)} preview</span>
        </div>
      </div>

      {/* Controls Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={resolving || audioUnavailable || !previewUrl}
            onClick={() => void togglePlay()}
            aria-label={
              isPlaying
                ? `Pause clip of ${track.title}`
                : `Play clip of ${track.title}`
            }
            className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-white text-zinc-950 transition hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            {resolving ? (
              <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={1.75} />
            ) : isPlaying ? (
              <Pause aria-hidden="true" className="h-4 w-4 fill-current" strokeWidth={1.75} />
            ) : (
              <Play aria-hidden="true" className="ml-0.5 h-4 w-4 fill-current" strokeWidth={1.75} />
            )}
          </button>

          {audioUnavailable && (
            <span className="text-xs text-rose-200">
              Preview unavailable for this song.
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCancel}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full border border-white/25 px-4 text-xs font-semibold text-white transition hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDone}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-5 text-xs font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
