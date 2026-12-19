"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
  type KeyboardEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Camera,
  Check,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Film,
  Image as ImageIcon,
  Mail,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Search,
  Share2,
  ShieldCheck,
  SquarePen,
  UserCheck,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { DEMO_USER_PROFILE, SEED_CHAT_THREADS } from "@/lib/db";
import {
  buildEmailShareHref,
  buildMessengerShareHref,
  cn,
  getStoredProfile,
  playAsmrSfx,
  subscribeStoredProfile,
} from "@/lib/utils";
import { SessionShareModal } from "@/components/SessionShareModal";
import type {
  ChatAttachment,
  ChatMessage,
  ChatThread,
  HauCollege,
  SessionDetailsCard,
} from "@/types";

type CallKind = "voice" | "video";
type CallPhase = "calling" | "connected";

interface ActiveCallState {
  kind: CallKind;
  participantName: string;
  participantHandle: string;
  participantCollege: HauCollege;
  participantAvatar: string;
}

interface SampleDocOption {
  id: string;
  ext: ".docx" | ".pdf" | ".xlsx";
  name: string;
  sizeLabel: string;
  mimeLabel: string;
  previewSummary: string;
}

const SAMPLE_DOCS: SampleDocOption[] = [
  {
    id: "sample-docx",
    ext: ".docx",
    name: "HAU_GroupProject_Outline.docx",
    sizeLabel: "612 KB",
    mimeLabel: "Word Document",
    previewSummary:
      "Section I: Problem Statement • Section II: HAU Campus Scope • Section III: Timeline & Deliverables.",
  },
  {
    id: "sample-pdf",
    ext: ".pdf",
    name: "Midterm_StudyGuide_2026.pdf",
    sizeLabel: "1.8 MB",
    mimeLabel: "PDF Document",
    previewSummary:
      "Condensed 14-page lecture notes with practice problems, key formulas, and exam room reminders.",
  },
  {
    id: "sample-xlsx",
    ext: ".xlsx",
    name: "Org_Budget_Tracker.xlsx",
    sizeLabel: "420 KB",
    mimeLabel: "Excel Spreadsheet",
    previewSummary:
      "Sheet 1: Booth Materials • Sheet 2: Sponsorship Breakdown • Net Balance: PHP 12,450.00.",
  },
];

