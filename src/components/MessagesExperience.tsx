"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type ClipboardEvent as ReactClipboardEvent,
  type FormEvent,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  Download,
  FileText,
  Heart,
  ImagePlus,
  Loader2,
  Mic,
  Paperclip,
  Pause,
  Play,
  Reply,
  Send,
  ShieldCheck,
  Smile,
  SmilePlus,
  Square,
  SquarePen,
  Trash2,
  X,
} from "lucide-react";
import MessageEmojiPicker from "@/components/MessageEmojiPicker";
import { SearchInputWithDissolve } from "@/components/SearchInputWithDissolve";
import { SkeletonBlock, SkeletonReveal } from "@/components/SkeletonReveal";
import VoiceMessageBubble from "@/components/VoiceMessageBubble";
import { DEMO_USER_PROFILE } from "@/lib/db";
import {
  compressImageForUpload,
  formatBytes,
  shouldUnoptimizeImage,
  uploadFileToSignedUrl,
} from "@/lib/mediaUtils";
import { setMobileNavHidden } from "@/lib/mobileNavVisibility";
import {
  cn,
  getStoredProfile,
  playAsmrSfx,
  profileHrefFromHandle,
  subscribeStoredProfile,
} from "@/lib/utils";
import type {
  CampusNoteItem,
  CampusNoteTheme,
  ChatAttachment,
  ChatMessage,
  ChatMessageReaction,
  ChatMessageReplyPreview,
  ChatThread,
  HauCollege,
  MessagingConnection,
  MessagingInboxPayload,
  SendMessageAttachmentInput,
  UploadableChatAttachmentType,
} from "@/types";

interface NoteThemeStyle {
  id: CampusNoteTheme;
  label: string;
  bubble: string;
  dot: string;
  swatch: string;
  check: string;
}

const NOTE_THEMES: NoteThemeStyle[] = [
  {
    id: "classic",
    label: "Classic White",
    bubble:
      "bg-white text-zinc-950 ring-1 ring-black/[0.06] shadow-[0_4px_14px_rgba(15,15,19,0.12),0_1px_3px_rgba(15,15,19,0.08)]",
    dot: "bg-white shadow-[0_2px_6px_rgba(15,15,19,0.14)]",
    swatch: "border-zinc-500 bg-white",
    check: "text-zinc-950",
  },
  {
    id: "maroon",
    label: "HAU Maroon",
    bubble:
      "bg-[#7B1113] text-white shadow-[0_6px_16px_rgba(123,17,19,0.32)]",
    dot: "bg-[#7B1113] shadow-[0_2px_6px_rgba(123,17,19,0.3)]",
    swatch: "border-[#5E0D0F] bg-[#7B1113]",
    check: "text-white",
  },
  {
    id: "obsidian",
    label: "Midnight Black",
    bubble: "bg-zinc-950 text-white shadow-[0_6px_16px_rgba(15,15,19,0.28)]",
    dot: "bg-zinc-950 shadow-[0_2px_6px_rgba(15,15,19,0.25)]",
    swatch: "border-zinc-800 bg-zinc-950",
    check: "text-white",
  },
  {
    id: "emerald",
    label: "Emerald Green",
    bubble: "bg-emerald-800 text-white shadow-[0_6px_16px_rgba(6,95,70,0.28)]",
    dot: "bg-emerald-800 shadow-[0_2px_6px_rgba(6,95,70,0.25)]",
    swatch: "border-emerald-900 bg-emerald-800",
    check: "text-white",
  },
  {
    id: "ocean",
    label: "Ocean Blue",
    bubble: "bg-sky-800 text-white shadow-[0_6px_16px_rgba(7,89,133,0.28)]",
    dot: "bg-sky-800 shadow-[0_2px_6px_rgba(7,89,133,0.25)]",
    swatch: "border-sky-900 bg-sky-800",
    check: "text-white",
  },
  {
    id: "violet",
    label: "Royal Violet",
    bubble: "bg-violet-800 text-white shadow-[0_6px_16px_rgba(91,33,182,0.28)]",
    dot: "bg-violet-800 shadow-[0_2px_6px_rgba(91,33,182,0.25)]",
    swatch: "border-violet-900 bg-violet-800",
    check: "text-white",
  },
  {
    id: "sunset",
    label: "Sunset Gradient",
    bubble:
      "bg-gradient-to-br from-rose-700 to-amber-700 text-white shadow-[0_6px_16px_rgba(190,18,60,0.28)]",
    dot: "bg-rose-700 shadow-[0_2px_6px_rgba(190,18,60,0.25)]",
    swatch: "border-rose-800 bg-gradient-to-br from-rose-700 to-amber-700",
    check: "text-white",
  },
  {
    id: "gold",
    label: "HAU Gold",
    bubble:
      "bg-[#F4C430] text-zinc-950 shadow-[0_6px_16px_rgba(180,131,0,0.28)]",
    dot: "bg-[#F4C430] shadow-[0_2px_6px_rgba(180,131,0,0.25)]",
    swatch: "border-[#9C7000] bg-[#F4C430]",
    check: "text-zinc-950",
  },
];

const NOTE_THEME_MAP: Record<CampusNoteTheme, NoteThemeStyle> =
  NOTE_THEMES.reduce(
    (acc, theme) => {
      acc[theme.id] = theme;
      return acc;
    },
    {} as Record<CampusNoteTheme, NoteThemeStyle>
  );

type InboxFilter = "all" | "unread";

interface ActiveParticipant {
  email: string;
  name: string;
  handle: string;
  college: HauCollege;
  avatarUrl: string;
  isFollowing?: boolean;
  followsYou?: boolean;
}

const ACTIVE_CHAT_POLL_MS = 12_000;
const IDLE_INBOX_POLL_MS = 30_000;
const QUICK_REACTIONS = ["❤️", "😂", "😮", "😢", "😡", "👍"] as const;
const MAX_VOICE_SECONDS = 120;
const RECORDING_BAR_COUNT = 18;
const FALLBACK_DATA_URL_MAX_BYTES = 2 * 1024 * 1024;

const CHAT_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);
const CHAT_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/x-m4v",
  "video/webm",
  "video/quicktime",
]);
const CHAT_AUDIO_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/aac",
]);
const CHAT_DOCUMENT_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
]);
const CHAT_EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  txt: "text/plain",
};

interface StagedChatAttachment {
  file: File;
  type: UploadableChatAttachmentType;
  mimeType: string;
  name: string;
  sizeLabel: string;
  previewUrl: string | null;
}

interface VoicePreviewState {
  blob: Blob;
  url: string;
  mimeType: string;
  durationSec: number;
}

function formatDurationLabel(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const total = Math.floor(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function previewLabelForAttachment(
  att?: SendMessageAttachmentInput | ChatAttachment | null
): string {
  if (!att) return "Message";
  if (att.type === "image") return "Sent a photo";
  if (att.type === "video") return "Sent a video";
  if (att.type === "audio") return "Sent a voice message";
  if (att.type === "document") return `Sent a file: ${att.name}`;
  return "Shared a HAUmeyt post";
}

function resolveChatFileInfo(
  file: File
):
  | { ok: true; type: UploadableChatAttachmentType; mimeType: string }
  | { ok: false; error: string } {
  const baseMime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  let mimeType =
    baseMime === "image/jpg"
      ? "image/jpeg"
      : baseMime === "video/x-m4v"
        ? "video/mp4"
        : baseMime;

  if (
    !CHAT_IMAGE_TYPES.has(mimeType) &&
    !CHAT_VIDEO_TYPES.has(mimeType) &&
    !CHAT_AUDIO_TYPES.has(mimeType) &&
    !CHAT_DOCUMENT_TYPES.has(mimeType)
  ) {
    const ext = file.name.split(".").pop()?.trim().toLowerCase() ?? "";
    const inferred = CHAT_EXT_TO_MIME[ext];
    if (!inferred) {
      return {
        ok: false,
        error:
          "Unsupported file. Send a photo, video, PDF, DOC/DOCX, PPTX, XLSX, or TXT file.",
      };
    }
    mimeType = inferred;
  }

  if (CHAT_IMAGE_TYPES.has(mimeType)) {
    if (file.size > 10 * 1024 * 1024) {
      return { ok: false, error: "Photos must be 10 MB or smaller." };
    }
    return { ok: true, type: "image", mimeType };
  }
  if (CHAT_VIDEO_TYPES.has(mimeType)) {
    if (file.size > 25 * 1024 * 1024) {
      return { ok: false, error: "Videos must be 25 MB or smaller." };
    }
    return { ok: true, type: "video", mimeType };
  }
  if (CHAT_AUDIO_TYPES.has(mimeType)) {
    if (file.size > 10 * 1024 * 1024) {
      return { ok: false, error: "Voice messages must be 10 MB or smaller." };
    }
    return { ok: true, type: "audio", mimeType };
  }
  if (file.size > 15 * 1024 * 1024) {
    return { ok: false, error: "Documents must be 15 MB or smaller." };
  }
  return { ok: true, type: "document", mimeType };
}

function isJumboEmojiMessage(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 32) return false;
  if (/[\p{L}\p{N}]/u.test(trimmed)) return false;

  const withoutSpaces = trimmed.replace(/\s+/g, "");
  if (!withoutSpaces) return false;

  let graphemes: string[];
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    graphemes = Array.from(segmenter.segment(withoutSpaces), (s) => s.segment);
  } else {
    graphemes = Array.from(withoutSpaces);
  }

  if (graphemes.length === 0 || graphemes.length > 3) return false;
  return graphemes.every((g) => /\p{Extended_Pictographic}/u.test(g));
}

function pickRecordingMimeType(): string {
  if (typeof MediaRecorder === "undefined") return "";
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
    "audio/ogg",
  ];
  for (const mime of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(mime)) return mime;
    } catch {
      // continue checking next codec
    }
  }
  return "";
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") resolve(reader.result);
      else reject(new Error("Could not read file data."));
    };
    reader.onerror = () => reject(new Error("Could not read file data."));
    reader.readAsDataURL(file);
  });
}

function audioExtensionFromMime(baseMime: string): string {
  if (baseMime === "audio/mp4" || baseMime === "audio/x-m4a") return "m4a";
  if (baseMime === "audio/ogg") return "ogg";
  if (baseMime === "audio/wav") return "wav";
  if (baseMime === "audio/mpeg") return "mp3";
  if (baseMime === "audio/aac") return "aac";
  return "webm";
}

function EmptyChatsSvg({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      aria-label="chat bubble cross"
      viewBox="0 0 163 146"
      className={className}
    >
      <path d="M59.3 8c-29 4-44.2 16.2-50 39.7-2.2 9.2-2.2 29.4.1 38.7 2.2 9.2 7.1 18 12.3 22.5 4.9 4 4.9 3 1.1 18.3-1.9 7.2-2 8.9-.9 10.2 3.2 3.9 11.1.8 25.4-9.9l6.1-4.6 7.5.8c4.2.4 15.9.7 26.1.7 27.7-.2 44.1-4.2 54-13.1 10.4-9.4 14.3-20.9 14.3-42.8 0-9.7-.5-16.1-1.7-21a55 55 0 0 0-13.1-25.4A62 62 0 0 0 114 9.4C105.2 7.6 68.9 6.7 59.3 8m54.1 7.4c25.4 5.8 35.9 21.2 35.9 52.6-.1 34.6-10.9 46.4-46.2 49.9a195 195 0 0 1-40.4 0c-10.4-1.1-11-1.1-13.5.9a161 161 0 0 1-19.4 13.1l-2.4.9 1.7-6.7c.9-3.6 1.9-8.7 2.2-11.3.6-4.6.6-4.6-5.7-11A28 28 0 0 1 17.2 91a80 80 0 0 1-1.6-42.8q6.5-29 43.6-34.2c9.9-1.4 46.1-.4 54.2 1.4"></path>
      <path d="M57.3 43.7c-2.8 1.1-.9 4.3 8.2 13.3l9.5 9.5-9.5 9.5c-9.5 9.5-11 12.2-7.8 13.4 1.2.5 4.3-1.9 11.5-9.1l9.8-9.7 9.9 9.7c7 6.9 10.3 9.5 11.5 9.1 3.2-1.2 1.5-4.1-7.9-13.4L83 66.5l9.5-9.5c9.4-9.4 11-12.2 7.9-13.4-1.2-.4-4.5 2.2-11.5 9.1L79 62.4l-9.9-9.7a149 149 0 0 0-10.2-9.6z"></path>
    </svg>
  );
}

