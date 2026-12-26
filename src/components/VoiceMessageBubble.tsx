"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import { Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

const VOICE_PLAY_EVENT = "haumeyt:voice-play";
const BAR_COUNT = 24;
const SPEED_OPTIONS = [1, 1.5, 2] as const;

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function buildWaveformHeights(seedKey: string): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedKey.length; i += 1) {
    hash ^= seedKey.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const bars: number[] = [];
  for (let i = 0; i < BAR_COUNT; i += 1) {
    hash ^= i + 17;
    hash = Math.imul(hash, 16777619);
    const norm = Math.abs(hash % 100) / 100;
    const waveShape = 0.4 + 0.6 * Math.sin((i / (BAR_COUNT - 1)) * Math.PI);
    const heightPct = Math.round(24 + norm * 70 * waveShape);
    bars.push(Math.max(22, Math.min(96, heightPct)));
  }
  return bars;
}

export interface VoiceMessageBubbleProps {
  id: string;
  src: string;
  durationSec?: number;
  isMe: boolean;
}

export default function VoiceMessageBubble({
  id,
  src,
  durationSec,
  isMe,
}: VoiceMessageBubbleProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [loadedDuration, setLoadedDuration] = useState<number>(
    durationSec && durationSec > 0 ? durationSec : 0
  );
  const [speedIndex, setSpeedIndex] = useState(0);
  const [audioError, setAudioError] = useState(false);

  const bars = useMemo(() => buildWaveformHeights(id || src), [id, src]);
  const playbackRate = SPEED_OPTIONS[speedIndex];

  const effectiveDuration =
    Number.isFinite(loadedDuration) && loadedDuration > 0
      ? loadedDuration
      : durationSec && durationSec > 0
        ? durationSec
        : 0;

  const progress =
    effectiveDuration > 0
      ? Math.min(1, Math.max(0, currentTime / effectiveDuration))
      : 0;

  // Pause this bubble if another voice message starts playing
  useEffect(() => {
    const onOtherPlay = (event: Event) => {
      const custom = event as CustomEvent<{ id?: string }>;
      if (custom.detail?.id !== id && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlaying(false);
      }
    };
    window.addEventListener(VOICE_PLAY_EVENT, onOtherPlay);
    return () => {
      window.removeEventListener(VOICE_PLAY_EVENT, onOtherPlay);
    };
  }, [id]);

  // Pause audio cleanly on unmount
  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      audioEl?.pause();
    };
  }, []);

  function syncMetadataDuration(el: HTMLAudioElement) {
    if (Number.isFinite(el.duration) && el.duration > 0) {
      setLoadedDuration(el.duration);
    } else if (durationSec && durationSec > 0) {
      setLoadedDuration(durationSec);
    }
  }

  async function togglePlay() {
    const el = audioRef.current;
    if (!el) return;

    if (!el.paused) {
      el.pause();
      setIsPlaying(false);
      return;
    }

    setAudioError(false);
    window.dispatchEvent(new CustomEvent(VOICE_PLAY_EVENT, { detail: { id } }));
    el.playbackRate = playbackRate;
    try {
      await el.play();
      setIsPlaying(true);
    } catch {
      setIsPlaying(false);
      setAudioError(true);
    }
  }

  function seekToRatio(ratio: number) {
    const el = audioRef.current;
    if (!el || effectiveDuration <= 0) return;
    const clamped = Math.min(1, Math.max(0, ratio));
    const nextSec = clamped * effectiveDuration;
    if (Number.isFinite(el.duration) && el.duration > 0) {
      el.currentTime = Math.min(el.duration, nextSec);
    } else {
      el.currentTime = nextSec;
    }
    setCurrentTime(nextSec);
  }

  function handleTrackClick(event: ReactMouseEvent<HTMLDivElement>) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    seekToRatio((event.clientX - rect.left) / rect.width);
  }

  function handleSliderKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (effectiveDuration <= 0) return;
    if (event.key === "ArrowRight") {
      event.preventDefault();
      seekToRatio((currentTime + 5) / effectiveDuration);
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      seekToRatio((currentTime - 5) / effectiveDuration);
    } else if (event.key === "Home") {
      event.preventDefault();
      seekToRatio(0);
    } else if (event.key === "End") {
      event.preventDefault();
      seekToRatio(1);
    }
  }

  function cycleSpeed() {
    const nextIndex = (speedIndex + 1) % SPEED_OPTIONS.length;
    setSpeedIndex(nextIndex);
    if (audioRef.current) {
      audioRef.current.playbackRate = SPEED_OPTIONS[nextIndex];
    }
  }

  const filledCount = Math.round(progress * BAR_COUNT);
  const displayTime =
    isPlaying || currentTime > 0
      ? formatTime(currentTime)
      : formatTime(effectiveDuration);

  return (
    <div
      className={cn(
        "flex w-[248px] max-w-full items-center gap-2.5 rounded-[22px] px-3 py-2.5 sm:w-[272px]",
        isMe
          ? "rounded-br-md bg-[#7B1113] text-white"
          : "rounded-bl-md bg-zinc-100 text-zinc-950"
      )}
    >
      <audio
        ref={audioRef}
        src={src}
        preload="metadata"
        onLoadedMetadata={(e) => syncMetadataDuration(e.currentTarget)}
        onDurationChange={(e) => syncMetadataDuration(e.currentTarget)}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => {
          setIsPlaying(false);
          setCurrentTime(0);
        }}
        onPause={() => setIsPlaying(false)}
        onError={() => {
          setIsPlaying(false);
          setAudioError(true);
        }}
      />

      {/* Play / Pause Button */}
      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={isPlaying ? "Pause voice message" : "Play voice message"}
        className={cn(
          "flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2",
          isMe
            ? "bg-white text-[#7B1113] hover:bg-zinc-100 focus-visible:outline-white"
            : "bg-[#7B1113] text-white hover:bg-[#5E0D0F] focus-visible:outline-[#7B1113]"
        )}
      >
        {isPlaying ? (
          <Pause aria-hidden="true" className="h-4 w-4 fill-current" strokeWidth={1.75} />
        ) : (
          <Play
            aria-hidden="true"
            className="ml-0.5 h-4 w-4 fill-current"
            strokeWidth={1.75}
          />
        )}
      </button>

      {/* Waveform Seek Track + Timer */}
      <div className="min-w-0 flex-1">
        <div
          ref={trackRef}
          role="slider"
          tabIndex={0}
          aria-label="Voice message progress"
          aria-valuemin={0}
          aria-valuemax={Math.max(1, Math.round(effectiveDuration))}
          aria-valuenow={Math.round(currentTime)}
          aria-valuetext={`${formatTime(currentTime)} of ${formatTime(effectiveDuration)}`}
          onClick={handleTrackClick}
          onKeyDown={handleSliderKeyDown}
          className="flex h-7 cursor-pointer items-center justify-between gap-[2px] rounded-md px-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current"
        >
          {bars.map((heightPct, idx) => {
            const active = idx < filledCount;
            return (
              <span
                key={idx}
                aria-hidden="true"
                style={{ height: `${heightPct}%` }}
                className={cn(
                  "w-[3px] rounded-full transition-colors duration-100",
                  isMe
                    ? active
                      ? "bg-white"
                      : "bg-white/40"
                    : active
                      ? "bg-[#7B1113]"
                      : "bg-zinc-400"
                )}
              />
            );
          })}
        </div>

        <div className="mt-0.5 flex items-center justify-between gap-2 px-0.5">
          <span
            className={cn(
              "text-[11px] font-medium tabular-nums",
              isMe ? "text-white/90" : "text-zinc-700"
            )}
          >
            {audioError ? "Unavailable" : displayTime}
          </span>
          <button
            type="button"
            onClick={cycleSpeed}
            aria-label={`Playback speed ${playbackRate}x. Activate to change.`}
            className={cn(
              "min-h-[22px] cursor-pointer rounded-full px-1.5 text-[10px] font-bold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-1",
              isMe
                ? "bg-white/20 text-white hover:bg-white/30 focus-visible:outline-white"
                : "bg-zinc-200 text-zinc-900 hover:bg-zinc-300 focus-visible:outline-[#7B1113]"
            )}
          >
            {playbackRate}x
          </button>
        </div>
      </div>
    </div>
  );
}