function createCampusSnapDataUrl(title: string, subtitle: string, startColor: string, endColor: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="480" viewBox="0 0 720 480">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${startColor}" />
        <stop offset="100%" stop-color="${endColor}" />
      </linearGradient>
    </defs>
    <rect width="720" height="480" rx="24" fill="url(#g)" />
    <circle cx="590" cy="110" r="95" fill="rgba(255,255,255,0.12)" />
    <circle cx="130" cy="390" r="120" fill="rgba(255,255,255,0.08)" />
    <rect x="36" y="36" width="164" height="34" rx="17" fill="rgba(15,15,19,0.45)" />
    <text x="54" y="58" fill="#ffffff" font-family="sans-serif" font-size="14" font-weight="700">HAU CAMPUS SNAP</text>
    <text x="40" y="388" fill="#ffffff" font-family="sans-serif" font-size="30" font-weight="700">${title}</text>
    <text x="40" y="424" fill="rgba(255,255,255,0.86)" font-family="sans-serif" font-size="18">${subtitle}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function triggerSampleDocDownload(attachment: ChatAttachment) {
  const content = [
    `HAUmeyt Shared File: ${attachment.name}`,
    `Type: ${attachment.mimeLabel ?? "Document"}`,
    `Size: ${attachment.sizeLabel ?? "N/A"}`,
    "",
    "Verified HAU Student File Transfer | Holy Angel University.",
  ].join("\n");
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = attachment.name;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

interface SimulatedVideoCardProps {
  name: string;
  sizeLabel?: string;
}

function SimulatedVideoCard({ name, sizeLabel }: SimulatedVideoCardProps) {
  const [playing, setPlaying] = useState(false);

  return (
    <div className="overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-950 text-white shadow-sm">
      <div className="relative flex h-44 w-full flex-col justify-between bg-gradient-to-br from-[#7B1113] via-amber-800 to-zinc-900 p-3.5">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm">
            <Film className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.5} />
            Campus Clip
          </span>
          <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-xs font-medium tabular-nums text-zinc-100">
            0:14 · {sizeLabel ?? "4.2 MB"}
          </span>
        </div>

        <button
          type="button"
          onClick={() => {
            playAsmrSfx("tap");
            setPlaying((prev) => !prev);
          }}
          aria-label={playing ? "Pause campus video clip" : "Play campus video clip"}
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-white/95 text-zinc-950 shadow-lg transition hover:scale-105 active:scale-95"
        >
          {playing ? (
            <Pause className="h-5 w-5" strokeWidth={1.5} />
          ) : (
            <Play className="ml-0.5 h-5 w-5" strokeWidth={1.5} />
          )}
        </button>

        <div className="space-y-1.5">
          <p className="truncate text-xs font-semibold text-white">{name}</p>
          <div className="h-1 w-full overflow-hidden rounded-full bg-white/20">
            <motion.div
              animate={{ width: playing ? "100%" : "22%" }}
              transition={{ duration: playing ? 5 : 0.3, ease: "linear" }}
              className="h-full rounded-full bg-amber-300"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

export function MessagesExperience() {
  const prefersReducedMotion = useReducedMotion();
  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const currentUser = storedProfile ?? DEMO_USER_PROFILE;

  const [threads, setThreads] = useState<ChatThread[]>(() => SEED_CHAT_THREADS);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    () => SEED_CHAT_THREADS[0]?.id ?? "chat-1"
  );
  const [mobileView, setMobileView] = useState<"list" | "chat">("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [inboxFilter, setInboxFilter] = useState<"all" | "unread">("all");
  const [draftText, setDraftText] = useState("");

  const [myNote, setMyNote] = useState("");
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");

  const [attachDrawerOpen, setAttachDrawerOpen] = useState(false);
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<ChatAttachment | null>(null);
  const [previewImage, setPreviewImage] = useState<ChatAttachment | null>(null);

  const [activeCall, setActiveCall] = useState<ActiveCallState | null>(null);
  const [callPhase, setCallPhase] = useState<CallPhase>("calling");
  const [callSeconds, setCallSeconds] = useState(0);
  const [micMuted, setMicMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const docInputRef = useRef<HTMLInputElement | null>(null);
  const mediaInputRef = useRef<HTMLInputElement | null>(null);
  const messageEndRef = useRef<HTMLDivElement | null>(null);
  const nextIdCounterRef = useRef(100);
  const objectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrateSharedThreads() {
      try {
        const res = await fetch("/api/messages/share-post", {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          threads?: ChatThread[];
        };
        if (cancelled || !res.ok || !data.ok || !Array.isArray(data.threads)) {
          return;
        }
        const incoming = data.threads;
        if (incoming.length === 0) return;

        setThreads((prev) => {
          const merged = [...prev];
          const indexByHandle = new Map<string, number>();
          merged.forEach((t, idx) =>
            indexByHandle.set(t.participantHandle.toLowerCase(), idx)
          );

          for (const srvThread of incoming) {
            const matchIdx = indexByHandle.get(
              srvThread.participantHandle.toLowerCase()
            );
            if (matchIdx !== undefined) {
              const target = merged[matchIdx];
              const existingIds = new Set(target.messages.map((m) => m.id));
              const fresh = srvThread.messages.filter(
                (m) => !existingIds.has(m.id)
              );
              if (fresh.length > 0) {
                merged[matchIdx] = {
                  ...target,
                  messages: [...target.messages, ...fresh],
                  lastMessagePreview: srvThread.lastMessagePreview,
                  lastActive: srvThread.lastActive,
                };
              }
            } else {
              merged.unshift(srvThread);
            }
          }
          return merged;
        });
      } catch {
        // Keep existing threads if offline.
      }
    }

    void hydrateSharedThreads();

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!activeCall) return;
    const connectTimer = window.setTimeout(() => {
      setCallPhase("connected");
      playAsmrSfx("select");
    }, 2000);

    return () => {
      window.clearTimeout(connectTimer);
    };
  }, [activeCall]);

  useEffect(() => {
    if (!activeCall || callPhase !== "connected") return;
    const tick = window.setInterval(() => {
      setCallSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(tick);
    };
  }, [activeCall, callPhase]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === activeThreadId) ?? threads[0],
    [threads, activeThreadId]
  );

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      if (inboxFilter === "unread" && t.unreadCount <= 0) return false;
      if (!q) return true;
      return (
        t.participantName.toLowerCase().includes(q) ||
        t.participantHandle.toLowerCase().includes(q) ||
        t.participantCollege.toLowerCase().includes(q) ||
        t.lastMessagePreview.toLowerCase().includes(q)
      );
    });
  }, [inboxFilter, searchQuery, threads]);

  const campusNotes = useMemo(() => {
    const defaultNotes = [
      "Debugging at GGN",
      "Matcha run?",
      "Hooping at 5PM",
      "Library 3F",
    ];
    return threads.slice(0, 4).map((thread, idx) => ({
      thread,
      note: defaultNotes[idx] ?? "Active on campus",
    }));
  }, [threads]);

  useEffect(() => {
    if (!noteModalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setNoteModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown as unknown as EventListener);
    return () => {
      window.removeEventListener(
        "keydown",
        onKeyDown as unknown as EventListener
      );
    };
  }, [noteModalOpen]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [activeThread?.messages.length, activeThreadId]);

  function getNextId(prefix: string): string {
    nextIdCounterRef.current += 1;
    return `${prefix}-${nextIdCounterRef.current}`;
  }

  function getCurrentTimeLabel(): string {
    return new Date().toLocaleTimeString([], {
      hour: "numeric",
      minute: "2-digit",
    });
  }

  function selectThread(threadId: string) {
    playAsmrSfx("tap");
    setActiveThreadId(threadId);
    setMobileView("chat");
    setAttachDrawerOpen(false);
    setThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, unreadCount: 0 } : t))
    );
  }

  function appendMessageToActiveThread(
    text: string,
    attachment?: ChatAttachment
  ) {
    if (!activeThread) return;
    const trimmed = text.trim();
    if (!trimmed && !attachment) return;

    const newMessage: ChatMessage = {
      id: getNextId("msg"),
      senderId: "me",
      text: trimmed,
      sentAt: getCurrentTimeLabel(),
      attachment,
    };

    const preview = attachment
      ? attachment.type === "session-card"
        ? "Shared Verified Session Details"
        : attachment.name
      : trimmed;

    setThreads((prev) =>
      prev.map((thread) =>
        thread.id === activeThread.id
          ? {
              ...thread,
              lastMessagePreview: preview,
              lastActive: "Just now",
              unreadCount: 0,
              messages: [...thread.messages, newMessage],
            }
          : thread
      )
    );
  }

  function handleSendText() {
    if (!draftText.trim()) return;
    playAsmrSfx("tap");
    appendMessageToActiveThread(draftText);
    setDraftText("");
  }

  function handleComposerKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendText();
    }
  }

  function handleDocumentUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    playAsmrSfx("select");
    const objectUrl = URL.createObjectURL(file);
    objectUrlsRef.current.push(objectUrl);

    const ext = file.name.split(".").pop()?.toUpperCase() ?? "DOC";
    const attachment: ChatAttachment = {
      id: getNextId("att-doc"),
      type: "document",
      name: file.name,
      sizeLabel: formatFileSize(file.size),
      mimeLabel: `${ext} Document`,
      previewUrl: objectUrl,
    };

    appendMessageToActiveThread(
      draftText.trim() || `Shared ${file.name}`,
      attachment
    );
    setDraftText("");
    setAttachDrawerOpen(false);
    e.target.value = "";
  }

  function handleSampleDocumentSend(sample: SampleDocOption) {
    playAsmrSfx("select");
    const attachment: ChatAttachment = {
      id: getNextId("att-sample-doc"),
      type: "document",
      name: sample.name,
      sizeLabel: sample.sizeLabel,
      mimeLabel: sample.mimeLabel,
    };
    appendMessageToActiveThread(`Here is ${sample.name}`, attachment);
    setAttachDrawerOpen(false);
  }

  function handleMediaUpload(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    playAsmrSfx("select");
    const objectUrl = URL.createObjectURL(file);
    objectUrlsRef.current.push(objectUrl);

    const isVideo = file.type.startsWith("video/");
    const attachment: ChatAttachment = {
      id: getNextId("att-media"),
      type: isVideo ? "video" : "image",
      name: file.name,
      sizeLabel: formatFileSize(file.size),
      mimeLabel: isVideo ? "Video Clip" : "Campus Photo",
      previewUrl: objectUrl,
    };

    appendMessageToActiveThread(
      draftText.trim() || (isVideo ? "Sent a video clip" : "Sent a photo"),
      attachment
    );
    setDraftText("");
    setAttachDrawerOpen(false);
    e.target.value = "";
  }

  function handleSampleMediaSend(kind: "image" | "video") {
    playAsmrSfx("select");
    if (kind === "image") {
      const previewUrl = createCampusSnapDataUrl(
        "GGN Atrium Study Spot",
        "Verified Angelite Campus Snap • 4:45 PM",
        "#7B1113",
        "#D97706"
      );
      const attachment: ChatAttachment = {
        id: getNextId("att-snap"),
        type: "image",
        name: "HAU_GGN_Atrium_Snap.svg",
        sizeLabel: "920 KB",
        mimeLabel: "Campus Photo",
        previewUrl,
      };
      appendMessageToActiveThread("Pulled up to GGN! Seats are open.", attachment);
    } else {
      const attachment: ChatAttachment = {
        id: getNextId("att-clip"),
        type: "video",
        name: "Covered_Court_3x3_Highlight.mp4",
        sizeLabel: "4.2 MB",
        mimeLabel: "Campus Video",
      };
      appendMessageToActiveThread("Quick clip from Covered Court!", attachment);
    }
    setAttachDrawerOpen(false);
  }

  function handleSendSessionCard(card: SessionDetailsCard) {
    playAsmrSfx("congrats");
    const attachment: ChatAttachment = {
      id: getNextId("att-session"),
      type: "session-card",
      name: "HAUmeyt Verified Session",
      sessionCard: card,
    };
    appendMessageToActiveThread(
      `Shared verified check-in at ${card.campusSpot} (${card.time})`,
      attachment
    );
  }

  function startCall(kind: CallKind) {
    if (!activeThread) return;
    playAsmrSfx("click");
    setCallPhase("calling");
    setCallSeconds(0);
    setMicMuted(false);
    setCameraOff(kind === "voice");
    setSpeakerOn(true);
    setActiveCall({
      kind,
      participantName: activeThread.participantName,
      participantHandle: activeThread.participantHandle,
      participantCollege: activeThread.participantCollege,
      participantAvatar: activeThread.participantAvatar,
    });
  }

  function endCall() {
    playAsmrSfx("click");
    setActiveCall(null);
    setCallSeconds(0);
    setCallPhase("calling");
  }

  return (
    <div className="w-full bg-white md:h-dvh md:overflow-hidden">
      {/* Full-Bleed IG Direct Inbox + Split Chat Container */}
      <div className="relative flex min-h-[calc(100dvh-10.5rem)] w-full md:h-full">
        {/* Left Pane: IG Inbox Thread List */}
        <section
          aria-label="Conversation threads"
          className={cn(
            "flex w-full flex-col bg-white md:h-full md:w-[360px] md:shrink-0 md:border-r md:border-zinc-200 lg:w-[400px]",
            mobileView === "chat" ? "hidden md:flex" : "flex"
          )}
        >
          {/* IG Top Handle Header */}
          <div className="flex items-center justify-between px-4 pt-3 pb-2 md:pt-5">
            <h1 className="truncate text-lg font-bold tracking-tight text-zinc-950 sm:text-xl">
              {currentUser.handle.replace(/^@/, "")}
            </h1>
            <button
              type="button"
              onClick={() => {
                playAsmrSfx("tap");
                searchInputRef.current?.focus();
              }}
              aria-label="Search or start a message"
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
            >
              <SquarePen aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
            </button>
          </div>

          {/* IG Soft Pill Search */}
          <div className="px-4 pb-2">
            <div className="relative">
              <Search
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-500"
                strokeWidth={1.5}
              />
              <input
                ref={searchInputRef}
                type="text"
                aria-label="Search Angelites or chats"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search"
                className="min-h-[42px] w-full rounded-full bg-zinc-100 py-2 pr-9 pl-10 text-base text-zinc-950 placeholder:text-zinc-500 outline-none transition focus:bg-zinc-100/90 focus:ring-2 focus:ring-[#7B1113]/25 sm:text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 flex min-h-[34px] min-w-[34px] -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200/70 hover:text-zinc-950"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              )}
            </div>
          </div>

          {/* IG Notes Tray */}
          <div
            role="region"
            aria-label="Campus Notes"
            className="no-scrollbar flex items-start gap-4 overflow-x-auto px-4 pt-3 pb-2"
          >
            {/* Your Note */}
            <button
              type="button"
              onClick={() => {
                playAsmrSfx("tap");
                setNoteDraft(myNote);
                setNoteModalOpen(true);
              }}
              className="group flex w-[70px] shrink-0 cursor-pointer flex-col items-center text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
            >
              <span className="relative z-10 -mb-3 max-w-[84px] truncate rounded-2xl border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-800 shadow-xs transition group-hover:border-zinc-400">
                {myNote || "Note..."}
              </span>
              <span className="relative flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border border-zinc-200 bg-zinc-50">
                <Image
                  src={currentUser.avatarUrl}
                  alt="Your avatar"
                  width={64}
                  height={64}
                  unoptimized
                  className="h-16 w-16 rounded-full object-cover"
                />
              </span>
              <span className="mt-1.5 max-w-full truncate text-xs text-zinc-600">
                Your note
              </span>
            </button>

            {/* Classmates Notes */}
            {campusNotes.map(({ thread, note }) => (
              <button
                key={`note-${thread.id}`}
                type="button"
                onClick={() => selectThread(thread.id)}
                className="group flex w-[70px] shrink-0 cursor-pointer flex-col items-center text-center focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
              >
                <span className="relative z-10 -mb-3 max-w-[88px] truncate rounded-2xl border border-zinc-200 bg-white px-2.5 py-1 text-xs font-medium text-zinc-900 shadow-xs transition group-hover:border-zinc-400">
                  {note}
                </span>
                <span className="relative h-16 w-16 rounded-full">
                  <Image
                    src={thread.participantAvatar}
                    alt={thread.participantName}
                    width={64}
                    height={64}
                    unoptimized
                    className="h-16 w-16 rounded-full border border-zinc-200 object-cover"
                  />
                  {thread.online && (
                    <span className="absolute right-0.5 bottom-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
                  )}
                </span>
                <span className="mt-1.5 max-w-full truncate text-xs font-medium text-zinc-800">
                  {thread.participantName.split(" ")[0]}
                </span>
              </button>
            ))}
          </div>

          {/* IG Messages Section Bar */}
          <div className="flex items-center justify-between px-4 pt-2 pb-1.5">
            <h2 className="text-sm font-bold text-zinc-950">Messages</h2>
            <div className="flex items-center gap-3 text-xs font-semibold">
              <button
                type="button"
                aria-pressed={inboxFilter === "all"}
                onClick={() => {
                  playAsmrSfx("tap");
                  setInboxFilter("all");
                }}
                className={cn(
                  "min-h-[32px] cursor-pointer px-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                  inboxFilter === "all"
                    ? "text-[#7B1113]"
                    : "text-zinc-600 hover:text-zinc-950"
                )}
              >
                All
              </button>
              <button
                type="button"
                aria-pressed={inboxFilter === "unread"}
                onClick={() => {
                  playAsmrSfx("tap");
                  setInboxFilter("unread");
                }}
                className={cn(
                  "min-h-[32px] cursor-pointer px-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                  inboxFilter === "unread"
                    ? "text-[#7B1113]"
                    : "text-zinc-600 hover:text-zinc-950"
                )}
              >
                Unread
              </button>
            </div>
          </div>

          {/* IG Conversation Rows */}
          <div className="flex-1 overflow-y-auto pb-4">
            {filteredThreads.length === 0 ? (
              <div className="flex h-48 flex-col items-center justify-center px-6 text-center">
                <MessageCircle
                  aria-hidden="true"
                  className="mb-2 h-7 w-7 text-zinc-400"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-semibold text-zinc-900">
                  No matching messages
                </p>
                <p className="mt-0.5 text-xs text-zinc-600">
                  Try another name, handle, or college code.
                </p>
              </div>
            ) : (
              filteredThreads.map((thread) => {
                const isSelected = thread.id === activeThread?.id;
                const isUnread = thread.unreadCount > 0;
                return (
                  <button
                    key={thread.id}
                    type="button"
                    onClick={() => selectThread(thread.id)}
                    className={cn(
                      "flex min-h-[72px] w-full cursor-pointer items-center gap-3 px-4 py-2.5 text-left transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                      isSelected && "md:bg-zinc-100/80"
                    )}
                  >
                    <div className="relative shrink-0">
                      <Image
                        src={thread.participantAvatar}
                        alt={thread.participantName}
                        width={56}
                        height={56}
                        unoptimized
                        className="h-14 w-14 rounded-full border border-zinc-200 object-cover"
                      />
                      {thread.online && (
                        <span className="absolute right-0 bottom-0 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-500" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className={cn(
                          "truncate text-sm text-zinc-950",
                          isUnread ? "font-bold" : "font-semibold"
                        )}
                      >
                        {thread.participantName}
                      </p>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                        <p
                          className={cn(
                            "truncate",
                            isUnread
                              ? "font-semibold text-zinc-950"
                              : "text-zinc-600"
                          )}
                        >
                          {thread.lastMessagePreview}
                        </p>
                        <span className="shrink-0 text-zinc-500">
                          · {thread.lastActive}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                      {isUnread && (
                        <span
                          aria-label={`${thread.unreadCount} unread`}
                          className="h-2.5 w-2.5 rounded-full bg-[#7B1113]"
                        />
                      )}
                      <Camera
                        aria-hidden="true"
                        className="h-5 w-5 text-zinc-500"
                        strokeWidth={1.5}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </section>

        {/* Right Pane: IG Active Chat View */}
        <section
          aria-label="Active chat"
          className={cn(
            "flex h-[calc(100dvh-10.5rem)] min-w-0 flex-1 flex-col bg-white md:h-full",
            mobileView === "list" ? "hidden md:flex" : "flex"
          )}
        >
          {activeThread ? (
            <AnimatePresence mode="wait">
              <motion.div
                key={activeThread.id}
                initial={
                  prefersReducedMotion ? { opacity: 1 } : { opacity: 0, x: 10 }
                }
                animate={{ opacity: 1, x: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }
                }
                transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                className="flex h-full flex-col"
              >
                {/* IG Chat Header */}
                <header className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-white px-2.5 py-2.5 sm:px-5">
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

                    <div className="relative shrink-0">
                      <Image
                        src={activeThread.participantAvatar}
                        alt={activeThread.participantName}
                        width={38}
                        height={38}
                        unoptimized
                        className="h-9.5 w-9.5 rounded-full border border-zinc-200 object-cover"
                      />
                      {activeThread.online && (
                        <span className="absolute right-0 bottom-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <h2 className="truncate text-sm font-bold text-zinc-950">
                        {activeThread.participantName}
                      </h2>
                      <p className="truncate text-xs text-zinc-600">
                        {activeThread.online
                          ? "Active now"
                          : activeThread.participantHandle}{" "}
                        · {activeThread.participantCollege}
                      </p>
                    </div>
                  </div>

                  {/* Clean IG Call Actions */}
                  <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                    <button
                      type="button"
                      onClick={() => startCall("voice")}
                      aria-label={`Voice call ${activeThread.participantName}`}
                      className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Phone aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                    </button>

                    <button
                      type="button"
                      onClick={() => startCall("video")}
                      aria-label={`Video call ${activeThread.participantName}`}
                      className="inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Video aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                    </button>
                  </div>
                </header>

                {/* IG Messages Scroll Area */}
                <div className="flex-1 space-y-3 overflow-y-auto bg-white px-3 py-4 sm:px-5">
                  {/* Centered IG Participant Intro */}
                  <div className="flex flex-col items-center py-5 text-center">
                    <Image
                      src={activeThread.participantAvatar}
                      alt={activeThread.participantName}
                      width={72}
                      height={72}
                      unoptimized
                      className="h-18 w-18 rounded-full border border-zinc-200 object-cover"
                    />
                    <p className="mt-2.5 text-base font-bold text-zinc-950">
                      {activeThread.participantName}
                    </p>
                    <p className="text-xs text-zinc-600">
                      {activeThread.participantHandle} · {activeThread.participantCollege}
                    </p>
                    <p className="mt-0.5 text-xs text-zinc-600">
                      HAUmeyt · Holy Angel University
                    </p>
                  </div>

                  {activeThread.messages.map((msg) => {
                    const isMe = msg.senderId === "me";
                    const att = msg.attachment;

                    return (
                      <motion.div
                        key={msg.id}
                        initial={
                          prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.16 }}
                        className={cn(
                          "flex flex-col",
                          isMe ? "items-end" : "items-start"
                        )}
                      >
                        <div
                          className={cn(
                            "flex max-w-[88%] items-end gap-2 sm:max-w-[74%]",
                            isMe ? "flex-row-reverse" : "flex-row"
                          )}
                        >
                          {!isMe && (
                            <Image
                              src={activeThread.participantAvatar}
                              alt=""
                              width={28}
                              height={28}
                              unoptimized
                              aria-hidden="true"
                              className="h-7 w-7 shrink-0 rounded-full border border-zinc-200 object-cover"
                            />
                          )}

                          <div
                            className={cn(
                              "space-y-2",
                              isMe ? "items-end" : "items-start"
                            )}
                          >
                            {msg.text && (
                              <div
                                className={cn(
                                  "rounded-[22px] px-4 py-2.5 text-sm leading-relaxed",
                                  isMe
                                    ? "rounded-br-md bg-gradient-to-br from-[#7B1113] to-[#981B1E] text-white"
                                    : "rounded-bl-md bg-zinc-100 text-zinc-950"
                                )}
                              >
                                {msg.text}
                              </div>
                            )}

                          {/* Document Attachment Card */}
                          {att?.type === "document" && (
                            <div className="w-full max-w-xs overflow-hidden rounded-2xl border border-zinc-200 bg-white p-3 shadow-xs">
                              <div className="flex items-start gap-2.5">
                                <span
                                  className={cn(
                                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl",
                                    att.name.endsWith(".xlsx")
                                      ? "bg-emerald-50 text-emerald-700"
                                      : att.name.endsWith(".pdf")
                                        ? "bg-rose-50 text-[#7B1113]"
                                        : "bg-blue-50 text-blue-700"
                                  )}
                                >
                                  {att.name.endsWith(".xlsx") ? (
                                    <FileSpreadsheet
                                      className="h-5 w-5"
                                      strokeWidth={1.5}
                                    />
                                  ) : (
                                    <FileText
                                      className="h-5 w-5"
                                      strokeWidth={1.5}
                                    />
                                  )}
                                </span>
                                <div className="min-w-0 flex-1">
                                  <p className="truncate text-xs font-semibold text-zinc-950">
                                    {att.name}
                                  </p>
                                  <p className="text-[11px] text-zinc-500">
                                    {att.mimeLabel ?? "Document"} •{" "}
                                    {att.sizeLabel ?? "1.0 MB"}
                                  </p>
                                </div>
                              </div>

                              <div className="mt-2.5 flex items-center gap-2 border-t border-zinc-100 pt-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    playAsmrSfx("tap");
                                    setPreviewDoc(att);
                                  }}
                                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-[11px] font-medium text-zinc-800 transition hover:bg-zinc-100"
                                >
                                  <ExternalLink
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                  />
                                  Preview
                                </button>
                                {att.previewUrl ? (
                                  <a
                                    href={att.previewUrl}
                                    download={att.name}
                                    onClick={() => playAsmrSfx("select")}
                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-zinc-950 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-zinc-800"
                                  >
                                    <Download
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.5}
                                    />
                                    Download
                                  </a>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playAsmrSfx("select");
                                      triggerSampleDocDownload(att);
                                    }}
                                    className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-zinc-950 px-2.5 py-1.5 text-[11px] font-medium text-white transition hover:bg-zinc-800"
                                  >
                                    <Download
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.5}
                                    />
                                    Download
                                  </button>
                                )}
                              </div>
                            </div>
                          )}

                          {/* Image Attachment Card */}
                          {att?.type === "image" && att.previewUrl && (
                            <button
                              type="button"
                              onClick={() => {
                                playAsmrSfx("tap");
                                setPreviewImage(att);
                              }}
                              className="group block overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-xs transition hover:border-zinc-300"
                            >
                              <div className="relative h-48 w-64 sm:w-72">
                                <Image
                                  src={att.previewUrl}
                                  alt={att.name}
                                  fill
                                  unoptimized
                                  className="object-cover transition duration-300 group-hover:scale-[1.02]"
                                />
                              </div>
                              <div className="flex items-center justify-between px-3 py-2 text-left">
                                <span className="truncate text-[11px] font-medium text-zinc-700">
                                  {att.name}
                                </span>
                                <span className="ml-2 shrink-0 text-[10px] text-zinc-400">
                                  {att.sizeLabel ?? "Photo"}
                                </span>
                              </div>
                            </button>
                          )}

                          {/* Video Attachment Card */}
                          {att?.type === "video" && (
                            <div className="w-64 sm:w-72">
                              {att.previewUrl ? (
                                <div className="overflow-hidden rounded-2xl border border-zinc-200 bg-zinc-950 shadow-xs">
                                  <video
                                    src={att.previewUrl}
                                    controls
                                    playsInline
                                    className="max-h-52 w-full bg-black object-contain"
                                  />
                                  <div className="flex items-center justify-between bg-white px-3 py-2">
                                    <span className="truncate text-[11px] font-medium text-zinc-700">
                                      {att.name}
                                    </span>
                                    <span className="ml-2 shrink-0 text-[10px] text-zinc-400">
                                      {att.sizeLabel ?? "Video"}
                                    </span>
                                  </div>
                                </div>
                              ) : (
                                <SimulatedVideoCard
                                  name={att.name}
                                  sizeLabel={att.sizeLabel}
                                />
                              )}
                            </div>
                          )}

                          {/* Verified Session Details Card */}
                          {att?.type === "session-card" && att.sessionCard && (
                            <div className="w-full max-w-xs overflow-hidden rounded-2xl border border-[#7B1113]/25 bg-gradient-to-br from-[#7B1113]/[0.06] via-amber-50/50 to-white p-3.5 shadow-xs">
                              <div className="mb-2.5 flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#7B1113] px-2.5 py-0.5 text-[10px] font-semibold text-white">
                                  <ShieldCheck
                                    className="h-3 w-3"
                                    strokeWidth={1.5}
                                  />
                                  Verified Session Card
                                </span>
                                <span className="text-xs font-medium text-zinc-600">
                                  HAU ID
                                </span>
                              </div>

                              <div className="space-y-1.5 text-xs text-zinc-800">
                                <div className="flex items-center gap-2">
                                  <Clock
                                    className="h-3.5 w-3.5 shrink-0 text-[#7B1113]"
                                    strokeWidth={1.5}
                                  />
                                  <span className="text-zinc-500">Time:</span>
                                  <span className="font-medium">
                                    {att.sessionCard.time}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <MapPin
                                    className="h-3.5 w-3.5 shrink-0 text-[#7B1113]"
                                    strokeWidth={1.5}
                                  />
                                  <span className="text-zinc-500">Spot:</span>
                                  <span className="font-medium">
                                    {att.sessionCard.campusSpot}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <UserCheck
                                    className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                                    strokeWidth={1.5}
                                  />
                                  <span className="text-zinc-500">Partner:</span>
                                  <span className="font-medium">
                                    {att.sessionCard.partnerName}
                                  </span>
                                </div>
                              </div>

                              <div className="mt-3 flex items-center gap-1.5 border-t border-[#7B1113]/10 pt-2">
                                <a
                                  href={buildMessengerShareHref(att.sessionCard)}
                                  target="_blank"
                                  rel="noreferrer"
                                  onClick={() => playAsmrSfx("click")}
                                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-[#0084FF] px-2 py-1.5 text-[11px] font-semibold text-white transition hover:opacity-95"
                                >
                                  <MessageCircle
                                    className="h-3 w-3"
                                    strokeWidth={1.5}
                                  />
                                  Messenger
                                </a>
                                <a
                                  href={buildEmailShareHref(att.sessionCard)}
                                  onClick={() => playAsmrSfx("click")}
                                  className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-zinc-950 px-2 py-1.5 text-[11px] font-semibold text-white transition hover:bg-zinc-800"
                                >
                                  <Mail
                                    className="h-3 w-3"
                                    strokeWidth={1.5}
                                  />
                                  Email
                                </a>
                              </div>
                            </div>
                          )}

                          {/* Shared HAUmeyt Post Card */}
                          {att?.type === "shared-post" && att.sharedPost && (
                            <div className="w-full max-w-xs overflow-hidden rounded-2xl border border-zinc-200 bg-white p-3.5 text-zinc-900 shadow-xs">
                              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-semibold text-[#7B1113]">
                                  <Share2
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                  />
                                  <span>Shared HAUmeyt Post</span>
                                </span>
                                {att.sharedPost.campusSpot && (
                                  <span className="inline-flex items-center gap-1 truncate text-zinc-600">
                                    <MapPin
                                      aria-hidden="true"
                                      className="h-3 w-3 shrink-0"
                                      strokeWidth={1.5}
                                    />
                                    <span className="truncate">
                                      {att.sharedPost.campusSpot}
                                    </span>
                                  </span>
                                )}
                              </div>

                              <p className="text-xs font-semibold text-zinc-950">
                                {att.sharedPost.isAnonymous
                                  ? "Anonymous Angelite"
                                  : `${att.sharedPost.authorName} · ${att.sharedPost.authorCollege}`}
                              </p>
                              <p className="mt-1 line-clamp-3 text-sm leading-relaxed text-zinc-800">
                                {att.sharedPost.content}
                              </p>

                              <div className="mt-2.5 border-t border-zinc-100 pt-2">
                                <Link
                                  href={`/post/${encodeURIComponent(att.sharedPost.postId)}`}
                                  onClick={() => playAsmrSfx("click")}
                                  className="inline-flex min-h-[36px] cursor-pointer items-center text-xs font-semibold text-[#7B1113] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                >
                                  View Post
                                </Link>
                              </div>
                            </div>
                          )}
                          </div>
                        </div>

                        <span
                          className={cn(
                            "mt-1 text-xs text-zinc-600",
                            isMe ? "px-1" : "pl-10"
                          )}
                        >
                          {msg.sentAt}
                        </span>
                      </motion.div>
                    );
                  })}
                  <div ref={messageEndRef} />
                </div>

                {/* Quick Attachments Drawer */}
                <AnimatePresence>
                  {attachDrawerOpen && (
                    <motion.div
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.2 }}
                      className="overflow-hidden border-t border-zinc-200/80 bg-zinc-50/90"
                    >
                      <div className="space-y-2.5 px-3 py-3 sm:px-5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="mr-1 text-[11px] font-semibold text-zinc-500">
                            Quick Docs:
                          </span>
                          {SAMPLE_DOCS.map((doc) => (
                            <button
                              key={doc.id}
                              type="button"
                              onClick={() => handleSampleDocumentSend(doc)}
                              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition hover:border-[#7B1113]/40 hover:text-[#7B1113] active:scale-95"
                            >
                              <FileText
                                className="h-3 w-3 text-[#7B1113]"
                                strokeWidth={1.5}
                              />
                              <span>{doc.ext}</span>
                            </button>
                          ))}

                          <span className="mx-1 hidden h-3 w-px bg-zinc-300 sm:inline-block" />

                          <button
                            type="button"
                            onClick={() => handleSampleMediaSend("image")}
                            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition hover:border-amber-400 hover:text-amber-800 active:scale-95"
                          >
                            <Camera
                              className="h-3 w-3 text-amber-600"
                              strokeWidth={1.5}
                            />
                            Campus Snap
                          </button>

                          <button
                            type="button"
                            onClick={() => handleSampleMediaSend("video")}
                            className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-800 transition hover:border-indigo-400 hover:text-indigo-800 active:scale-95"
                          >
                            <Film
                              className="h-3 w-3 text-indigo-600"
                              strokeWidth={1.5}
                            />
                            Court Clip
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => docInputRef.current?.click()}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
                          >
                            <Paperclip className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Upload Document
                          </button>

                          <button
                            type="button"
                            onClick={() => mediaInputRef.current?.click()}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100"
                          >
                            <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Upload Photo / Video
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              playAsmrSfx("click");
                              setShareModalOpen(true);
                            }}
                            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#7B1113]/30 bg-white px-3 py-1.5 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/8"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                            Session Card
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Hidden Real File Inputs */}
                <input
                  ref={docInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx"
                  onChange={handleDocumentUpload}
                  className="hidden"
                />
                <input
                  ref={mediaInputRef}
                  type="file"
                  accept="image/*,video/*"
                  onChange={handleMediaUpload}
                  className="hidden"
                />

                {/* IG Direct Floating Pill Composer Bar */}
                <footer className="bg-white px-3 py-2.5 sm:px-5 sm:py-3">
                  <div className="flex items-center gap-1.5 rounded-full border border-zinc-300 bg-white p-1.5 pl-2 focus-within:border-zinc-500">
                    <button
                      type="button"
                      onClick={() => {
                        playAsmrSfx("tap");
                        mediaInputRef.current?.click();
                      }}
                      aria-label="Send photo or video"
                      className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#7B1113] text-white transition hover:bg-[#610d0f] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Camera aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                    </button>

                    <input
                      type="text"
                      aria-label={`Message ${activeThread.participantName}`}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={handleComposerKeyDown}
                      placeholder="Message..."
                      className="min-w-0 flex-1 bg-transparent px-2 py-1.5 text-base text-zinc-950 placeholder:text-zinc-500 outline-none sm:text-sm"
                    />

                    {draftText.trim() ? (
                      <button
                        type="button"
                        onClick={handleSendText}
                        aria-label="Send message"
                        className="inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-[#7B1113] px-4 text-xs font-semibold text-white transition hover:bg-[#610d0f] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                      >
                        <span>Send</span>
                      </button>
                    ) : (
                      <div className="flex shrink-0 items-center gap-0.5 pr-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            playAsmrSfx("tap");
                            setAttachDrawerOpen((prev) => !prev);
                          }}
                          aria-expanded={attachDrawerOpen}
                          aria-label="Toggle attachments drawer"
                          className={cn(
                            "inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                            attachDrawerOpen
                              ? "bg-[#7B1113]/10 text-[#7B1113]"
                              : "text-zinc-800 hover:bg-zinc-100"
                          )}
                        >
                          <Paperclip aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.5} />
                        </button>

                        <button
                          type="button"
                          onClick={() => mediaInputRef.current?.click()}
                          aria-label="Attach photo from gallery"
                          className="inline-flex min-h-[38px] min-w-[38px] cursor-pointer items-center justify-center rounded-full text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          <ImageIcon aria-hidden="true" className="h-4.5 w-4.5" strokeWidth={1.5} />
                        </button>
                      </div>
                    )}
                  </div>
                </footer>
              </motion.div>
            </AnimatePresence>
          ) : null}
        </section>
      </div>

      {/* Share Session Details Modal (key ensures prefill resets per participant) */}
      {activeThread && (
        <SessionShareModal
          key={`${activeThread.id}-${shareModalOpen ? "open" : "closed"}`}
          open={shareModalOpen}
          onClose={() => setShareModalOpen(false)}
          defaultPartnerName={activeThread.participantName}
          onSendToChat={handleSendSessionCard}
        />
      )}

      {/* Document Preview Modal */}
      <AnimatePresence>
        {previewDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewDoc(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl"
            >
              <div className="mb-4 flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#7B1113]/10 text-[#7B1113]">
                    <FileText className="h-5 w-5" strokeWidth={1.5} />
                  </span>
                  <div className="min-w-0">
                    <h3 className="truncate text-sm font-bold text-zinc-950">
                      {previewDoc.name}
                    </h3>
                    <p className="text-xs text-zinc-500">
                      {previewDoc.mimeLabel ?? "Document"} •{" "}
                      {previewDoc.sizeLabel ?? "1.2 MB"}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  aria-label="Close preview"
                  className="rounded-full p-1.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-900"
                >
                  <X className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-xs leading-relaxed text-zinc-700">
                <p className="mb-2 font-semibold text-zinc-900">
                  HAUmeyt Verified File Preview
                </p>
                <p>
                  {SAMPLE_DOCS.find((d) => d.name === previewDoc.name)
                    ?.previewSummary ??
                    "This academic document was scanned and verified for Holy Angel University peer sharing. Click Download below to save a local copy."}
                </p>
              </div>

              <div className="mt-4 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded-xl border border-zinc-200 px-3.5 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-50"
                >
                  Close
                </button>
                {previewDoc.previewUrl ? (
                  <a
                    href={previewDoc.previewUrl}
                    download={previewDoc.name}
                    onClick={() => playAsmrSfx("select")}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1113] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#610d0f]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Download File
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("select");
                      triggerSampleDocDownload(previewDoc);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#7B1113] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#610d0f]"
                  >
                    <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                    Download File
                  </button>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Image Lightbox Modal */}
      <AnimatePresence>
        {previewImage && previewImage.previewUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setPreviewImage(null)}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/80 p-4 backdrop-blur-md"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.94 }}
              onClick={(e) => e.stopPropagation()}
              className="relative w-full max-w-2xl overflow-hidden rounded-3xl bg-zinc-900 shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                aria-label="Close image preview"
                className="absolute top-3 right-3 z-10 rounded-full bg-black/50 p-2 text-white transition hover:bg-black/75"
              >
                <X className="h-4 w-4" strokeWidth={1.5} />
              </button>
              <div className="relative h-80 w-full sm:h-[440px]">
                <Image
                  src={previewImage.previewUrl}
                  alt={previewImage.name}
                  fill
                  unoptimized
                  className="object-contain"
                />
              </div>
              <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-xs text-zinc-200">
                <span className="truncate font-medium">{previewImage.name}</span>
                <span className="text-zinc-400">
                  {previewImage.sizeLabel ?? "Campus Snap"}
                </span>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Voice & Video Call Overlay */}
      <AnimatePresence>
        {activeCall && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/85 p-4 backdrop-blur-xl"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.94, y: 18 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="relative flex w-full max-w-md flex-col justify-between overflow-hidden rounded-[2rem] border border-white/15 bg-gradient-to-b from-zinc-900 via-zinc-950 to-black p-6 text-white shadow-2xl"
            >
              {/* Ambient Maroon Glow */}
              <div className="pointer-events-none absolute -top-24 left-1/2 h-56 w-56 -translate-x-1/2 rounded-full bg-[#7B1113]/40 blur-3xl" />

              {/* Top Status Bar */}
              <div className="relative z-10 flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[11px] font-medium text-zinc-200">
                  {activeCall.kind === "video" ? (
                    <Video className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.5} />
                  ) : (
                    <Phone className="h-3.5 w-3.5 text-emerald-400" strokeWidth={1.5} />
                  )}
                  {activeCall.kind === "video" ? "HAU Video Call" : "HAU Voice Call"}
                </span>

                <span
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium tabular-nums",
                    callPhase === "connected"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "bg-amber-500/20 text-amber-200"
                  )}
                >
                  <span
                    className={cn(
                      "h-1.5 w-1.5 rounded-full",
                      callPhase === "connected"
                        ? "animate-pulse bg-emerald-400"
                        : "animate-ping bg-amber-300"
                    )}
                  />
                  {callPhase === "connected"
                    ? formatDuration(callSeconds)
                    : "Calling..."}
                </span>
              </div>

              {/* Center Call Stage */}
              <div className="relative z-10 my-8 flex flex-col items-center text-center">
                {activeCall.kind === "video" && callPhase === "connected" ? (
                  <div className="relative mb-5 flex h-56 w-full items-center justify-center overflow-hidden rounded-3xl border border-white/15 bg-gradient-to-br from-[#7B1113]/50 via-zinc-800 to-zinc-900">
                    <div className="flex flex-col items-center gap-2">
                      <Image
                        src={activeCall.participantAvatar}
                        alt={activeCall.participantName}
                        width={84}
                        height={84}
                        unoptimized
                        className="h-20 w-20 rounded-full border-2 border-white/30 object-cover shadow-lg"
                      />
                      <span className="rounded-full bg-black/45 px-2.5 py-0.5 text-[11px] text-zinc-200">
                        HD Campus Stream
                      </span>
                    </div>

                    {/* Self-view Picture-in-Picture */}
                    <div className="absolute right-3 bottom-3 flex h-20 w-16 flex-col items-center justify-center overflow-hidden rounded-2xl border border-white/25 bg-zinc-900/90 shadow-lg">
                      {cameraOff ? (
                        <VideoOff
                          className="h-4 w-4 text-zinc-400"
                          strokeWidth={1.5}
                        />
                      ) : (
                        <Image
                          src={currentUser.avatarUrl}
                          alt="Your camera"
                          width={64}
                          height={80}
                          unoptimized
                          className="h-full w-full object-cover"
                        />
                      )}
                      <span className="absolute bottom-1 rounded bg-black/60 px-1 text-[9px] text-white">
                        You
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="relative mb-5 flex items-center justify-center">
                    <motion.span
                      animate={{
                        scale: [1, 1.22, 1],
                        opacity: [0.45, 0.12, 0.45],
                      }}
                      transition={{
                        duration: 2.2,
                        repeat: Infinity,
                        ease: "easeInOut",
                      }}
                      className="absolute h-32 w-32 rounded-full bg-[#7B1113]/50"
                    />
                    <Image
                      src={activeCall.participantAvatar}
                      alt={activeCall.participantName}
                      width={104}
                      height={104}
                      unoptimized
                      className="relative h-24 w-24 rounded-full border-2 border-white/25 object-cover shadow-xl"
                    />
                  </div>
                )}

                <h3 className="text-xl font-bold tracking-tight text-white">
                  {activeCall.participantName}
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {activeCall.participantHandle} • {activeCall.participantCollege}
                </p>
                <p className="mt-2 text-xs font-medium text-zinc-300">
                  {callPhase === "calling"
                    ? "Ringing verified HAU peer..."
                    : micMuted
                      ? "Connected • Microphone muted"
                      : "Connected • Encrypted peer audio"}
                </p>
              </div>

              {/* Call Controls */}
              <div className="relative z-10 flex items-center justify-center gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("tap");
                    setMicMuted((prev) => !prev);
                  }}
                  aria-label={micMuted ? "Unmute microphone" : "Mute microphone"}
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full border transition active:scale-95",
                    micMuted
                      ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                      : "border-white/15 bg-white/10 text-white hover:bg-white/20"
                  )}
                >
                  {micMuted ? (
                    <MicOff className="h-5 w-5" strokeWidth={1.5} />
                  ) : (
                    <Mic className="h-5 w-5" strokeWidth={1.5} />
                  )}
                </button>

                {activeCall.kind === "video" && (
                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setCameraOff((prev) => !prev);
                    }}
                    aria-label={cameraOff ? "Turn camera on" : "Turn camera off"}
                    className={cn(
                      "flex h-12 w-12 items-center justify-center rounded-full border transition active:scale-95",
                      cameraOff
                        ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                        : "border-white/15 bg-white/10 text-white hover:bg-white/20"
                    )}
                  >
                    {cameraOff ? (
                      <VideoOff className="h-5 w-5" strokeWidth={1.5} />
                    ) : (
                      <Video className="h-5 w-5" strokeWidth={1.5} />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("tap");
                    setSpeakerOn((prev) => !prev);
                  }}
                  aria-label={speakerOn ? "Mute speaker" : "Enable speaker"}
                  className={cn(
                    "flex h-12 w-12 items-center justify-center rounded-full border transition active:scale-95",
                    !speakerOn
                      ? "border-amber-400/50 bg-amber-500/20 text-amber-200"
                      : "border-white/15 bg-white/10 text-white hover:bg-white/20"
                  )}
                >
                  {speakerOn ? (
                    <Volume2 className="h-5 w-5" strokeWidth={1.5} />
                  ) : (
                    <VolumeX className="h-5 w-5" strokeWidth={1.5} />
                  )}
                </button>

                <button
                  type="button"
                  onClick={endCall}
                  aria-label="End call"
                  className="flex h-12 w-14 items-center justify-center rounded-full bg-rose-600 text-white shadow-lg transition hover:bg-rose-500 active:scale-95"
                >
                  <PhoneOff className="h-5 w-5" strokeWidth={1.5} />
                </button>
              </div>

              {callPhase === "connected" && (
                <div className="relative z-10 mt-4 flex items-center justify-center gap-1.5 text-[11px] text-emerald-300/90">
                  <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>HAUmeyt Verified Session Audio</span>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      {/* Your Campus Note Modal */}
      <AnimatePresence>
        {noteModalOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setNoteModalOpen(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <motion.form
              role="dialog"
              aria-modal="true"
              aria-labelledby="campus-note-modal-title"
              onSubmit={(e) => {
                e.preventDefault();
                playAsmrSfx("select");
                setMyNote(noteDraft.trim().slice(0, 60));
                setNoteModalOpen(false);
              }}
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.96, y: 12 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-5 shadow-2xl"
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
                  onClick={() => setNoteModalOpen(false)}
                  aria-label="Close note dialog"
                  className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                >
                  <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>

              <p className="mt-1 text-xs text-zinc-600">
                Share a quick status note with classmates in your inbox.
              </p>

              <input
                type="text"
                maxLength={60}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                placeholder="e.g. Studying at Library 3F..."
                aria-label="Campus note text"
                className="mt-3 min-h-[44px] w-full rounded-2xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-base text-zinc-950 placeholder:text-zinc-500 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
              />

              <div className="mt-4 flex items-center justify-end gap-2">
                {myNote && (
                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setMyNote("");
                      setNoteDraft("");
                      setNoteModalOpen(false);
                    }}
                    className="min-h-[44px] cursor-pointer rounded-full border border-zinc-300 px-4 py-2 text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="submit"
                  className="min-h-[44px] cursor-pointer rounded-full bg-[#7B1113] px-5 py-2 text-xs font-semibold text-white hover:bg-[#610d0f]"
                >
                  Share Note
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