function NoteCloudBubble({
  text,
  theme,
  size,
  isPlaceholder = false,
}: {
  text: string;
  theme: NoteThemeStyle;
  size: "tray" | "preview";
  isPlaceholder?: boolean;
}) {
  const isTray = size === "tray";
  return (
    <span className="relative inline-flex max-w-full flex-col items-center">
      <span
        className={cn(
          "relative z-10 text-center font-medium tracking-[-0.01em] transition-all duration-200",
          isTray
            ? "min-w-[54px] max-w-[96px] rounded-[18px] px-2.5 py-1.5 text-[11px] leading-[1.25]"
            : "min-w-[84px] max-w-[228px] rounded-[22px] px-4 py-2.5 text-sm leading-snug",
          theme.bubble,
          isPlaceholder && theme.id === "classic" && "text-zinc-600"
        )}
      >
        <span
          className={cn(
            "break-words",
            isTray ? "line-clamp-2" : "line-clamp-3"
          )}
        >
          {text}
        </span>
      </span>
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute z-20 rounded-full transition-colors duration-200",
          isTray
            ? "-bottom-1 left-3 h-2.5 w-2.5"
            : "-bottom-1.5 left-4 h-3.5 w-3.5",
          theme.dot
        )}
      />
      <span
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute z-20 rounded-full transition-colors duration-200",
          isTray
            ? "-bottom-2.5 left-5 h-1.5 w-1.5"
            : "-bottom-3.5 left-7 h-2 w-2",
          theme.dot
        )}
      />
    </span>
  );
}

function relationLabel(conn: {
  isFollowing?: boolean;
  followsYou?: boolean;
}): string | null {
  if (conn.isFollowing && conn.followsYou) return "Mutual";
  if (conn.isFollowing) return "Following";
  if (conn.followsYou) return "Follows you";
  return null;
}

function connectionToParticipant(conn: MessagingConnection): ActiveParticipant {
  return {
    email: conn.email,
    name: `${conn.firstName} ${conn.lastName}`.trim(),
    handle: conn.handle,
    college: conn.college,
    avatarUrl: conn.avatarUrl,
    isFollowing: conn.isFollowing,
    followsYou: conn.followsYou,
  };
}

function threadToParticipant(thread: ChatThread): ActiveParticipant {
  return {
    email:
      thread.participantEmail ??
      `${thread.participantHandle.replace(/^@+/, "")}@student.hau.edu.ph`.toLowerCase(),
    name: thread.participantName,
    handle: thread.participantHandle,
    college: thread.participantCollege,
    avatarUrl: thread.participantAvatar,
  };
}

function InboxSkeleton() {
  return (
    <div className="space-y-4 px-4 py-2">
      <div className="flex items-start gap-4 pt-1 pb-2">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="flex w-[70px] shrink-0 flex-col items-center gap-1.5">
            <SkeletonBlock className="h-5 w-14 rounded-full" />
            <SkeletonBlock className="h-14 w-14 rounded-full" />
            <SkeletonBlock className="h-3 w-12 rounded-full" />
          </div>
        ))}
      </div>
      <div className="space-y-2">
        {[0, 1, 2, 3].map((idx) => (
          <div key={idx} className="flex items-center gap-3 py-2">
            <SkeletonBlock className="h-13 w-13 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-2">
              <SkeletonBlock className="h-3.5 w-32 rounded-full" />
              <SkeletonBlock className="h-3 w-48 max-w-full rounded-full" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function MessagesExperience() {
  const prefersReducedMotion = useReducedMotion();
  const searchParams = useSearchParams();
  const toHandle = searchParams.get("to")?.trim() || null;

  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const currentUser = storedProfile ?? DEMO_USER_PROFILE;

  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [connections, setConnections] = useState<MessagingConnection[]>([]);
  const [notes, setNotes] = useState<CampusNoteItem[]>([]);
  const [myNote, setMyNote] = useState("");
  const [myNoteTheme, setMyNoteTheme] = useState<CampusNoteTheme>("classic");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [selectedParticipant, setSelectedParticipant] =
    useState<ActiveParticipant | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "chat">("list");

  useEffect(() => {
    setMobileNavHidden(mobileView === "chat");
    return () => {
      setMobileNavHidden(false);
    };
  }, [mobileView]);
  const [searchQuery, setSearchQuery] = useState("");
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>("all");

  const [draftText, setDraftText] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  // Media, emoji, and voice message state
  const [stagedAttachment, setStagedAttachment] =
    useState<StagedChatAttachment | null>(null);
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [lightboxImage, setLightboxImage] = useState<{
    url: string;
    name: string;
  } | null>(null);
  const [replyingTo, setReplyingTo] = useState<ChatMessageReplyPreview | null>(
    null
  );
  const [openReactionMenuId, setOpenReactionMenuId] = useState<string | null>(
    null
  );
  const [highlightedMessageId, setHighlightedMessageId] = useState<
    string | null
  >(null);
  const messageRowRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const highlightTimerRef = useRef<number | null>(null);

  const [voiceState, setVoiceState] = useState<"idle" | "recording" | "preview">(
    "idle"
  );
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() =>
    Array.from({ length: RECORDING_BAR_COUNT }, () => 18)
  );
  const [voicePreview, setVoicePreview] = useState<VoicePreviewState | null>(
    null
  );
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);

  // Note modals
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [noteThemeDraft, setNoteThemeDraft] =
    useState<CampusNoteTheme>("classic");
  const [savingNote, setSavingNote] = useState(false);
  const [noteError, setNoteError] = useState<string | null>(null);
  const [selectedNote, setSelectedNote] = useState<CampusNoteItem | null>(null);
  const [noteReplyDraft, setNoteReplyDraft] = useState("");
  const [sendingNoteReply, setSendingNoteReply] = useState(false);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const emojiBtnRef = useRef<HTMLButtonElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const messageEndRef = useRef<HTMLDivElement | null>(null);
  const myNoteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const noteModalRef = useRef<HTMLFormElement | null>(null);
  const noteInputRef = useRef<HTMLInputElement | null>(null);
  const viewNoteModalRef = useRef<HTMLDivElement | null>(null);
  const viewNoteCloseRef = useRef<HTMLButtonElement | null>(null);
  const viewNoteTriggerRef = useRef<HTMLButtonElement | null>(null);
  const appliedToHandleRef = useRef<string | null>(null);
  const inFlightPollRef = useRef(false);
  const tabRefs = useRef<Record<InboxFilter, HTMLButtonElement | null>>({
    all: null,
    unread: null,
  });

  // Voice recording refs
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const recordTimerRef = useRef<number | null>(null);
  const recordStartMsRef = useRef<number>(0);
  const pendingVoiceActionRef = useRef<"preview" | "send" | "cancel">("preview");
  const voiceParticipantRef = useRef<ActiveParticipant | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const stagedPreviewUrlRef = useRef<string | null>(null);
  const voicePreviewUrlRef = useRef<string | null>(null);

  const markRead = useCallback(async (participantEmail: string) => {
    setThreads((prev) =>
      prev.map((thread) =>
        (thread.participantEmail ?? "").toLowerCase() ===
        participantEmail.toLowerCase()
          ? { ...thread, unreadCount: 0 }
          : thread
      )
    );
    try {
      await fetch("/api/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ participantEmail }),
      });
    } catch {
      // Quietly ignore read-receipt sync failure.
    }
  }, []);

  const fetchInbox = useCallback(
    async (options?: { initial?: boolean; targetHandle?: string | null }) => {
      if (!options?.initial && inFlightPollRef.current) return;
      inFlightPollRef.current = true;
      try {
        const qs = options?.targetHandle
          ? `?to=${encodeURIComponent(options.targetHandle)}`
          : "";
        const res = await fetch(`/api/messages${qs}`, { cache: "no-store" });
        const data = (await res.json()) as Partial<MessagingInboxPayload> & {
          ok?: boolean;
          targetConnection?: MessagingConnection | null;
          error?: string;
        };

        if (!res.ok || !data.ok) {
          if (options?.initial) {
            setLoadError(data.error ?? "Unable to load messages.");
          }
          return;
        }

        const nextThreads = Array.isArray(data.threads) ? data.threads : [];
        const nextConnections = Array.isArray(data.connections)
          ? data.connections
          : [];
        const nextNotes = Array.isArray(data.notes) ? data.notes : [];

        setThreads(nextThreads);
        setConnections(nextConnections);
        setNotes(nextNotes);
        setMyNote(typeof data.myNote === "string" ? data.myNote : "");
        setMyNoteTheme(
          data.myNoteTheme && NOTE_THEME_MAP[data.myNoteTheme]
            ? data.myNoteTheme
            : "classic"
        );
        setLoadError(null);

        if (
          options?.targetHandle &&
          appliedToHandleRef.current !== options.targetHandle
        ) {
          appliedToHandleRef.current = options.targetHandle;
          if (data.targetConnection) {
            setSelectedParticipant(connectionToParticipant(data.targetConnection));
            setMobileView("chat");
          }
        }
      } catch {
        if (options?.initial) {
          setLoadError("Could not connect to load messages.");
        }
      } finally {
        inFlightPollRef.current = false;
        if (options?.initial) {
          setLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void fetchInbox({ initial: true, targetHandle: toHandle });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fetchInbox, toHandle]);

  useEffect(() => {
    const intervalMs = selectedParticipant
      ? ACTIVE_CHAT_POLL_MS
      : IDLE_INBOX_POLL_MS;
    const onFocusOrVisible = () => {
      if (document.hidden) return;
      void fetchInbox();
    };
    const timer = window.setInterval(onFocusOrVisible, intervalMs);
    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [fetchInbox, selectedParticipant]);

  const activeThread = useMemo(() => {
    if (!selectedParticipant) return null;
    const email = selectedParticipant.email.toLowerCase();
    return (
      threads.find(
        (t) =>
          (t.participantEmail ?? "").toLowerCase() === email ||
          t.participantHandle.replace(/^@+/, "").toLowerCase() ===
            selectedParticipant.handle.replace(/^@+/, "").toLowerCase()
      ) ?? null
    );
  }, [selectedParticipant, threads]);

  const activeMessages = useMemo(
    () => activeThread?.messages ?? [],
    [activeThread]
  );

  useEffect(() => {
    if (!selectedParticipant) return;
    messageEndRef.current?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "end",
    });
  }, [activeMessages.length, prefersReducedMotion, selectedParticipant]);

  // Focus trap for Your Note modal
  useEffect(() => {
    if (!noteModalOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      noteInputRef.current?.focus();
    }, 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setNoteModalOpen(false);
        window.requestAnimationFrame(() => myNoteTriggerRef.current?.focus());
        return;
      }
      if (event.key === "Tab" && noteModalRef.current) {
        const focusable = Array.from(
          noteModalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey && (active === first || !noteModalRef.current.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !noteModalRef.current.contains(active))) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [noteModalOpen]);

  // Focus trap for Viewing a classmate's Note
  useEffect(() => {
    if (!selectedNote) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const focusTimer = window.setTimeout(() => {
      viewNoteCloseRef.current?.focus();
    }, 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setSelectedNote(null);
        setNoteReplyDraft("");
        window.requestAnimationFrame(() => viewNoteTriggerRef.current?.focus());
        return;
      }
      if (event.key === "Tab" && viewNoteModalRef.current) {
        const focusable = Array.from(
          viewNoteModalRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;
        if (event.shiftKey && (active === first || !viewNoteModalRef.current.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !viewNoteModalRef.current.contains(active))) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [selectedNote]);

  const normalizedQuery = searchQuery.trim().replace(/^@+/, "").toLowerCase();

  const matchingConnections = useMemo(() => {
    if (!normalizedQuery) return [];
    return connections.filter((conn) => {
      const full = `${conn.firstName} ${conn.lastName}`.toLowerCase();
      const handleSlug = conn.handle.replace(/^@+/, "").toLowerCase();
      return (
        full.includes(normalizedQuery) ||
        handleSlug.includes(normalizedQuery) ||
        conn.college.toLowerCase().includes(normalizedQuery) ||
        conn.course.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [connections, normalizedQuery]);

  const filteredThreads = useMemo(() => {
    return threads.filter((thread) => {
      if (inboxFilter === "unread" && thread.unreadCount <= 0) return false;
      if (!normalizedQuery) return true;
      const handleSlug = thread.participantHandle.replace(/^@+/, "").toLowerCase();
      return (
        thread.participantName.toLowerCase().includes(normalizedQuery) ||
        handleSlug.includes(normalizedQuery) ||
        thread.participantCollege.toLowerCase().includes(normalizedQuery) ||
        thread.lastMessagePreview.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [inboxFilter, normalizedQuery, threads]);

  const totalUnread = useMemo(
    () => threads.reduce((acc, t) => acc + (t.unreadCount > 0 ? 1 : 0), 0),
    [threads]
  );

  const cleanupRecordingResources = useCallback(() => {
    if (rafIdRef.current !== null) {
      window.cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (recordTimerRef.current !== null) {
      window.clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => undefined);
      audioContextRef.current = null;
    }
    analyserRef.current = null;
  }, []);

  useEffect(() => {
    stagedPreviewUrlRef.current = stagedAttachment?.previewUrl ?? null;
  }, [stagedAttachment]);

  useEffect(() => {
    voicePreviewUrlRef.current = voicePreview?.url ?? null;
  }, [voicePreview]);

  useEffect(() => {
    return () => {
      pendingVoiceActionRef.current = "cancel";
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== "inactive"
      ) {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup stop errors
        }
      }
      cleanupRecordingResources();
      if (stagedPreviewUrlRef.current) {
        URL.revokeObjectURL(stagedPreviewUrlRef.current);
      }
      if (voicePreviewUrlRef.current) {
        URL.revokeObjectURL(voicePreviewUrlRef.current);
      }
    };
  }, [cleanupRecordingResources]);

  // Auto-fade out error alerts after 4.5s
  useEffect(() => {
    if (!sendError) return;
    const timer = window.setTimeout(() => {
      setSendError(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [sendError]);

  useEffect(() => {
    if (!noteError) return;
    const timer = window.setTimeout(() => {
      setNoteError(null);
    }, 4500);
    return () => window.clearTimeout(timer);
  }, [noteError]);

  // Lightbox Escape handler
  useEffect(() => {
    if (!lightboxImage) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setLightboxImage(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = prevOverflow;
    };
  }, [lightboxImage]);

  const clearStagedAttachment = useCallback(() => {
    setStagedAttachment((prev) => {
      if (prev?.previewUrl) {
        URL.revokeObjectURL(prev.previewUrl);
      }
      return null;
    });
    setUploadProgress(null);
  }, []);

  const clearVoicePreview = useCallback(() => {
    previewAudioRef.current?.pause();
    setIsPreviewPlaying(false);
    setVoicePreview((prev) => {
      if (prev?.url) {
        URL.revokeObjectURL(prev.url);
      }
      return null;
    });
    setVoiceState("idle");
    setRecordingSeconds(0);
    setWaveformLevels(Array.from({ length: RECORDING_BAR_COUNT }, () => 18));
  }, []);

  const cancelVoiceRecording = useCallback(() => {
    pendingVoiceActionRef.current = "cancel";
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // ignore stop error
      }
    }
    cleanupRecordingResources();
    audioChunksRef.current = [];
    clearVoicePreview();
  }, [cleanupRecordingResources, clearVoicePreview]);

  // Close quick reaction toolbar on Escape or outside pointerdown
  useEffect(() => {
    if (!openReactionMenuId) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpenReactionMenuId(null);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-reaction-control='true']")) return;
      setOpenReactionMenuId(null);
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [openReactionMenuId]);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  function openConversation(participant: ActiveParticipant, unreadCount = 0) {
    playAsmrSfx("tap");
    cancelVoiceRecording();
    clearStagedAttachment();
    setEmojiOpen(false);
    setReplyingTo(null);
    setOpenReactionMenuId(null);
    setSelectedParticipant(participant);
    setMobileView("chat");
    setSendError(null);
    if (unreadCount > 0) {
      void markRead(participant.email);
    }
    window.setTimeout(() => {
      composerInputRef.current?.focus();
    }, 60);
  }

  function handleStartReply(msg: ChatMessage) {
    if (!selectedParticipant || msg.id.startsWith("temp-")) return;
    playAsmrSfx("tap");
    const isMe = msg.senderId === "me";
    const snippet =
      msg.text.trim().slice(0, 120) ||
      (msg.attachment?.type === "image"
        ? "Photo"
        : msg.attachment?.type === "video"
          ? "Video"
          : msg.attachment?.type === "audio"
            ? "Voice message"
            : msg.attachment?.type === "document"
              ? `File: ${msg.attachment.name}`
              : msg.attachment?.type === "shared-post"
                ? "Shared post"
                : "Message");
    setReplyingTo({
      messageId: msg.id,
      senderName: isMe ? "You" : selectedParticipant.name,
      isMe,
      text: snippet,
      attachmentType: msg.attachment?.type,
    });
    setOpenReactionMenuId(null);
    composerInputRef.current?.focus();
    setLiveAnnouncement(
      `Replying to ${isMe ? "your own" : `${selectedParticipant.name}'s`} message.`
    );
  }

  function handleJumpToMessage(messageId: string) {
    const el = messageRowRefs.current[messageId];
    if (!el) return;
    el.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "center",
    });
    setHighlightedMessageId(messageId);
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedMessageId(null);
    }, 1400);
  }

  const handleToggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      if (!selectedParticipant || messageId.startsWith("temp-")) return;
      playAsmrSfx("tap");
      setOpenReactionMenuId(null);
      setSendError(null);

      const targetEmail = selectedParticipant.email.toLowerCase();
      const myEmail = currentUser.email.toLowerCase();
      let previousReactions: ChatMessageReaction[] | undefined;

      setThreads((prev) =>
        prev.map((t) => {
          if ((t.participantEmail ?? "").toLowerCase() !== targetEmail) return t;
          return {
            ...t,
            messages: t.messages.map((m) => {
              if (m.id !== messageId) return m;
              previousReactions = m.reactions;
              const existing = m.reactions ?? [];
              const myExisting = existing.find((rx) => rx.isMe);
              const withoutMe = existing.filter((rx) => !rx.isMe);
              const nextReactions =
                myExisting && myExisting.emoji === emoji
                  ? withoutMe
                  : [
                      ...withoutMe,
                      {
                        emoji,
                        userEmail: myEmail,
                        userName: "You",
                        isMe: true,
                      },
                    ];
              return {
                ...m,
                reactions:
                  nextReactions.length > 0 ? nextReactions : undefined,
              };
            }),
          };
        })
      );

      try {
        const res = await fetch("/api/messages/react", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ messageId, emoji }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          reactions?: ChatMessageReaction[];
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.error ?? "Could not save reaction.");
        }
        const authoritative = data.reactions ?? [];
        setThreads((prev) =>
          prev.map((t) =>
            (t.participantEmail ?? "").toLowerCase() === targetEmail
              ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === messageId
                      ? {
                          ...m,
                          reactions:
                            authoritative.length > 0
                              ? authoritative
                              : undefined,
                        }
                      : m
                  ),
                }
              : t
          )
        );
      } catch (err) {
        setThreads((prev) =>
          prev.map((t) =>
            (t.participantEmail ?? "").toLowerCase() === targetEmail
              ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === messageId
                      ? { ...m, reactions: previousReactions }
                      : m
                  ),
                }
              : t
          )
        );
        const msg =
          err instanceof Error ? err.message : "Could not save reaction.";
        setSendError(msg);
        setLiveAnnouncement(msg);
      }
    },
    [currentUser.email, selectedParticipant]
  );

  function handleTabKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    const order: InboxFilter[] = ["all", "unread"];
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") nextIndex = (currentIndex + 1) % order.length;
    else if (event.key === "ArrowLeft")
      nextIndex = (currentIndex - 1 + order.length) % order.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = order.length - 1;
    else return;

    event.preventDefault();
    const next = order[nextIndex];
    playAsmrSfx("tap");
    setInboxFilter(next);
    tabRefs.current[next]?.focus();
    setLiveAnnouncement(
      next === "all" ? "Showing all conversations." : "Showing unread conversations."
    );
  }

  const persistMessage = useCallback(
    async (
      participant: ActiveParticipant,
      rawBody: string,
      attachment?: SendMessageAttachmentInput | null,
      optimisticPreviewUrl?: string | null,
      replyTarget?: ChatMessageReplyPreview | null
    ): Promise<boolean> => {
      const body = rawBody.trim();
      if (!body && !attachment) return false;

      const previewText = body || previewLabelForAttachment(attachment);
      const optimisticId = `temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const optimisticAttachment: ChatAttachment | undefined = attachment
        ? {
            id: `att-${optimisticId}`,
            type: attachment.type,
            name: attachment.name,
            sizeLabel: attachment.sizeLabel,
            previewUrl: optimisticPreviewUrl || attachment.url,
            durationSec: attachment.durationSec,
          }
        : undefined;
      const optimisticMessage: ChatMessage = {
        id: optimisticId,
        senderId: "me",
        text: body,
        sentAt: "Just now",
        attachment: optimisticAttachment,
        replyTo: replyTarget ?? undefined,
      };

      const targetEmail = participant.email.toLowerCase();

      setThreads((prev) => {
        const existingIdx = prev.findIndex(
          (t) => (t.participantEmail ?? "").toLowerCase() === targetEmail
        );
        if (existingIdx >= 0) {
          const updated: ChatThread = {
            ...prev[existingIdx],
            messages: [...prev[existingIdx].messages, optimisticMessage],
            lastMessagePreview: previewText,
            lastActive: "Just now",
          };
          return [updated, ...prev.filter((_, idx) => idx !== existingIdx)];
        }
        const created: ChatThread = {
          id: `dm-${targetEmail}`,
          participantEmail: targetEmail,
          participantName: participant.name,
          participantHandle: participant.handle,
          participantCollege: participant.college,
          participantAvatar: participant.avatarUrl,
          online: false,
          lastMessagePreview: previewText,
          lastActive: "Just now",
          unreadCount: 0,
          messages: [optimisticMessage],
        };
        return [created, ...prev];
      });

      setSendError(null);
      try {
        const res = await fetch("/api/messages", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            recipientEmail: targetEmail,
            body,
            attachment: attachment ?? null,
            replyToMessageId: replyTarget?.messageId ?? null,
          }),
        });
        const data = (await res.json()) as {
          ok?: boolean;
          message?: ChatMessage;
          error?: string;
        };
        if (!res.ok || !data.ok || !data.message) {
          throw new Error(data.error ?? "Unable to send message.");
        }

        const persisted = data.message;
        setThreads((prev) =>
          prev.map((t) =>
            (t.participantEmail ?? "").toLowerCase() === targetEmail
              ? {
                  ...t,
                  messages: t.messages.map((m) =>
                    m.id === optimisticId ? persisted : m
                  ),
                }
              : t
          )
        );
        setLiveAnnouncement(`Message sent to ${participant.name}.`);
        return true;
      } catch (err) {
        setThreads((prev) =>
          prev
            .map((t) => {
              if ((t.participantEmail ?? "").toLowerCase() !== targetEmail) {
                return t;
              }
              const remaining = t.messages.filter((m) => m.id !== optimisticId);
              if (remaining.length === 0) return null;
              const latest = remaining[remaining.length - 1];
              return {
                ...t,
                messages: remaining,
                lastMessagePreview:
                  latest.text || previewLabelForAttachment(latest.attachment),
              };
            })
            .filter((item): item is ChatThread => item !== null)
        );
        const message =
          err instanceof Error ? err.message : "Could not send your message.";
        setSendError(message);
        setLiveAnnouncement(message);
        return false;
      }
    },
    []
  );

  const uploadChatAttachment = useCallback(
    async (
      file: File,
      type: UploadableChatAttachmentType,
      rawMimeType: string,
      durationSec?: number
    ): Promise<SendMessageAttachmentInput> => {
      const baseMime = rawMimeType.split(";")[0]?.trim().toLowerCase() ?? "";
      const preparedFile =
        type === "image" ? await compressImageForUpload(file) : file;
      const finalMime =
        (preparedFile.type.split(";")[0]?.trim().toLowerCase() || baseMime) ===
        "image/jpg"
          ? "image/jpeg"
          : preparedFile.type.split(";")[0]?.trim().toLowerCase() || baseMime;

      setUploadProgress(8);
      const signRes = await fetch("/api/messages/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contentType: finalMime,
          size: preparedFile.size,
        }),
      });
      const signData = (await signRes.json()) as {
        ok?: boolean;
        signedUrl?: string;
        publicUrl?: string;
        attachmentType?: UploadableChatAttachmentType;
        fallbackAllowed?: boolean;
        error?: string;
      };

      if (signRes.status === 503 && signData.fallbackAllowed) {
        if (preparedFile.size > FALLBACK_DATA_URL_MAX_BYTES) {
          throw new Error(
            "Local storage fallback supports files up to 2 MB. Configure Supabase Storage for larger uploads."
          );
        }
        const dataUrl = await fileToDataUrl(preparedFile);
        setUploadProgress(100);
        return {
          url: dataUrl,
          type,
          name: file.name || (type === "audio" ? "Voice message" : "Attachment"),
          sizeLabel: formatBytes(preparedFile.size),
          durationSec,
        };
      }

      if (!signRes.ok || !signData.ok || !signData.signedUrl || !signData.publicUrl) {
        throw new Error(signData.error ?? "Unable to prepare file upload.");
      }

      await uploadFileToSignedUrl(
        signData.signedUrl,
        preparedFile,
        (pct) => setUploadProgress(Math.max(10, pct))
      );

      return {
        url: signData.publicUrl,
        type: signData.attachmentType ?? type,
        name: file.name || (type === "audio" ? "Voice message" : "Attachment"),
        sizeLabel: formatBytes(preparedFile.size),
        durationSec,
      };
    },
    []
  );

  function stageSelectedFile(file: File) {
    const info = resolveChatFileInfo(file);
    if (!info.ok) {
      setSendError(info.error);
      setLiveAnnouncement(info.error);
      return;
    }
    setSendError(null);
    setEmojiOpen(false);
    cancelVoiceRecording();
    setStagedAttachment((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      const previewUrl =
        info.type === "image" || info.type === "video"
          ? URL.createObjectURL(file)
          : null;
      return {
        file,
        type: info.type,
        mimeType: info.mimeType,
        name: file.name || "Attachment",
        sizeLabel: formatBytes(file.size),
        previewUrl,
      };
    });
    setLiveAnnouncement(`Attached ${file.name}.`);
    composerInputRef.current?.focus();
  }

  function handleFileInputChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    playAsmrSfx("tap");
    stageSelectedFile(file);
  }

  function handleComposerPaste(event: ReactClipboardEvent<HTMLInputElement>) {
    const items = event.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === "file" && item.type.startsWith("image/")) {
        const pasted = item.getAsFile();
        if (pasted) {
          event.preventDefault();
          stageSelectedFile(pasted);
          return;
        }
      }
    }
  }

  function handleEmojiSelect(emoji: string) {
    playAsmrSfx("tap");
    const input = composerInputRef.current;
    if (!input) {
      setDraftText((prev) => `${prev}${emoji}`);
      return;
    }
    const start = input.selectionStart ?? draftText.length;
    const end = input.selectionEnd ?? draftText.length;
    const nextText = `${draftText.slice(0, start)}${emoji}${draftText.slice(end)}`;
    if (nextText.length > 1000) return;
    setDraftText(nextText);
    const nextCursor = start + emoji.length;
    window.requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(nextCursor, nextCursor);
    });
  }

  async function handleQuickHeart() {
    if (!selectedParticipant || sending) return;
    setEmojiOpen(false);
    setSending(true);
    playAsmrSfx("tap");
    await persistMessage(selectedParticipant, "❤️");
    setSending(false);
    composerInputRef.current?.focus();
  }

  const uploadAndSendVoiceBlob = useCallback(
    async (
      participant: ActiveParticipant,
      blob: Blob,
      rawMimeType: string,
      durationSec: number
    ) => {
      const baseMime =
        rawMimeType.split(";")[0]?.trim().toLowerCase() || "audio/webm";
      const ext = audioExtensionFromMime(baseMime);
      const voiceFile = new File([blob], `voice-${Date.now()}.${ext}`, {
        type: baseMime,
        lastModified: Date.now(),
      });
      setSending(true);
      setSendError(null);
      try {
        const uploaded = await uploadChatAttachment(
          voiceFile,
          "audio",
          baseMime,
          durationSec
        );
        const replyTarget = replyingTo;
        setReplyingTo(null);
        await persistMessage(participant, "", uploaded, null, replyTarget);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not send voice message.";
        setSendError(msg);
        setLiveAnnouncement(msg);
      } finally {
        setUploadProgress(null);
        setSending(false);
      }
    },
    [persistMessage, replyingTo, uploadChatAttachment]
  );

  async function startVoiceRecording() {
    if (!selectedParticipant || sending || voiceState === "recording") return;
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      const msg = "Voice recording is not supported in this browser.";
      setSendError(msg);
      setLiveAnnouncement(msg);
      return;
    }

    setSendError(null);
    setEmojiOpen(false);
    clearStagedAttachment();
    clearVoicePreview();

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      voiceParticipantRef.current = selectedParticipant;
      audioChunksRef.current = [];
      pendingVoiceActionRef.current = "preview";

      const chosenMime = pickRecordingMimeType();
      const recorder = chosenMime
        ? new MediaRecorder(stream, { mimeType: chosenMime })
        : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const action = pendingVoiceActionRef.current;
        const durationSec = Math.max(
          1,
          Math.min(
            MAX_VOICE_SECONDS,
            Math.round((Date.now() - recordStartMsRef.current) / 1000)
          )
        );
        const rawMime =
          recorder.mimeType || chosenMime || "audio/webm";
        const blob = new Blob(audioChunksRef.current, { type: rawMime });
        audioChunksRef.current = [];
        cleanupRecordingResources();

        if (action === "cancel" || blob.size === 0) {
          clearVoicePreview();
          return;
        }

        if (action === "send" && voiceParticipantRef.current) {
          const target = voiceParticipantRef.current;
          setVoiceState("idle");
          setRecordingSeconds(0);
          void uploadAndSendVoiceBlob(target, blob, rawMime, durationSec);
          return;
        }

        const previewUrl = URL.createObjectURL(blob);
        setVoicePreview({
          blob,
          url: previewUrl,
          mimeType: rawMime,
          durationSec,
        });
        setVoiceState("preview");
        setLiveAnnouncement("Voice message ready to send.");
      };

      // Live audio waveform via AudioContext + AnalyserNode
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (AudioCtx) {
        try {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          source.connect(analyser);
          audioContextRef.current = ctx;
          analyserRef.current = analyser;
          const bins = new Uint8Array(analyser.frequencyBinCount);
          let lastSampleTime = 0;

          const tickLevels = (now: number) => {
            if (!analyserRef.current) return;
            if (now - lastSampleTime >= 75) {
              lastSampleTime = now;
              analyserRef.current.getByteFrequencyData(bins);
              const nextBars: number[] = [];
              for (let i = 0; i < RECORDING_BAR_COUNT; i += 1) {
                const idx = Math.floor((i / RECORDING_BAR_COUNT) * bins.length);
                const level = bins[idx] ?? 0;
                nextBars.push(Math.max(16, Math.min(96, Math.round((level / 255) * 96))));
              }
              setWaveformLevels(nextBars);
            }
            rafIdRef.current = window.requestAnimationFrame(tickLevels);
          };
          rafIdRef.current = window.requestAnimationFrame(tickLevels);
        } catch {
          // AudioContext optional; recording still proceeds
        }
      }

      recordStartMsRef.current = Date.now();
      setRecordingSeconds(0);
      setVoiceState("recording");
      playAsmrSfx("tap");
      recorder.start(250);
      setLiveAnnouncement("Recording voice message.");

      recordTimerRef.current = window.setInterval(() => {
        const elapsed = Math.floor(
          (Date.now() - recordStartMsRef.current) / 1000
        );
        setRecordingSeconds(elapsed);
        if (elapsed >= MAX_VOICE_SECONDS) {
          pendingVoiceActionRef.current = "preview";
          if (
            mediaRecorderRef.current &&
            mediaRecorderRef.current.state !== "inactive"
          ) {
            mediaRecorderRef.current.stop();
          }
        }
      }, 250);
    } catch {
      cleanupRecordingResources();
      const msg =
        "Microphone access was denied. Allow microphone permission to send voice messages.";
      setSendError(msg);
      setLiveAnnouncement(msg);
    }
  }

  function finishVoiceRecording(action: "preview" | "send") {
    pendingVoiceActionRef.current = action;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        cancelVoiceRecording();
      }
    }
  }

  async function handleSendVoicePreview() {
    if (!selectedParticipant || !voicePreview || sending) return;
    const snapshot = voicePreview;
    clearVoicePreview();
    await uploadAndSendVoiceBlob(
      selectedParticipant,
      snapshot.blob,
      snapshot.mimeType,
      snapshot.durationSec
    );
  }

  async function toggleVoicePreviewPlay() {
    const el = previewAudioRef.current;
    if (!el) return;
    if (!el.paused) {
      el.pause();
      setIsPreviewPlaying(false);
      return;
    }
    try {
      await el.play();
      setIsPreviewPlaying(true);
    } catch {
      setIsPreviewPlaying(false);
    }
  }

  async function handleSendSubmit(event: FormEvent) {
    event.preventDefault();
    if (!selectedParticipant || sending) return;

    if (voiceState === "preview" && voicePreview) {
      await handleSendVoicePreview();
      return;
    }

    const trimmed = draftText.trim();
    const pendingAtt = stagedAttachment;
    if (!trimmed && !pendingAtt) return;

    setEmojiOpen(false);
    setSending(true);
    setSendError(null);
    playAsmrSfx("tap");

    try {
      let uploadedAtt: SendMessageAttachmentInput | null = null;
      if (pendingAtt) {
        uploadedAtt = await uploadChatAttachment(
          pendingAtt.file,
          pendingAtt.type,
          pendingAtt.mimeType
        );
      }

      const textToSend = draftText;
      const replyTarget = replyingTo;
      setDraftText("");
      setReplyingTo(null);
      const ok = await persistMessage(
        selectedParticipant,
        textToSend,
        uploadedAtt,
        pendingAtt?.previewUrl,
        replyTarget
      );
      if (ok) {
        clearStagedAttachment();
      } else {
        setDraftText(textToSend);
        setReplyingTo(replyTarget);
      }
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Could not upload attachment.";
      setSendError(msg);
      setLiveAnnouncement(msg);
    } finally {
      setUploadProgress(null);
      setSending(false);
      composerInputRef.current?.focus();
    }
  }

  async function handleSaveNote(event: FormEvent) {
    event.preventDefault();
    if (savingNote) return;
    setSavingNote(true);
    setNoteError(null);
    playAsmrSfx("select");
    try {
      const res = await fetch("/api/messages/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: noteDraft, theme: noteThemeDraft }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        body?: string;
        theme?: CampusNoteTheme;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Unable to save note.");
      }
      const savedBody = typeof data.body === "string" ? data.body : "";
      const savedTheme: CampusNoteTheme =
        savedBody && data.theme && NOTE_THEME_MAP[data.theme]
          ? data.theme
          : "classic";
      setMyNote(savedBody);
      setMyNoteTheme(savedTheme);
      setNoteModalOpen(false);
      setLiveAnnouncement(
        savedBody ? "Campus note shared for 24 hours." : "Campus note cleared."
      );
      window.requestAnimationFrame(() => myNoteTriggerRef.current?.focus());
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : "Unable to save your note."
      );
    } finally {
      setSavingNote(false);
    }
  }

  async function handleClearNote() {
    if (savingNote) return;
    setSavingNote(true);
    setNoteError(null);
    playAsmrSfx("tap");
    try {
      const res = await fetch("/api/messages/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ body: "" }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Unable to clear note.");
      }
      setMyNote("");
      setMyNoteTheme("classic");
      setNoteDraft("");
      setNoteThemeDraft("classic");
      setNoteModalOpen(false);
      setLiveAnnouncement("Campus note cleared.");
      window.requestAnimationFrame(() => myNoteTriggerRef.current?.focus());
    } catch (err) {
      setNoteError(
        err instanceof Error ? err.message : "Unable to clear your note."
      );
    } finally {
      setSavingNote(false);
    }
  }

  async function handleReplyToNote(event: FormEvent) {
    event.preventDefault();
    if (!selectedNote || !noteReplyDraft.trim() || sendingNoteReply) return;
    setSendingNoteReply(true);
    const participant: ActiveParticipant = {
      email: selectedNote.authorEmail,
      name: selectedNote.authorName,
      handle: selectedNote.handle,
      college: selectedNote.college,
      avatarUrl: selectedNote.avatarUrl,
    };
    const replyText = `Replying to your note "${selectedNote.body}": ${noteReplyDraft.trim()}`;
    const ok = await persistMessage(participant, replyText);
    setSendingNoteReply(false);
    if (ok) {
      setSelectedNote(null);
      setNoteReplyDraft("");
      setSelectedParticipant(participant);
      setMobileView("chat");
    }
  }

  const showEmptyInboxState =
    !loading && !loadError && threads.length === 0 && !normalizedQuery;

  return (
    <div className="w-full bg-white md:h-dvh md:overflow-hidden">
      <div className="sr-only" role="status" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <div className="relative flex min-h-[calc(100dvh-10.5rem)] w-full md:h-full">
        {/* Left Pane: Real Angelite Inbox */}
        <section
          aria-label="Conversation threads"
          className={cn(
            "flex w-full flex-col bg-white md:h-full md:w-[360px] md:shrink-0 md:border-r md:border-zinc-200 lg:w-[400px]",
            mobileView === "chat" ? "hidden md:flex" : "flex"
          )}
        >
          {/* Top Handle Header */}
          <div className="flex items-center justify-between px-4 pt-3 pb-2 md:pt-5">
            <h1 className="truncate text-lg font-bold tracking-tight text-zinc-950 sm:text-xl">
              {currentUser.handle.replace(/^@+/, "")}
            </h1>
            <button
              type="button"
              onClick={() => {
                playAsmrSfx("tap");
                searchInputRef.current?.focus();
              }}
              aria-label="Search following and followers to start a message"
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-transparent text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
            >
              <SquarePen aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>

          {/* Following & Followers Search Bar */}
          <div className="px-4 pb-2">
            <SearchInputWithDissolve
              inputRef={searchInputRef}
              aria-label="Search following and followers"
              value={searchQuery}
              onValueChange={setSearchQuery}
              onClear={() => setLiveAnnouncement("Search cleared.")}
              placeholder="Search following & followers..."
              clearLabel="Clear search"
              iconClassName="text-zinc-700"
              inputClassName="min-h-[44px] w-full rounded-full border border-zinc-400 bg-white pr-10 pl-10 text-base text-zinc-950 placeholder:text-zinc-600 focus:border-[#7B1113] focus:ring-2 focus:ring-[#7B1113]/15 sm:text-sm"
              overlayClassName="text-base sm:text-sm"
            />
          </div>

          <SkeletonReveal
            loading={loading}
            skeleton={<InboxSkeleton />}
            label="Loading messages and campus notes..."
            className="flex min-h-0 flex-1 flex-col"
          >
            {/* IG / FB Campus Notes Tray (Real Connected Angelites Only) */}
            <div
              role="region"
              aria-label="Campus Notes"
              className="no-scrollbar flex shrink-0 items-end gap-3.5 overflow-x-auto px-4 pt-4 pb-2.5"
            >
              {/* Your Note */}
              {(() => {
                const myTheme =
                  NOTE_THEME_MAP[myNote ? myNoteTheme : "classic"];
                return (
                  <button
                    ref={myNoteTriggerRef}
                    type="button"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setNoteDraft(myNote);
                      setNoteThemeDraft(myNote ? myNoteTheme : "classic");
                      setNoteError(null);
                      setNoteModalOpen(true);
                    }}
                    aria-label={
                      myNote
                        ? `Edit your campus note: ${myNote}`
                        : "Share a campus note"
                    }
                    className="group flex min-h-[44px] w-[84px] shrink-0 cursor-pointer flex-col items-center rounded-2xl text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <span className="relative z-10 -mb-2.5 transition-transform duration-200 group-hover:-translate-y-0.5">
                      <NoteCloudBubble
                        text={myNote || "Note..."}
                        theme={myTheme}
                        size="tray"
                        isPlaceholder={!myNote}
                      />
                    </span>
                    <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-zinc-50 shadow-xs ring-1 ring-zinc-200">
                      <Image
                        src={currentUser.avatarUrl}
                        alt=""
                        aria-hidden="true"
                        width={64}
                        height={64}
                        loading="eager"
                        unoptimized={shouldUnoptimizeImage(currentUser.avatarUrl)}
                        className="h-16 w-16 rounded-full object-cover"
                      />
                    </span>
                    <span className="mt-1.5 max-w-full truncate text-xs font-medium text-zinc-700">
                      Your note
                    </span>
                  </button>
                );
              })()}

              {/* Real Following / Followers Notes */}
              {notes.map((note) => {
                const noteStyle = NOTE_THEME_MAP[note.theme] ?? NOTE_THEME_MAP.classic;
                return (
                  <button
                    key={note.authorEmail}
                    type="button"
                    onClick={(event) => {
                      playAsmrSfx("tap");
                      viewNoteTriggerRef.current = event.currentTarget;
                      setNoteReplyDraft("");
                      setSelectedNote(note);
                    }}
                    aria-label={`View ${note.authorName}'s note: ${note.body}`}
                    className="group flex min-h-[44px] w-[84px] shrink-0 cursor-pointer flex-col items-center rounded-2xl text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <span className="relative z-10 -mb-2.5 transition-transform duration-200 group-hover:-translate-y-0.5">
                      <NoteCloudBubble
                        text={note.body}
                        theme={noteStyle}
                        size="tray"
                      />
                    </span>
                    <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border-2 border-white bg-zinc-50 shadow-xs ring-1 ring-zinc-200">
                      <Image
                        src={note.avatarUrl}
                        alt=""
                        aria-hidden="true"
                        width={64}
                        height={64}
                        unoptimized={shouldUnoptimizeImage(note.avatarUrl)}
                        className="h-16 w-16 rounded-full object-cover"
                      />
                    </span>
                    <span className="mt-1.5 max-w-full truncate text-xs font-medium text-zinc-900">
                      {note.firstName}
                    </span>
                  </button>
                );
              })}
            </div>

            {loadError && (
              <div
                role="alert"
                className="mx-4 my-2 rounded-2xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900"
              >
                <p>{loadError}</p>
                <button
                  type="button"
                  onClick={() => void fetchInbox({ initial: true })}
                  className="mt-1.5 font-semibold underline hover:text-rose-950"
                >
                  Try again
                </button>
              </div>
            )}

            {/* Filter Tabs */}
            <div className="flex shrink-0 items-center justify-between border-b border-zinc-200 px-4 pt-1 pb-2">
              <h2 className="text-sm font-bold text-zinc-950">Messages</h2>
              <div
                role="tablist"
                aria-label="Filter conversations"
                className="flex items-center gap-1"
              >
                {(
                  [
                    { id: "all", label: "All" },
                    {
                      id: "unread",
                      label: totalUnread > 0 ? `Unread (${totalUnread})` : "Unread",
                    },
                  ] as const
                ).map((tab, index) => {
                  const selected = inboxFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      ref={(el) => {
                        tabRefs.current[tab.id] = el;
                      }}
                      id={`messages-tab-${tab.id}`}
                      type="button"
                      role="tab"
                      tabIndex={selected ? 0 : -1}
                      aria-selected={selected}
                      aria-controls="messages-inbox-panel"
                      onKeyDown={(e) => handleTabKeyDown(e, index)}
                      onClick={() => {
                        playAsmrSfx("tap");
                        setInboxFilter(tab.id);
                      }}
                      className={cn(
                        "inline-flex min-h-[44px] cursor-pointer items-center rounded-full px-3 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                        selected
                          ? "bg-[#7B1113]/10 text-[#7B1113]"
                          : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                      )}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Scrollable Inbox Panel */}
            <div
              id="messages-inbox-panel"
              role="tabpanel"
              aria-labelledby={`messages-tab-${inboxFilter}`}
              className="subtle-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain pb-4"
            >
              {/* Search Results: Following & Followers ONLY */}
              {normalizedQuery ? (
                matchingConnections.length === 0 && filteredThreads.length === 0 ? (
                  <div className="flex h-52 flex-col items-center justify-center px-6 text-center">
                    <p className="text-sm font-semibold text-zinc-950">
                      No matching Angelites
                    </p>
                    <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-700">
                      You can search people you follow or who follow you. Follow
                      an Angelite on their profile to start messaging.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-100">
                    {matchingConnections.length > 0 && (
                      <div className="py-1">
                        <p className="px-4 py-1.5 text-[11px] font-bold tracking-wide text-zinc-700 uppercase">
                          Following &amp; Followers
                        </p>
                        {matchingConnections.map((conn) => {
                          const rel = relationLabel(conn);
                          const isSelected =
                            selectedParticipant?.email.toLowerCase() ===
                            conn.email.toLowerCase();
                          return (
                            <button
                              key={conn.email}
                              type="button"
                              onClick={() =>
                                openConversation(connectionToParticipant(conn))
                              }
                              className={cn(
                                "flex min-h-[68px] w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                                isSelected && "bg-zinc-100/80"
                              )}
                            >
                              <Image
                                src={conn.avatarUrl}
                                alt=""
                                aria-hidden="true"
                                width={48}
                                height={48}
                                unoptimized={shouldUnoptimizeImage(conn.avatarUrl)}
                                className="h-12 w-12 shrink-0 rounded-full border border-zinc-300 object-cover"
                              />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1">
                                  <span className="truncate text-sm font-semibold text-zinc-950">
                                    {conn.firstName} {conn.lastName}
                                  </span>
                                  <ShieldCheck
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                                    strokeWidth={1.75}
                                  />
                                </div>
                                <p className="truncate text-xs font-medium text-zinc-700">
                                  {conn.handle} · {conn.college}
                                </p>
                              </div>
                              {rel && (
                                <span className="shrink-0 rounded-full bg-zinc-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-900">
                                  {rel}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )
              ) : showEmptyInboxState ? (
                <div className="flex min-h-[320px] flex-col items-center justify-center px-6 py-12 text-center">
                  <EmptyChatsSvg className="h-24 w-24 text-zinc-900" />
                  <p className="mt-4 text-base font-bold tracking-tight text-zinc-950">
                    you don&apos;t have any chats yet
                  </p>
                  <p className="mt-1.5 max-w-xs text-xs leading-relaxed text-zinc-700">
                    {connections.length > 0
                      ? "Search your following and followers above to start a conversation."
                      : "Follow real Angelites from the feed or search bar to start messaging."}
                  </p>
                </div>
              ) : filteredThreads.length === 0 ? (
                <div className="flex h-48 flex-col items-center justify-center px-6 text-center">
                  <p className="text-sm font-semibold text-zinc-950">
                    No unread messages
                  </p>
                  <p className="mt-1 text-xs text-zinc-700">
                    You are all caught up with your inbox.
                  </p>
                </div>
              ) : (
                filteredThreads.map((thread) => {
                  const participant = threadToParticipant(thread);
                  const isSelected =
                    selectedParticipant?.email.toLowerCase() ===
                    participant.email.toLowerCase();
                  const isUnread = thread.unreadCount > 0;
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => openConversation(participant, thread.unreadCount)}
                      className={cn(
                        "flex min-h-[72px] w-full cursor-pointer items-center gap-3 border-l-4 px-3.5 py-2.5 text-left transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                        isUnread ? "border-l-[#7B1113] bg-[#7B1113]/[0.04]" : "border-l-transparent",
                        isSelected && "md:bg-zinc-100/90"
                      )}
                    >
                      <Image
                        src={thread.participantAvatar}
                        alt=""
                        aria-hidden="true"
                        width={52}
                        height={52}
                        unoptimized={shouldUnoptimizeImage(thread.participantAvatar)}
                        className="h-13 w-13 shrink-0 rounded-full border border-zinc-300 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <p
                          className={cn(
                            "truncate text-sm text-zinc-950",
                            isUnread ? "font-bold" : "font-semibold"
                          )}
                        >
                          {isUnread && (
                            <span className="sr-only">Unread chat: </span>
                          )}
                          {thread.participantName}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                          <p
                            className={cn(
                              "truncate",
                              isUnread
                                ? "font-semibold text-zinc-950"
                                : "text-zinc-700"
                            )}
                          >
                            {thread.lastMessagePreview}
                          </p>
                          <span className="shrink-0 text-zinc-600">
                            · {thread.lastActive}
                          </span>
                        </div>
                      </div>
                      {isUnread && (
                        <span className="inline-flex min-h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#7B1113] px-1.5 text-[11px] font-bold text-white tabular-nums">
                          {thread.unreadCount}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </SkeletonReveal>
        </section>

        {/* Right Pane: Active Real Conversation */}
        <section
          aria-label="Active chat"
          className={cn(
            "min-w-0 flex-1 flex-col bg-white md:static md:z-auto md:flex md:h-full",
            mobileView === "list"
              ? "hidden"
              : "fixed inset-0 z-40 flex h-dvh"
          )}
        >
          {selectedParticipant ? (
            <div className="flex h-full flex-col">
              {/* Chat Header */}
              <header className="flex shrink-0 items-center justify-between gap-2 border-b border-zinc-200 bg-white px-2.5 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 sm:px-5 sm:py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setMobileView("list");
                    }}
                    aria-label="Back to messages"
                    className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] md:hidden"
                  >
                    <ArrowLeft aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                  </button>

                  <Link
                    href={profileHrefFromHandle(selectedParticipant.handle)}
                    onClick={() => playAsmrSfx("tap")}
                    className="flex min-w-0 items-center gap-2.5 rounded-full pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <Image
                      src={selectedParticipant.avatarUrl}
                      alt={selectedParticipant.name}
                      width={40}
                      height={40}
                      unoptimized={shouldUnoptimizeImage(
                        selectedParticipant.avatarUrl
                      )}
                      className="h-10 w-10 shrink-0 rounded-full border border-zinc-300 object-cover"
                    />
                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-bold text-zinc-950 hover:underline">
                        {selectedParticipant.name}
                      </h2>
                      <p className="truncate text-xs font-medium text-zinc-700">
                        {selectedParticipant.handle} · {selectedParticipant.college}
                      </p>
                    </div>
                  </Link>
                </div>
              </header>

              {/* Message History */}
              <div className="subtle-scrollbar min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain bg-white px-3 py-4 sm:px-5">
                <div className="flex flex-col items-center py-5 text-center">
                  <Image
                    src={selectedParticipant.avatarUrl}
                    alt={selectedParticipant.name}
                    width={72}
                    height={72}
                    unoptimized={shouldUnoptimizeImage(
                      selectedParticipant.avatarUrl
                    )}
                    className="h-18 w-18 rounded-full border border-zinc-300 object-cover"
                  />
                  <p className="mt-2.5 text-base font-bold text-zinc-950">
                    {selectedParticipant.name}
                  </p>
                  <p className="text-xs font-medium text-zinc-700">
                    {selectedParticipant.handle} · {selectedParticipant.college}
                  </p>
                  <Link
                    href={profileHrefFromHandle(selectedParticipant.handle)}
                    onClick={() => playAsmrSfx("tap")}
                    className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-full border border-zinc-400 bg-white px-4 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <span>View Profile</span>
                    <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </Link>
                </div>

                {activeMessages.length === 0 ? (
                  <p className="py-4 text-center text-xs font-medium text-zinc-700">
                    Say hello to start your conversation with{" "}
                    {selectedParticipant.name}.
                  </p>
                ) : (
                  activeMessages.map((msg) => {
                    const isMe = msg.senderId === "me";
                    const att = msg.attachment;
                    const sharedPost = att?.sharedPost;
                    const isJumboEmoji =
                      !att && Boolean(msg.text) && isJumboEmojiMessage(msg.text);
                    const isTemp = msg.id.startsWith("temp-");
                    const isMenuOpen = openReactionMenuId === msg.id;
                    const isHighlighted = highlightedMessageId === msg.id;
                    const groupedReactions = (msg.reactions ?? []).reduce<
                      { emoji: string; count: number; hasMe: boolean; names: string[] }[]
                    >((acc, rx) => {
                      const existing = acc.find((item) => item.emoji === rx.emoji);
                      if (existing) {
                        existing.count += 1;
                        if (rx.isMe) existing.hasMe = true;
                        existing.names.push(rx.userName);
                      } else {
                        acc.push({
                          emoji: rx.emoji,
                          count: 1,
                          hasMe: rx.isMe,
                          names: [rx.userName],
                        });
                      }
                      return acc;
                    }, []);
                    const myReactionEmoji =
                      msg.reactions?.find((rx) => rx.isMe)?.emoji ?? null;

                    return (
                      <motion.div
                        key={msg.id}
                        ref={(el) => {
                          messageRowRefs.current[msg.id] = el;
                        }}
                        initial={
                          prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16 }}
                        className={cn(
                          "group/msg flex flex-col scroll-my-16 rounded-2xl transition-shadow duration-300",
                          isMe ? "items-end" : "items-start",
                          isHighlighted && "ring-2 ring-[#7B1113]/50 ring-offset-2"
                        )}
                      >
                        <div
                          className={cn(
                            "flex max-w-[92%] items-end gap-2 sm:max-w-[78%]",
                            isMe ? "flex-row-reverse" : "flex-row"
                          )}
                        >
                          {!isMe && (
                            <Image
                              src={selectedParticipant.avatarUrl}
                              alt=""
                              aria-hidden="true"
                              width={28}
                              height={28}
                              unoptimized={shouldUnoptimizeImage(
                                selectedParticipant.avatarUrl
                              )}
                              className="h-7 w-7 shrink-0 rounded-full border border-zinc-300 object-cover"
                            />
                          )}

                          <div
                            className={cn(
                              "flex min-w-0 flex-col gap-1",
                              isMe ? "items-end" : "items-start"
                            )}
                          >
                            {/* Quoted Reply Preview */}
                            {msg.replyTo && (
                              <button
                                type="button"
                                onClick={() =>
                                  handleJumpToMessage(msg.replyTo!.messageId)
                                }
                                aria-label={`Jump to replied message from ${msg.replyTo.senderName}: ${msg.replyTo.text}`}
                                className={cn(
                                  "flex max-w-[240px] cursor-pointer flex-col rounded-xl px-2.5 py-1.5 text-left transition hover:bg-zinc-200/80 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7B1113] sm:max-w-[300px]",
                                  isMe
                                    ? "items-end border-r-2 border-r-[#7B1113]/60 bg-zinc-100/90 text-right"
                                    : "items-start border-l-2 border-l-[#7B1113]/60 bg-zinc-100/90"
                                )}
                              >
                                <span className="text-[11px] font-semibold text-zinc-700">
                                  Replied to{" "}
                                  {msg.replyTo.isMe
                                    ? "You"
                                    : msg.replyTo.senderName.split(" ")[0]}
                                </span>
                                <span className="max-w-full truncate text-xs text-zinc-600">
                                  {msg.replyTo.text}
                                </span>
                              </button>
                            )}

                            {/* Bubble + Action Controls Row */}
                            <div
                              className={cn(
                                "relative flex items-center gap-1.5",
                                isMe ? "flex-row-reverse" : "flex-row"
                              )}
                            >
                              {/* Floating Quick Reaction Bar */}
                              {isMenuOpen && !isTemp && (
                                <div
                                  data-reaction-control="true"
                                  role="toolbar"
                                  aria-label="React to message"
                                  className={cn(
                                    "absolute bottom-full z-30 mb-1.5 flex items-center gap-0.5 rounded-full border border-zinc-200 bg-white px-1.5 py-1 shadow-[0_8px_24px_rgba(15,15,19,0.16)]",
                                    isMe ? "right-0" : "left-0"
                                  )}
                                >
                                  {QUICK_REACTIONS.map((emoji) => {
                                    const active = myReactionEmoji === emoji;
                                    return (
                                      <button
                                        key={emoji}
                                        type="button"
                                        onClick={() =>
                                          void handleToggleReaction(msg.id, emoji)
                                        }
                                        aria-label={
                                          active
                                            ? `Remove ${emoji} reaction`
                                            : `React with ${emoji}`
                                        }
                                        aria-pressed={active}
                                        className={cn(
                                          "flex h-9 w-9 cursor-pointer items-center justify-center rounded-full text-xl leading-none transition hover:scale-125 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#7B1113]",
                                          active &&
                                            "bg-[#7B1113]/10 ring-1 ring-[#7B1113]/40"
                                        )}
                                      >
                                        <span aria-hidden="true">{emoji}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {/* Message Content Stack */}
                              <div
                                onDoubleClick={() => {
                                  if (!isTemp) {
                                    void handleToggleReaction(msg.id, "❤️");
                                  }
                                }}
                                className={cn(
                                  "flex flex-col gap-1.5",
                                  isMe ? "items-end" : "items-start"
                                )}
                              >
                                {att?.type === "image" && att.previewUrl && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLightboxImage({
                                        url: att.previewUrl!,
                                        name: att.name || "Photo",
                                      })
                                    }
                                    aria-label={`View photo ${att.name || ""}`.trim()}
                                    className="group block max-w-[260px] cursor-pointer overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                  >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                      src={att.previewUrl}
                                      alt={att.name || "Shared photo"}
                                      loading="lazy"
                                      className="max-h-[320px] w-full object-cover transition duration-200 group-hover:scale-[1.02]"
                                    />
                                  </button>
                                )}

                                {att?.type === "video" && att.previewUrl && (
                                  <div className="w-[260px] max-w-full overflow-hidden rounded-2xl border border-zinc-200 bg-black sm:w-[280px]">
                                    <video
                                      src={att.previewUrl}
                                      controls
                                      playsInline
                                      preload="metadata"
                                      aria-label={att.name || "Shared video"}
                                      className="max-h-[320px] w-full"
                                    />
                                  </div>
                                )}

                                {att?.type === "audio" && att.previewUrl && (
                                  <VoiceMessageBubble
                                    id={msg.id}
                                    src={att.previewUrl}
                                    durationSec={att.durationSec}
                                    isMe={isMe}
                                  />
                                )}

                                {att?.type === "document" && att.previewUrl && (
                                  <a
                                    href={att.previewUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className={cn(
                                      "flex w-[248px] max-w-full items-center gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:w-[268px]",
                                      isMe
                                        ? "border-[#7B1113] bg-[#7B1113] text-white hover:bg-[#5E0D0F]"
                                        : "border-zinc-300 bg-white text-zinc-950 hover:border-[#7B1113]"
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                                        isMe
                                          ? "bg-white/20 text-white"
                                          : "bg-zinc-100 text-[#7B1113]"
                                      )}
                                    >
                                      <FileText
                                        aria-hidden="true"
                                        className="h-4.5 w-4.5"
                                        strokeWidth={1.6}
                                      />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate text-xs font-semibold">
                                        {att.name}
                                      </p>
                                      {att.sizeLabel && (
                                        <p
                                          className={cn(
                                            "text-[11px] tabular-nums",
                                            isMe
                                              ? "text-white/85"
                                              : "text-zinc-600"
                                          )}
                                        >
                                          {att.sizeLabel}
                                        </p>
                                      )}
                                    </div>
                                    <Download
                                      aria-hidden="true"
                                      className={cn(
                                        "h-4 w-4 shrink-0",
                                        isMe ? "text-white/90" : "text-zinc-700"
                                      )}
                                      strokeWidth={1.75}
                                    />
                                  </a>
                                )}

                                {msg.text && (
                                  <div
                                    className={cn(
                                      isJumboEmoji
                                        ? "px-1 py-0.5 text-4xl leading-tight"
                                        : "rounded-[22px] px-4 py-2.5 text-sm leading-relaxed break-words",
                                      !isJumboEmoji &&
                                        (isMe
                                          ? "rounded-br-md bg-[#7B1113] text-white"
                                          : "rounded-bl-md bg-zinc-100 text-zinc-950")
                                    )}
                                  >
                                    {msg.text}
                                  </div>
                                )}

                                {sharedPost && (
                                  <Link
                                    href={`/post/${encodeURIComponent(sharedPost.postId)}`}
                                    className="block w-full max-w-xs rounded-2xl border border-zinc-300 bg-white p-3 text-left transition hover:border-[#7B1113] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                  >
                                    <p className="text-xs font-bold text-zinc-950">
                                      {sharedPost.isAnonymous
                                        ? "Anonymous Angelite"
                                        : sharedPost.authorName}
                                    </p>
                                    <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-zinc-700">
                                      {sharedPost.content}
                                    </p>
                                    <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#7B1113]">
                                      <span>View post</span>
                                      <ArrowUpRight
                                        aria-hidden="true"
                                        className="h-3 w-3"
                                        strokeWidth={1.75}
                                      />
                                    </span>
                                  </Link>
                                )}
                              </div>

                              {/* React & Reply Action Controls */}
                              {!isTemp && (
                                <div
                                  data-reaction-control="true"
                                  className={cn(
                                    "flex shrink-0 items-center gap-0.5 transition-opacity duration-150",
                                    isMenuOpen
                                      ? "opacity-100"
                                      : "opacity-75 md:opacity-0 md:group-hover/msg:opacity-100 md:group-focus-within/msg:opacity-100"
                                  )}
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playAsmrSfx("tap");
                                      setOpenReactionMenuId((prev) =>
                                        prev === msg.id ? null : msg.id
                                      );
                                    }}
                                    aria-label="React to message"
                                    aria-expanded={isMenuOpen}
                                    title="React"
                                    className={cn(
                                      "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-[#7B1113]",
                                      isMenuOpen &&
                                        "bg-[#7B1113]/10 text-[#7B1113]"
                                    )}
                                  >
                                    <SmilePlus
                                      aria-hidden="true"
                                      className="h-4 w-4"
                                      strokeWidth={1.6}
                                    />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleStartReply(msg)}
                                    aria-label="Reply to message"
                                    title="Reply"
                                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                                  >
                                    <Reply
                                      aria-hidden="true"
                                      className="h-4 w-4"
                                      strokeWidth={1.6}
                                    />
                                  </button>
                                </div>
                              )}
                            </div>

                            {/* Reaction Pills */}
                            {groupedReactions.length > 0 && (
                              <div
                                className={cn(
                                  "relative z-10 -mt-2 flex flex-wrap gap-1 px-1",
                                  isMe ? "justify-end" : "justify-start"
                                )}
                              >
                                {groupedReactions.map((rx) => (
                                  <button
                                    key={rx.emoji}
                                    type="button"
                                    disabled={isTemp}
                                    onClick={() =>
                                      void handleToggleReaction(msg.id, rx.emoji)
                                    }
                                    aria-label={`${rx.emoji} reaction by ${rx.names.join(", ")}. Activate to ${rx.hasMe ? "remove" : "add"}.`}
                                    title={rx.names.join(", ")}
                                    className={cn(
                                      "inline-flex min-h-[24px] cursor-pointer items-center gap-1 rounded-full bg-white px-2 py-0.5 text-xs shadow-[0_2px_8px_rgba(15,15,19,0.14)] ring-1 transition hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7B1113]",
                                      rx.hasMe
                                        ? "ring-[#7B1113] text-[#7B1113]"
                                        : "ring-zinc-200 text-zinc-800"
                                    )}
                                  >
                                    <span aria-hidden="true">{rx.emoji}</span>
                                    {rx.count > 1 && (
                                      <span className="text-[11px] font-semibold tabular-nums">
                                        {rx.count}
                                      </span>
                                    )}
                                  </button>
                                ))}
                              </div>
                            )}

                            <span className="px-1 text-[11px] font-medium text-zinc-600 tabular-nums">
                              {msg.sentAt}
                            </span>
                          </div>
                        </div>
                      </motion.div>
                    );
                  })
                )}
                <div ref={messageEndRef} />
              </div>

              <AnimatePresence initial={false}>
                {sendError && (
                  <motion.div
                    key={sendError}
                    role="alert"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 6 }
                    }
                    animate={{ opacity: 1, y: 0 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: -4 }
                    }
                    transition={{
                      duration: prefersReducedMotion ? 0.15 : 0.28,
                      ease: "easeOut",
                    }}
                    className="mx-3 mb-2 flex items-start justify-between gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900 sm:mx-5"
                  >
                    <p className="min-w-0 flex-1 leading-relaxed">
                      {sendError}
                    </p>
                    <button
                      type="button"
                      onClick={() => setSendError(null)}
                      aria-label="Dismiss error"
                      className="flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-full text-rose-800 transition hover:bg-rose-200/70 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                    >
                      <X
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.75}
                      />
                    </button>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Composer (FB / IG Style with Emoji, Media, Files & Voice) */}
              <form
                onSubmit={(e) => void handleSendSubmit(e)}
                className="relative shrink-0 border-t border-zinc-200 bg-white px-2.5 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] sm:px-5 sm:py-3"
              >
                {/* Hidden File Inputs */}
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                  onChange={handleFileInputChange}
                  className="hidden"
                  tabIndex={-1}
                />
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/plain"
                  onChange={handleFileInputChange}
                  className="hidden"
                  tabIndex={-1}
                />

                {/* Emoji Picker Popover */}
                <div className="absolute bottom-full left-2.5 z-30 mb-2 sm:left-5">
                  <MessageEmojiPicker
                    open={emojiOpen}
                    onSelect={handleEmojiSelect}
                    onClose={() => setEmojiOpen(false)}
                    anchorRef={emojiBtnRef}
                  />
                </div>

                {/* Reply Banner Strip */}
                {replyingTo && (
                  <div className="mb-2 flex items-center gap-2.5 rounded-2xl border border-zinc-200 border-l-4 border-l-[#7B1113] bg-zinc-50 px-3 py-2">
                    <Reply
                      aria-hidden="true"
                      className="h-4 w-4 shrink-0 text-[#7B1113]"
                      strokeWidth={1.75}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-zinc-950">
                        Replying to{" "}
                        {replyingTo.isMe ? "yourself" : replyingTo.senderName}
                      </p>
                      <p className="truncate text-xs text-zinc-700">
                        {replyingTo.text}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      aria-label="Cancel reply"
                      className="flex min-h-[38px] min-w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-200 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                    >
                      <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                )}

                {/* Staged Attachment Preview Strip */}
                {stagedAttachment && (
                  <div className="mb-2 flex items-center gap-2.5 rounded-2xl border border-zinc-300 bg-zinc-50 p-2">
                    {stagedAttachment.type === "image" &&
                    stagedAttachment.previewUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={stagedAttachment.previewUrl}
                        alt={stagedAttachment.name}
                        className="h-12 w-12 shrink-0 rounded-xl object-cover"
                      />
                    ) : stagedAttachment.type === "video" &&
                      stagedAttachment.previewUrl ? (
                      <video
                        src={stagedAttachment.previewUrl}
                        muted
                        playsInline
                        preload="metadata"
                        className="h-12 w-12 shrink-0 rounded-xl bg-black object-cover"
                      />
                    ) : (
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-[#7B1113] ring-1 ring-zinc-200">
                        <FileText
                          aria-hidden="true"
                          className="h-5 w-5"
                          strokeWidth={1.6}
                        />
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-zinc-950">
                        {stagedAttachment.name}
                      </p>
                      <p className="text-[11px] text-zinc-700 tabular-nums">
                        {uploadProgress !== null
                          ? `Uploading ${uploadProgress}%`
                          : stagedAttachment.sizeLabel}
                      </p>
                      {uploadProgress !== null && (
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200">
                          <div
                            style={{ width: `${uploadProgress}%` }}
                            className="h-full rounded-full bg-[#7B1113] transition-[width] duration-150"
                          />
                        </div>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={sending}
                      onClick={clearStagedAttachment}
                      aria-label="Remove attachment"
                      className="flex min-h-[38px] min-w-[38px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-200 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                    >
                      <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>
                )}

                {voiceState === "recording" ? (
                  <div
                    role="status"
                    aria-live="polite"
                    className="flex min-h-[50px] items-center gap-2 rounded-full border border-[#7B1113]/40 bg-[#7B1113]/[0.05] px-2 py-1"
                  >
                    <button
                      type="button"
                      onClick={cancelVoiceRecording}
                      aria-label="Cancel voice recording"
                      className="flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-rose-100 hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                    >
                      <Trash2 aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.6} />
                    </button>

                    <span
                      aria-hidden="true"
                      className="h-2.5 w-2.5 shrink-0 animate-pulse rounded-full bg-rose-600"
                    />
                    <div
                      aria-hidden="true"
                      className="flex h-7 min-w-0 flex-1 items-center justify-center gap-[3px] overflow-hidden px-1"
                    >
                      {waveformLevels.map((lvl, idx) => (
                        <span
                          key={idx}
                          style={{ height: `${lvl}%` }}
                          className="w-[3px] rounded-full bg-[#7B1113] transition-[height] duration-75"
                        />
                      ))}
                    </div>
                    <span className="shrink-0 px-1 text-xs font-semibold text-zinc-900 tabular-nums">
                      {formatDurationLabel(recordingSeconds)}
                    </span>

                    <button
                      type="button"
                      onClick={() => finishVoiceRecording("preview")}
                      aria-label="Stop and preview voice message"
                      className="flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-400 bg-white text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                    >
                      <Square aria-hidden="true" className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} />
                    </button>

                    <button
                      type="button"
                      onClick={() => finishVoiceRecording("send")}
                      aria-label="Send voice message"
                      className="inline-flex h-[40px] min-w-[42px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-3.5 text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Send aria-hidden="true" className="h-4 w-4" strokeWidth={1.6} />
                    </button>
                  </div>
                ) : voiceState === "preview" && voicePreview ? (
                  <div className="flex min-h-[50px] items-center gap-2 rounded-full border border-zinc-400 bg-zinc-50 px-2 py-1">
                    <audio
                      ref={previewAudioRef}
                      src={voicePreview.url}
                      onEnded={() => setIsPreviewPlaying(false)}
                      onPause={() => setIsPreviewPlaying(false)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={sending}
                      onClick={clearVoicePreview}
                      aria-label="Discard voice message"
                      className="flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-rose-100 hover:text-rose-800 focus-visible:outline-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                    >
                      <Trash2 aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.6} />
                    </button>
                    <button
                      type="button"
                      onClick={() => void toggleVoicePreviewPlay()}
                      aria-label={
                        isPreviewPlaying
                          ? "Pause voice preview"
                          : "Play voice preview"
                      }
                      className="flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-white text-[#7B1113] ring-1 ring-zinc-300 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                    >
                      {isPreviewPlaying ? (
                        <Pause aria-hidden="true" className="h-4 w-4 fill-current" strokeWidth={1.75} />
                      ) : (
                        <Play aria-hidden="true" className="ml-0.5 h-4 w-4 fill-current" strokeWidth={1.75} />
                      )}
                    </button>
                    <div className="min-w-0 flex-1 px-1">
                      <p className="truncate text-xs font-semibold text-zinc-950">
                        Voice message ready
                      </p>
                      <p className="text-[11px] text-zinc-700 tabular-nums">
                        {uploadProgress !== null
                          ? `Uploading ${uploadProgress}%`
                          : formatDurationLabel(voicePreview.durationSec)}
                      </p>
                    </div>
                    <button
                      type="submit"
                      disabled={sending}
                      aria-label="Send voice message"
                      className="inline-flex h-[40px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#7B1113] px-4 text-xs font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                    >
                      {sending ? (
                        <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                      ) : (
                        <Send aria-hidden="true" className="h-4 w-4" strokeWidth={1.6} />
                      )}
                      <span>Send</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-0.5 rounded-full border border-zinc-400 bg-white p-1 focus-within:border-[#7B1113] focus-within:ring-2 focus-within:ring-[#7B1113]/15 sm:gap-1">
                    {/* Emoji Picker Toggle */}
                    <button
                      ref={emojiBtnRef}
                      type="button"
                      onClick={() => {
                        playAsmrSfx("tap");
                        setEmojiOpen((prev) => !prev);
                      }}
                      aria-label="Choose an emoji"
                      aria-expanded={emojiOpen}
                      className={cn(
                        "flex h-[40px] w-[40px] shrink-0 cursor-pointer items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-[#7B1113]",
                        emojiOpen
                          ? "bg-[#7B1113]/10 text-[#7B1113]"
                          : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                      )}
                    >
                      <Smile aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
                    </button>

                    <input
                      ref={composerInputRef}
                      type="text"
                      maxLength={1000}
                      aria-label={`Message ${selectedParticipant.name}`}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && !emojiOpen && replyingTo) {
                          e.preventDefault();
                          setReplyingTo(null);
                        }
                      }}
                      onPaste={handleComposerPaste}
                      placeholder={`Message ${selectedParticipant.name.split(" ")[0]}...`}
                      className="min-h-[40px] min-w-0 flex-1 bg-transparent px-1 text-base text-zinc-950 placeholder:text-zinc-600 outline-none sm:text-sm"
                    />

                    {!draftText.trim() && !stagedAttachment ? (
                      <div className="flex shrink-0 items-center gap-0.5 pr-0.5">
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => void startVoiceRecording()}
                          aria-label="Record voice message"
                          title="Voice message"
                          className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-[#7B1113] focus-visible:outline-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                        >
                          <Mic aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
                        </button>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => mediaInputRef.current?.click()}
                          aria-label="Attach photo or video"
                          title="Photo or video"
                          className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-[#7B1113] focus-visible:outline-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                        >
                          <ImagePlus aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
                        </button>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => docInputRef.current?.click()}
                          aria-label="Attach document"
                          title="Document"
                          className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-[#7B1113] focus-visible:outline-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                        >
                          <Paperclip aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
                        </button>
                        <button
                          type="button"
                          disabled={sending}
                          onClick={() => void handleQuickHeart()}
                          aria-label="Send heart"
                          title="Send heart"
                          className="hidden h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full text-[#7B1113] transition hover:bg-[#7B1113]/10 focus-visible:outline-2 focus-visible:outline-[#7B1113] disabled:opacity-50 sm:inline-flex"
                        >
                          <Heart aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
                        </button>
                      </div>
                    ) : (
                      <div className="flex shrink-0 items-center gap-1">
                        {!stagedAttachment && (
                          <button
                            type="button"
                            disabled={sending}
                            onClick={() => mediaInputRef.current?.click()}
                            aria-label="Attach photo or video"
                            title="Photo or video"
                            className="flex h-[40px] w-[40px] cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-[#7B1113] focus-visible:outline-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                          >
                            <ImagePlus aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
                          </button>
                        )}
                        <button
                          type="submit"
                          disabled={sending}
                          aria-label="Send message"
                          className="inline-flex min-h-[40px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#7B1113] px-4 text-xs font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {sending ? (
                            <Loader2
                              aria-hidden="true"
                              className="h-4 w-4 animate-spin"
                              strokeWidth={1.75}
                            />
                          ) : (
                            <Send aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                          )}
                          <span>Send</span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </form>
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <EmptyChatsSvg className="h-28 w-28 text-zinc-900" />
              <p className="mt-4 text-lg font-bold tracking-tight text-zinc-950">
                {threads.length === 0
                  ? "you don't have any chats yet"
                  : "Select a conversation"}
              </p>
              <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-zinc-700">
                {threads.length === 0
                  ? "Search someone you follow or who follows you to start a real conversation on HAUmeyt."
                  : "Choose a chat from the left or search your following and followers to message someone new."}
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Your Campus Note Modal (WCAG Focus-Trapped) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {noteModalOpen && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => {
                  setNoteModalOpen(false);
                  window.requestAnimationFrame(() =>
                    myNoteTriggerRef.current?.focus()
                  );
                }}
                className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
              >
                <motion.form
                  ref={noteModalRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="campus-note-modal-title"
                  onSubmit={(e) => void handleSaveNote(e)}
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, scale: 0.96, y: 12 }
                  }
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 10 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-3xl border border-zinc-300 bg-white p-5 shadow-2xl"
                >
                  <div className="flex items-center justify-between">
                    <h2
                      id="campus-note-modal-title"
                      className="text-base font-bold text-zinc-950"
                    >
                      Campus Note
                    </h2>
                    <button
                      type="button"
                      onClick={() => {
                        setNoteModalOpen(false);
                        window.requestAnimationFrame(() =>
                          myNoteTriggerRef.current?.focus()
                        );
                      }}
                      aria-label="Close note dialog"
                      className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-400/80 text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  <p className="mt-1 text-xs text-zinc-700">
                    Share a short status visible to your following and followers
                    for 24 hours.
                  </p>

                  {/* Live IG Thought-Bubble Preview */}
                  {(() => {
                    const previewTheme = NOTE_THEME_MAP[noteThemeDraft];
                    return (
                      <div
                        aria-label="Live note preview"
                        className="mt-4 flex flex-col items-center justify-center rounded-2xl border border-zinc-200 bg-[#FAFAFB] px-4 py-5"
                      >
                        <div className="relative flex flex-col items-center">
                          <div className="relative z-10 -mb-3">
                            <NoteCloudBubble
                              text={noteDraft.trim() || "Share a thought..."}
                              theme={previewTheme}
                              size="preview"
                              isPlaceholder={!noteDraft.trim()}
                            />
                          </div>
                          <Image
                            src={currentUser.avatarUrl}
                            alt=""
                            aria-hidden="true"
                            width={80}
                            height={80}
                            unoptimized={shouldUnoptimizeImage(
                              currentUser.avatarUrl
                            )}
                            className="h-20 w-20 rounded-full border-2 border-white object-cover shadow-md ring-1 ring-zinc-300"
                          />
                        </div>
                        <span className="mt-2 text-xs font-semibold text-zinc-700">
                          {currentUser.handle}
                        </span>
                      </div>
                    );
                  })()}

                  {/* Note Input */}
                  <label htmlFor="campus-note-input" className="sr-only">
                    Campus note text
                  </label>
                  <input
                    id="campus-note-input"
                    ref={noteInputRef}
                    type="text"
                    maxLength={60}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="e.g. Studying at Library 3F..."
                    className="mt-4 min-h-[44px] w-full rounded-2xl border border-zinc-400 bg-white px-3.5 py-2 text-base text-zinc-950 placeholder:text-zinc-600 outline-none focus:border-[#7B1113] focus:ring-2 focus:ring-[#7B1113]/15 sm:text-sm"
                  />
                  <div className="mt-1.5 flex items-center justify-between text-xs text-zinc-700 tabular-nums">
                    <span>Visible for 24 hours</span>
                    <span>{noteDraft.length}/60</span>
                  </div>

                  {/* Accessible Bubble Color Picker */}
                  <div className="mt-3.5">
                    <span className="mb-1.5 block text-xs font-semibold text-zinc-800">
                      Bubble color
                    </span>
                    <div
                      role="radiogroup"
                      aria-label="Choose note bubble color"
                      className="flex flex-wrap items-center justify-between gap-0.5"
                    >
                      {NOTE_THEMES.map((theme) => {
                        const selected = noteThemeDraft === theme.id;
                        return (
                          <button
                            key={theme.id}
                            type="button"
                            role="radio"
                            aria-checked={selected}
                            aria-label={theme.label}
                            title={theme.label}
                            onClick={() => {
                              playAsmrSfx("tap");
                              setNoteThemeDraft(theme.id);
                            }}
                            className="flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#7B1113]"
                          >
                            <span
                              className={cn(
                                "flex h-8 w-8 items-center justify-center rounded-full border-2 shadow-2xs transition-transform",
                                theme.swatch,
                                selected && "scale-110 ring-2 ring-[#7B1113] ring-offset-2"
                              )}
                            >
                              {selected && (
                                <Check
                                  aria-hidden="true"
                                  className={cn("h-4 w-4", theme.check)}
                                  strokeWidth={2.25}
                                />
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <AnimatePresence initial={false}>
                    {noteError && (
                      <motion.p
                        key={noteError}
                        role="alert"
                        initial={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: -4 }
                        }
                        transition={{
                          duration: prefersReducedMotion ? 0.15 : 0.28,
                          ease: "easeOut",
                        }}
                        className="mt-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
                      >
                        {noteError}
                      </motion.p>
                    )}
                  </AnimatePresence>

                  <div className="mt-4 flex items-center justify-end gap-2">
                    {myNote && (
                      <button
                        type="button"
                        disabled={savingNote}
                        onClick={() => void handleClearNote()}
                        className="min-h-[44px] cursor-pointer rounded-full border border-zinc-500 px-4 py-2 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60"
                      >
                        Clear
                      </button>
                    )}
                    <button
                      type="submit"
                      disabled={savingNote}
                      className="min-h-[44px] cursor-pointer rounded-full bg-[#7B1113] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60"
                    >
                      {savingNote ? "Saving..." : "Share Note"}
                    </button>
                  </div>
                </motion.form>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* View Classmate Note & Quick Reply Modal */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {selectedNote && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => {
                  setSelectedNote(null);
                  setNoteReplyDraft("");
                  window.requestAnimationFrame(() =>
                    viewNoteTriggerRef.current?.focus()
                  );
                }}
                className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
              >
                <motion.div
                  ref={viewNoteModalRef}
                  role="dialog"
                  aria-modal="true"
                  aria-labelledby="view-note-modal-title"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, scale: 0.96, y: 12 }
                  }
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 10 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-3xl border border-zinc-300 bg-white p-5 shadow-2xl"
                >
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={profileHrefFromHandle(selectedNote.handle)}
                      onClick={() => setSelectedNote(null)}
                      className="flex min-w-0 items-center gap-2.5 rounded-full pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Image
                        src={selectedNote.avatarUrl}
                        alt={selectedNote.authorName}
                        width={44}
                        height={44}
                        unoptimized={shouldUnoptimizeImage(
                          selectedNote.avatarUrl
                        )}
                        className="h-11 w-11 shrink-0 rounded-full border border-zinc-300 object-cover"
                      />
                      <div className="min-w-0">
                        <h2
                          id="view-note-modal-title"
                          className="truncate text-sm font-bold text-zinc-950 hover:underline"
                        >
                          {selectedNote.authorName}
                        </h2>
                        <p className="truncate text-xs font-medium text-zinc-700">
                          {selectedNote.handle} · {selectedNote.college}
                        </p>
                      </div>
                    </Link>

                    <button
                      ref={viewNoteCloseRef}
                      type="button"
                      onClick={() => {
                        setSelectedNote(null);
                        setNoteReplyDraft("");
                        window.requestAnimationFrame(() =>
                          viewNoteTriggerRef.current?.focus()
                        );
                      }}
                      aria-label="Close note"
                      className="flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-400/80 text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                    </button>
                  </div>

                  <p
                    className={cn(
                      "mt-4 rounded-[22px] px-4 py-3.5 text-base font-medium leading-relaxed",
                      (NOTE_THEME_MAP[selectedNote.theme] ?? NOTE_THEME_MAP.classic)
                        .bubble
                    )}
                  >
                    {selectedNote.body}
                  </p>

                  <form
                    onSubmit={(e) => void handleReplyToNote(e)}
                    className="mt-4 flex items-center gap-2"
                  >
                    <input
                      type="text"
                      maxLength={240}
                      aria-label={`Reply to ${selectedNote.firstName}'s note`}
                      value={noteReplyDraft}
                      onChange={(e) => setNoteReplyDraft(e.target.value)}
                      placeholder={`Reply to ${selectedNote.firstName}...`}
                      className="min-h-[44px] min-w-0 flex-1 rounded-full border border-zinc-400 bg-white px-4 text-base text-zinc-950 placeholder:text-zinc-600 outline-none focus:border-[#7B1113] focus:ring-2 focus:ring-[#7B1113]/15 sm:text-sm"
                    />
                    <button
                      type="submit"
                      disabled={sendingNoteReply || !noteReplyDraft.trim()}
                      aria-label="Send reply"
                      className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-4 text-xs font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                    >
                      {sendingNoteReply ? "Sending..." : "Send"}
                    </button>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
      {/* Image Lightbox Modal */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {lightboxImage && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setLightboxImage(null)}
                role="dialog"
                aria-modal="true"
                aria-label={`Photo preview: ${lightboxImage.name}`}
                className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-black/90 p-4 backdrop-blur-xs"
              >
                <div className="mb-3 flex w-full max-w-4xl items-center justify-between gap-3">
                  <p className="truncate text-sm font-medium text-white">
                    {lightboxImage.name}
                  </p>
                  <div className="flex shrink-0 items-center gap-2">
                    <a
                      href={lightboxImage.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      download={lightboxImage.name}
                      onClick={(e) => e.stopPropagation()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-xs font-semibold text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <Download aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                      <span>Open</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => setLightboxImage(null)}
                      aria-label="Close photo preview"
                      className="flex min-h-[42px] min-w-[42px] cursor-pointer items-center justify-center rounded-full bg-white/15 text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={lightboxImage.url}
                  alt={lightboxImage.name}
                  onClick={(e) => e.stopPropagation()}
                  className="max-h-[82dvh] max-w-full rounded-2xl object-contain shadow-2xl"
                />
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
