"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Bookmark,
  Camera,
  EyeOff,
  Heart,
  Loader2,
  MapPin,
  Maximize2,
  MessageCircle,
  Repeat2,
  Send,
  ShieldCheck,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { SkeletonBlock } from "@/components/SkeletonReveal";
import { DEMO_USER_PROFILE } from "@/lib/db";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import {
  cn,
  getStoredProfile,
  playAsmrSfx,
  profileHrefFromHandle,
  subscribeStoredProfile,
  tokenizeHashtagText,
} from "@/lib/utils";
import type { FeedPost, PostReply } from "@/types";

export interface MediaLightboxMeta {
  postId?: string;
  authorName?: string;
  authorHandle?: string;
  authorAvatar?: string;
  authorCollege?: string;
  createdAt?: string;
  campusSpot?: string;
  caption?: string;
  postHref?: string;
  isAnonymous?: boolean;
  initialLikes?: number;
  initialLikedByMe?: boolean;
  initialReposts?: number;
  initialRepostedByMe?: boolean;
  initialBookmarked?: boolean;
  initialRepliesCount?: number;
}

export interface MediaLightboxProps {
  open: boolean;
  onClose: () => void;
  mode: "image" | "video" | "snap";
  mediaUrl?: string;
  alt?: string;
  initialVideoTimeSec?: number;
  snapGradient?: string;
  snapLabel?: string;
  meta?: MediaLightboxMeta;
}

export function MediaLightbox({
  open,
  onClose,
  mode,
  mediaUrl,
  alt = "Campus media",
  initialVideoTimeSec = 0,
  snapGradient = "from-[#7B1113] via-rose-800 to-amber-700",
  snapLabel,
  meta,
}: MediaLightboxProps) {
  const prefersReducedMotion = useReducedMotion();
  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const viewerProfile = storedProfile ?? DEMO_USER_PROFILE;

  const [zoomed, setZoomed] = useState(false);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [threadPost, setThreadPost] = useState<FeedPost | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [commentText, setCommentText] = useState("");
  const [submittingComment, setSubmittingComment] = useState(false);
  const [replyingTo, setReplyingTo] = useState<{
    parentReplyId: string;
    handle: string;
  } | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const commentInputRef = useRef<HTMLInputElement | null>(null);
  const commentsEndRef = useRef<HTMLDivElement | null>(null);

  const postId = meta?.postId;
  const isAnon = Boolean(threadPost?.isAnonymous ?? meta?.isAnonymous);
  const displayTitle =
    (threadPost?.authorName ?? meta?.authorName)
      ? isAnon
        ? "Anonymous Angelite"
        : (threadPost?.authorName ?? meta?.authorName ?? "")
      : mode === "video"
        ? "Video"
        : mode === "snap"
          ? "Campus Snap"
          : "Photo";
  const displayHandle = isAnon
    ? undefined
    : (threadPost?.authorHandle ?? meta?.authorHandle);
  const displayAvatar = threadPost?.authorAvatar ?? meta?.authorAvatar;
  const displayCollege = threadPost?.authorCollege ?? meta?.authorCollege;
  const displayCreatedAt = threadPost?.createdAt ?? meta?.createdAt;
  const displaySpot = threadPost?.campusSpot ?? meta?.campusSpot;
  const displayCaption = threadPost?.content ?? meta?.caption ?? "";

  const subtitleParts: string[] = [];
  if (displayCollege && !isAnon) subtitleParts.push(displayCollege);
  if (displayCreatedAt) subtitleParts.push(displayCreatedAt);
  if (displaySpot) subtitleParts.push(displaySpot);
  const subtitle = subtitleParts.join(" · ");

  const likesCount = threadPost?.likes ?? meta?.initialLikes ?? 0;
  const likedByMe = Boolean(threadPost?.likedByMe ?? meta?.initialLikedByMe);
  const repostsCount = threadPost?.reposts ?? meta?.initialReposts ?? 0;
  const repostedByMe = Boolean(
    threadPost?.repostedByMe ?? meta?.initialRepostedByMe
  );
  const bookmarked = Boolean(
    threadPost?.bookmarked ?? meta?.initialBookmarked
  );
  const replies: PostReply[] = threadPost?.replies ?? [];
  const repliesCount = threadPost
    ? threadPost.replies.length
    : (meta?.initialRepliesCount ?? 0);

  // Lock body scroll and close on Escape
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    const activeVideo = videoRef.current;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", handleKeyDown);
      if (activeVideo) {
        activeVideo.pause();
      }
      setZoomed(false);
      setLoadedUrl(null);
      setReplyingTo(null);
      setCommentText("");
      setActionError(null);
    };
  }, [onClose, open]);

  // Fetch live post engagement & comments for the desktop right sidebar
  useEffect(() => {
    if (!open || !postId) return;
    let cancelled = false;

    async function loadPostThread() {
      setThreadLoading(true);
      try {
        const res = await fetch(`/api/posts/${encodeURIComponent(postId!)}`, {
          cache: "no-store",
        });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          post?: FeedPost;
        };
        if (!cancelled && data.ok && data.post) {
          setThreadPost(data.post);
        }
      } catch {
        // Keep fallback metadata cleanly on transient network issues.
      } finally {
        if (!cancelled) {
          setThreadLoading(false);
        }
      }
    }

    void loadPostThread();
    return () => {
      cancelled = true;
      setThreadPost(null);
      setThreadLoading(false);
    };
  }, [open, postId]);

  useEffect(() => {
    if (!actionError) return;
    const timer = window.setTimeout(() => setActionError(null), 4500);
    return () => window.clearTimeout(timer);
  }, [actionError]);

  async function handleToggleLike() {
    if (!postId) return;
    playAsmrSfx("tap");
    setActionError(null);

    const prevPost = threadPost;
    const nextLiked = !likedByMe;
    const nextLikes = Math.max(0, likesCount + (nextLiked ? 1 : -1));
    if (threadPost) {
      setThreadPost({ ...threadPost, likedByMe: nextLiked, likes: nextLikes });
    }

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/like`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        liked?: boolean;
        likes?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (prevPost) setThreadPost(prevPost);
        setActionError(data.error ?? "Unable to update like.");
        return;
      }
      setThreadPost((current) =>
        current
          ? {
              ...current,
              likedByMe: Boolean(data.liked),
              likes: typeof data.likes === "number" ? data.likes : current.likes,
            }
          : current
      );
    } catch {
      if (prevPost) setThreadPost(prevPost);
      setActionError("Network error while updating like.");
    }
  }

  async function handleToggleRepost() {
    if (!postId) return;
    playAsmrSfx("tap");
    setActionError(null);

    const prevPost = threadPost;
    const nextReposted = !repostedByMe;
    const nextReposts = Math.max(0, repostsCount + (nextReposted ? 1 : -1));
    if (threadPost) {
      setThreadPost({
        ...threadPost,
        repostedByMe: nextReposted,
        reposts: nextReposts,
      });
    }

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/repost`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        reposted?: boolean;
        reposts?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (prevPost) setThreadPost(prevPost);
        setActionError(data.error ?? "Unable to update repost.");
        return;
      }
      setThreadPost((current) =>
        current
          ? {
              ...current,
              repostedByMe: Boolean(data.reposted),
              reposts:
                typeof data.reposts === "number"
                  ? data.reposts
                  : current.reposts,
            }
          : current
      );
    } catch {
      if (prevPost) setThreadPost(prevPost);
      setActionError("Network error while updating repost.");
    }
  }

  async function handleToggleBookmark() {
    if (!postId) return;
    playAsmrSfx("tap");
    setActionError(null);

    const prevPost = threadPost;
    const nextBookmarked = !bookmarked;
    if (threadPost) {
      setThreadPost({ ...threadPost, bookmarked: nextBookmarked });
    }

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/bookmark`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        bookmarked?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (prevPost) setThreadPost(prevPost);
        setActionError(data.error ?? "Unable to update bookmark.");
        return;
      }
      setThreadPost((current) =>
        current
          ? { ...current, bookmarked: Boolean(data.bookmarked) }
          : current
      );
    } catch {
      if (prevPost) setThreadPost(prevPost);
      setActionError("Network error while saving post.");
    }
  }

  async function handleToggleReplyLike(replyId: string) {
    if (!postId) return;
    playAsmrSfx("tap");
    setActionError(null);

    const prevPost = threadPost;
    if (threadPost) {
      setThreadPost({
        ...threadPost,
        replies: threadPost.replies.map((reply) => {
          if (reply.id !== replyId) return reply;
          const nextLiked = !reply.likedByMe;
          return {
            ...reply,
            likedByMe: nextLiked,
            likes: Math.max(0, reply.likes + (nextLiked ? 1 : -1)),
          };
        }),
      });
    }

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/replies/${encodeURIComponent(replyId)}/like`,
        { method: "POST" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        liked?: boolean;
        likes?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        if (prevPost) setThreadPost(prevPost);
        setActionError(data.error ?? "Unable to like comment.");
        return;
      }
      setThreadPost((current) =>
        current
          ? {
              ...current,
              replies: current.replies.map((reply) =>
                reply.id === replyId
                  ? {
                      ...reply,
                      likedByMe: Boolean(data.liked),
                      likes:
                        typeof data.likes === "number"
                          ? data.likes
                          : reply.likes,
                    }
                  : reply
              ),
            }
          : current
      );
    } catch {
      if (prevPost) setThreadPost(prevPost);
      setActionError("Network error while liking comment.");
    }
  }

  async function handleSubmitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = commentText.trim();
    if (!postId || !trimmed || submittingComment) return;

    setSubmittingComment(true);
    setActionError(null);
    playAsmrSfx("click");

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/replies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: trimmed,
            parentReplyId: replyingTo?.parentReplyId,
            replyToHandle: replyingTo?.handle,
            authorName: `${viewerProfile.firstName} ${viewerProfile.lastName}`,
            authorHandle: viewerProfile.handle,
            authorCollege: viewerProfile.college,
            authorAvatar: viewerProfile.avatarUrl,
          }),
        }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        reply?: PostReply;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.reply) {
        setActionError(data.error ?? "Unable to post comment.");
        return;
      }

      const newReply = data.reply;
      setThreadPost((current) =>
        current
          ? { ...current, replies: [...current.replies, newReply] }
          : current
      );
      setCommentText("");
      setReplyingTo(null);
      playAsmrSfx("select");
      window.requestAnimationFrame(() => {
        commentsEndRef.current?.scrollIntoView({ behavior: "smooth" });
      });
    } catch {
      setActionError("Network error while posting comment.");
    } finally {
      setSubmittingComment(false);
    }
  }

  if (typeof document === "undefined") {
    return null;
  }

  const imageLoaded = Boolean(mediaUrl && loadedUrl === mediaUrl);
  const authorHref = displayHandle ? profileHrefFromHandle(displayHandle) : null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={
            mode === "video"
              ? "Video viewer"
              : mode === "snap"
                ? "Campus Snap viewer"
                : "Photo viewer"
          }
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[85] flex flex-col bg-black/95 text-white backdrop-blur-sm lg:flex-row"
        >
          {/* Left Pane: Full Dark Media Stage */}
          <div className="relative flex min-h-0 flex-1 flex-col bg-black">
            {/* Mobile Header */}
            <div
              onClick={(event) => event.stopPropagation()}
              className="relative z-10 flex shrink-0 items-center justify-between gap-3 bg-gradient-to-b from-black/85 to-transparent px-3 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 sm:px-5 lg:hidden"
            >
              <div className="flex min-w-0 items-center gap-3">
                {isAnon ? (
                  <span
                    aria-hidden="true"
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
                  >
                    <EyeOff className="h-5 w-5" strokeWidth={1.5} />
                  </span>
                ) : displayAvatar ? (
                  <Image
                    src={displayAvatar}
                    alt=""
                    aria-hidden="true"
                    width={40}
                    height={40}
                    unoptimized={shouldUnoptimizeImage(displayAvatar)}
                    className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-white/25"
                  />
                ) : null}

                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-white">
                    {displayTitle}
                  </p>
                  {subtitle && (
                    <p className="truncate text-xs text-zinc-300">{subtitle}</p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {mode === "image" && (
                  <button
                    type="button"
                    aria-pressed={zoomed}
                    aria-label={zoomed ? "Zoom out photo" : "Zoom in photo"}
                    onClick={() => {
                      playAsmrSfx("tap");
                      setZoomed((prev) => !prev);
                    }}
                    className="flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    {zoomed ? (
                      <ZoomOut
                        aria-hidden="true"
                        className="h-5 w-5"
                        strokeWidth={1.6}
                      />
                    ) : (
                      <ZoomIn
                        aria-hidden="true"
                        className="h-5 w-5"
                        strokeWidth={1.6}
                      />
                    )}
                  </button>
                )}

                <button
                  type="button"
                  aria-label="Close media viewer"
                  onClick={() => {
                    playAsmrSfx("tap");
                    onClose();
                  }}
                  className="flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-white/12 text-white transition hover:bg-white/22 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
                </button>
              </div>
            </div>

            {/* Desktop Overlay Controls (Close top-left, Zoom top-right) */}
            <div className="pointer-events-none hidden lg:flex lg:items-center lg:justify-between lg:px-4 lg:pt-4 lg:absolute lg:inset-x-0 lg:top-0 lg:z-20">
              <button
                type="button"
                aria-label="Close media viewer"
                onClick={(event) => {
                  event.stopPropagation();
                  playAsmrSfx("tap");
                  onClose();
                }}
                className="pointer-events-auto flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
              </button>

              {mode === "image" && (
                <button
                  type="button"
                  aria-pressed={zoomed}
                  aria-label={zoomed ? "Zoom out photo" : "Zoom in photo"}
                  onClick={(event) => {
                    event.stopPropagation();
                    playAsmrSfx("tap");
                    setZoomed((prev) => !prev);
                  }}
                  className="pointer-events-auto flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-white/15 text-white backdrop-blur-xs transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {zoomed ? (
                    <ZoomOut
                      aria-hidden="true"
                      className="h-5 w-5"
                      strokeWidth={1.6}
                    />
                  ) : (
                    <ZoomIn
                      aria-hidden="true"
                      className="h-5 w-5"
                      strokeWidth={1.6}
                    />
                  )}
                </button>
              )}
            </div>

            {/* Center Media Stage */}
            <div
              onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
              }}
              className={cn(
                "no-scrollbar relative flex min-h-0 flex-1 p-3 sm:p-6 lg:p-10",
                mode === "image" && zoomed
                  ? "items-start justify-start overflow-auto"
                  : "items-center justify-center overflow-hidden"
              )}
            >
              {mode === "image" && mediaUrl && (
                <div
                  className={cn(
                    "relative flex items-center justify-center",
                    zoomed ? "m-auto min-w-max" : "h-full w-full max-w-5xl"
                  )}
                >
                  {!imageLoaded && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <Loader2
                        className="h-8 w-8 animate-spin text-white/80"
                        strokeWidth={1.6}
                      />
                    </div>
                  )}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mediaUrl}
                    alt={alt}
                    onLoad={() => setLoadedUrl(mediaUrl)}
                    onClick={(event) => {
                      event.stopPropagation();
                      playAsmrSfx("tap");
                      setZoomed((prev) => !prev);
                    }}
                    className={cn(
                      "select-none rounded-lg transition-opacity duration-200",
                      imageLoaded ? "opacity-100" : "opacity-0",
                      zoomed
                        ? "h-auto w-[155vw] max-w-none cursor-zoom-out lg:w-[115vw]"
                        : "max-h-full max-w-full cursor-zoom-in object-contain lg:h-full lg:w-full"
                    )}
                  />
                </div>
              )}

              {mode === "video" && mediaUrl && (
                <motion.video
                  ref={videoRef}
                  src={mediaUrl}
                  controls
                  autoPlay
                  playsInline
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, scale: 0.97 }
                  }
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                  onClick={(event) => event.stopPropagation()}
                  onLoadedMetadata={(event) => {
                    if (
                      initialVideoTimeSec > 0 &&
                      Number.isFinite(event.currentTarget.duration) &&
                      initialVideoTimeSec < event.currentTarget.duration
                    ) {
                      event.currentTarget.currentTime = initialVideoTimeSec;
                    }
                  }}
                  className="max-h-full max-w-full rounded-xl bg-black object-contain shadow-2xl"
                />
              )}

              {mode === "snap" && (
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, scale: 0.96, y: 12 }
                  }
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, scale: 0.96, y: 8 }
                  }
                  transition={{
                    duration: prefersReducedMotion ? 0 : 0.22,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  onClick={(event) => event.stopPropagation()}
                  className={cn(
                    "relative flex min-h-[320px] w-full max-w-lg flex-col justify-between overflow-hidden rounded-3xl bg-gradient-to-br p-6 text-white shadow-2xl sm:min-h-[380px] sm:p-8",
                    snapGradient
                  )}
                >
                  <div className="editorial-grid-bg pointer-events-none absolute inset-0 opacity-30" />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/60 via-black/20 to-black/35" />

                  <div className="relative flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
                      <Camera
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-white"
                        strokeWidth={1.6}
                      />
                      HAU Campus Snap
                    </span>
                    {displaySpot && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-md">
                        <MapPin
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                          strokeWidth={1.6}
                        />
                        {displaySpot}
                      </span>
                    )}
                  </div>

                  <div className="relative space-y-2">
                    <p className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
                      {snapLabel || "Live around HAU"}
                    </p>
                    {displayCaption && (
                      <p className="no-scrollbar max-h-36 overflow-y-auto text-sm leading-relaxed text-white/95 sm:text-base">
                        {displayCaption}
                      </p>
                    )}
                    <p className="pt-1 text-xs font-medium text-white/90">
                      {displayTitle}
                      {displayCollege && !isAnon ? ` (${displayCollege})` : ""}
                    </p>
                  </div>
                </motion.div>
              )}
            </div>

            {/* Mobile Bottom Caption & Thread Link */}
            {mode !== "snap" && (displayCaption || meta?.postHref) && (
              <div
                onClick={(event) => event.stopPropagation()}
                className="relative z-10 flex shrink-0 flex-col gap-2 bg-gradient-to-t from-black/85 via-black/60 to-transparent px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:flex-row sm:items-end sm:justify-between sm:px-6 lg:hidden"
              >
                {displayCaption ? (
                  <p className="no-scrollbar max-h-28 flex-1 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed text-zinc-100">
                    {displayCaption}
                  </p>
                ) : (
                  <span className="flex-1" />
                )}

                {meta?.postHref && (
                  <Link
                    href={meta.postHref}
                    onClick={() => {
                      playAsmrSfx("tap");
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-white/15 px-4 text-xs font-semibold text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    View thread
                  </Link>
                )}
              </div>
            )}
          </div>

          {/* Right Pane (Desktop Only): Facebook-Style Post Details & Comments */}
          {postId && (
            <aside
              onClick={(event) => event.stopPropagation()}
              aria-label="Post details and comments"
              className="hidden shrink-0 flex-col border-l border-zinc-200 bg-white text-zinc-950 lg:flex lg:w-[390px] xl:w-[420px]"
            >
              {/* Author Header */}
              <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200/80 px-4 py-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  {isAnon ? (
                    <span
                      aria-hidden="true"
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white"
                    >
                      <EyeOff className="h-5 w-5" strokeWidth={1.5} />
                    </span>
                  ) : authorHref && displayAvatar ? (
                    <Link
                      href={authorHref}
                      onClick={onClose}
                      className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Image
                        src={displayAvatar}
                        alt={displayTitle}
                        width={40}
                        height={40}
                        unoptimized={shouldUnoptimizeImage(displayAvatar)}
                        className="h-10 w-10 rounded-full object-cover ring-1 ring-zinc-200"
                      />
                    </Link>
                  ) : displayAvatar ? (
                    <Image
                      src={displayAvatar}
                      alt={displayTitle}
                      width={40}
                      height={40}
                      unoptimized={shouldUnoptimizeImage(displayAvatar)}
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                    />
                  ) : null}

                  <div className="min-w-0">
                    <div className="flex items-center gap-1">
                      {authorHref ? (
                        <Link
                          href={authorHref}
                          onClick={onClose}
                          className="truncate text-sm font-bold text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          {displayTitle}
                        </Link>
                      ) : (
                        <span className="truncate text-sm font-bold text-zinc-950">
                          {displayTitle}
                        </span>
                      )}
                      {!isAnon && (
                        <ShieldCheck
                          aria-label="Verified HAU Student"
                          className="h-4 w-4 shrink-0 text-emerald-700"
                          strokeWidth={1.6}
                        />
                      )}
                    </div>
                    {subtitle && (
                      <p className="truncate text-xs text-zinc-600">
                        {subtitle}
                      </p>
                    )}
                  </div>
                </div>

                {meta?.postHref && (
                  <Link
                    href={meta.postHref}
                    onClick={() => {
                      playAsmrSfx("tap");
                      onClose();
                    }}
                    aria-label="Open full post thread"
                    title="Open full thread"
                    className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-zinc-100 text-zinc-800 transition hover:bg-zinc-200 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <ArrowUpRight
                      aria-hidden="true"
                      className="h-4.5 w-4.5"
                      strokeWidth={1.7}
                    />
                  </Link>
                )}
              </div>

              {/* Scrollable Caption, Stats, Actions & Comments */}
              <div className="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain">
                {/* Caption */}
                {displayCaption && (
                  <div className="px-4 pt-3.5 pb-2">
                    <p className="whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-900">
                      {tokenizeHashtagText(displayCaption, false).map(
                        (seg, segIdx) =>
                          seg.type === "hashtag" ? (
                            <span
                              key={`lb-tag-${segIdx}`}
                              className="font-medium text-[#B91C1C]"
                            >
                              {seg.value}
                            </span>
                          ) : (
                            seg.value
                          )
                      )}
                    </p>
                  </div>
                )}

                {/* Live Engagement Counts Row */}
                <div className="flex items-center justify-between px-4 py-2.5 text-xs font-medium text-zinc-600 tabular-nums">
                  <span>
                    {likesCount} {likesCount === 1 ? "like" : "likes"}
                  </span>
                  <div className="flex items-center gap-3">
                    <span>
                      {repliesCount}{" "}
                      {repliesCount === 1 ? "comment" : "comments"}
                    </span>
                    <span>
                      {repostsCount}{" "}
                      {repostsCount === 1 ? "repost" : "reposts"}
                    </span>
                  </div>
                </div>

                {/* 4-Column Action Bar */}
                <div className="grid grid-cols-4 border-y border-zinc-200 px-2 py-1">
                  <button
                    type="button"
                    aria-pressed={likedByMe}
                    onClick={() => void handleToggleLike()}
                    className={cn(
                      "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                      likedByMe ? "text-rose-700" : "text-zinc-700"
                    )}
                  >
                    <Heart
                      aria-hidden="true"
                      className={cn("h-4 w-4", likedByMe && "fill-rose-600 text-rose-600")}
                      strokeWidth={1.6}
                    />
                    <span>Like</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("tap");
                      commentInputRef.current?.focus();
                    }}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]"
                  >
                    <MessageCircle
                      aria-hidden="true"
                      className="h-4 w-4"
                      strokeWidth={1.6}
                    />
                    <span>Comment</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={repostedByMe}
                    onClick={() => void handleToggleRepost()}
                    className={cn(
                      "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                      repostedByMe ? "text-emerald-800" : "text-zinc-700"
                    )}
                  >
                    <Repeat2
                      aria-hidden="true"
                      className="h-4 w-4"
                      strokeWidth={1.6}
                    />
                    <span>Repost</span>
                  </button>

                  <button
                    type="button"
                    aria-pressed={bookmarked}
                    onClick={() => void handleToggleBookmark()}
                    className={cn(
                      "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-xl text-xs font-semibold transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                      bookmarked ? "text-[#7B1113]" : "text-zinc-700"
                    )}
                  >
                    <Bookmark
                      aria-hidden="true"
                      className={cn(
                        "h-4 w-4",
                        bookmarked && "fill-[#7B1113] text-[#7B1113]"
                      )}
                      strokeWidth={1.6}
                    />
                    <span>{bookmarked ? "Saved" : "Save"}</span>
                  </button>
                </div>

                {/* Comments List */}
                <div className="space-y-3 px-4 py-4">
                  {threadLoading && !threadPost ? (
                    <div className="space-y-3" aria-label="Loading comments">
                      {[0, 1, 2].map((idx) => (
                        <div key={idx} className="flex items-start gap-2.5">
                          <SkeletonBlock className="h-8 w-8 shrink-0 rounded-full" />
                          <div className="flex-1 space-y-1.5">
                            <SkeletonBlock className="h-14 w-full rounded-2xl" />
                            <SkeletonBlock className="h-3 w-20 rounded-full" />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : replies.length === 0 ? (
                    <p className="py-10 text-center text-xs font-medium text-zinc-600">
                      No comments yet. Start the conversation.
                    </p>
                  ) : (
                    replies.map((reply) => {
                      const replyProfileHref = profileHrefFromHandle(
                        reply.handle
                      );
                      return (
                        <div
                          key={reply.id}
                          className={cn(
                            "flex items-start gap-2.5",
                            reply.parentReplyId && "ml-7"
                          )}
                        >
                          <Link
                            href={replyProfileHref}
                            onClick={onClose}
                            className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                          >
                            <Image
                              src={reply.avatarUrl}
                              alt={reply.authorName}
                              width={32}
                              height={32}
                              unoptimized={shouldUnoptimizeImage(reply.avatarUrl)}
                              className="h-8 w-8 rounded-full object-cover ring-1 ring-zinc-200"
                            />
                          </Link>

                          <div className="min-w-0 flex-1">
                            <div className="rounded-2xl bg-zinc-100 px-3.5 py-2.5">
                              <Link
                                href={replyProfileHref}
                                onClick={onClose}
                                className="text-xs font-bold text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                              >
                                {reply.authorName}
                              </Link>
                              <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-snug text-zinc-900">
                                {reply.replyToHandle && (
                                  <span className="mr-1 font-semibold text-[#7B1113]">
                                    {reply.replyToHandle.startsWith("@")
                                      ? reply.replyToHandle
                                      : `@${reply.replyToHandle}`}
                                  </span>
                                )}
                                {reply.text}
                              </p>
                            </div>

                            <div className="mt-1 flex items-center gap-3 px-2 text-[11px] font-semibold text-zinc-600">
                              <span>{reply.createdAt}</span>
                              <button
                                type="button"
                                aria-pressed={Boolean(reply.likedByMe)}
                                onClick={() => void handleToggleReplyLike(reply.id)}
                                className={cn(
                                  "cursor-pointer transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                                  reply.likedByMe && "text-rose-700"
                                )}
                              >
                                {reply.likes > 0
                                  ? `Like (${reply.likes})`
                                  : "Like"}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  playAsmrSfx("tap");
                                  setReplyingTo({
                                    parentReplyId:
                                      reply.parentReplyId ?? reply.id,
                                    handle: reply.handle,
                                  });
                                  commentInputRef.current?.focus();
                                }}
                                className="cursor-pointer transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                              >
                                Reply
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={commentsEndRef} />
                </div>
              </div>

              {/* Sticky Bottom Comment Composer */}
              <div className="shrink-0 border-t border-zinc-200 bg-white px-4 py-3">
                <AnimatePresence>
                  {actionError && (
                    <motion.p
                      role="alert"
                      initial={
                        prefersReducedMotion
                          ? { opacity: 1 }
                          : { opacity: 0, y: 4 }
                      }
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      className="mb-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
                    >
                      {actionError}
                    </motion.p>
                  )}
                </AnimatePresence>

                {replyingTo && (
                  <div className="mb-2 flex items-center justify-between gap-2 rounded-xl bg-zinc-100 px-3 py-1.5 text-xs text-zinc-800">
                    <span className="truncate">
                      Replying to{" "}
                      <strong className="text-[#7B1113]">
                        {replyingTo.handle.startsWith("@")
                          ? replyingTo.handle
                          : `@${replyingTo.handle}`}
                      </strong>
                    </span>
                    <button
                      type="button"
                      aria-label="Cancel reply"
                      onClick={() => setReplyingTo(null)}
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-zinc-700 hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                    >
                      <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                )}

                <form
                  onSubmit={(event) => void handleSubmitComment(event)}
                  className="flex items-center gap-2"
                >
                  <Image
                    src={viewerProfile.avatarUrl}
                    alt=""
                    aria-hidden="true"
                    width={36}
                    height={36}
                    unoptimized={shouldUnoptimizeImage(viewerProfile.avatarUrl)}
                    className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                  />
                  <input
                    ref={commentInputRef}
                    type="text"
                    value={commentText}
                    onChange={(event) => setCommentText(event.target.value)}
                    placeholder="Write a comment..."
                    aria-label="Write a comment"
                    maxLength={500}
                    className="min-h-[44px] min-w-0 flex-1 rounded-full border border-transparent bg-zinc-100 px-4 text-sm text-zinc-950 placeholder:text-zinc-600 outline-none transition focus:border-[#7B1113]/40 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  />
                  <button
                    type="submit"
                    disabled={!commentText.trim() || submittingComment}
                    aria-label="Post comment"
                    aria-busy={submittingComment}
                    className="flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-[#7B1113] text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {submittingComment ? (
                      <Loader2
                        aria-hidden="true"
                        className="h-4 w-4 animate-spin"
                        strokeWidth={1.75}
                      />
                    ) : (
                      <Send
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.75}
                      />
                    )}
                  </button>
                </form>
              </div>
            </aside>
          )}
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}

export interface CampusSnapCardProps {
  gradient: string;
  label?: string;
  campusSpot?: string;
  authorLabel: string;
  compact?: boolean;
  className?: string;
  lightboxMeta?: MediaLightboxMeta;
}

export function CampusSnapCard({
  gradient,
  label = "Live around HAU",
  campusSpot,
  authorLabel,
  compact = false,
  className,
  lightboxMeta,
}: CampusSnapCardProps) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          playAsmrSfx("tap");
          setOpen(true);
        }}
        aria-label={`View Campus Snap up close: ${label}`}
        className={cn(
          "group relative block w-full cursor-pointer overflow-hidden rounded-2xl bg-gradient-to-br text-left text-white shadow-inner transition hover:brightness-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
          gradient,
          compact ? "p-4" : "p-4 sm:p-5",
          className
        )}
      >
        <div className="editorial-grid-bg pointer-events-none absolute inset-0 opacity-30" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/25 to-black/35" />

        <div
          className={cn(
            "relative flex flex-col justify-between gap-4",
            compact ? "min-h-[112px]" : "min-h-[140px] sm:min-h-[168px]"
          )}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
              <Camera
                aria-hidden="true"
                className="h-3 w-3 text-white"
                strokeWidth={1.5}
              />
              HAU Campus Snap
            </span>
            <div className="flex items-center gap-1.5">
              {campusSpot && (
                <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                  <MapPin
                    aria-hidden="true"
                    className="h-3 w-3"
                    strokeWidth={1.5}
                  />
                  {campusSpot}
                </span>
              )}
              <span
                aria-hidden="true"
                className="flex h-7 w-7 items-center justify-center rounded-full bg-black/45 text-white opacity-80 backdrop-blur-md transition group-hover:opacity-100"
              >
                <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.6} />
              </span>
            </div>
          </div>

          <div>
            <p
              className={cn(
                "font-bold tracking-tight text-white",
                compact ? "text-sm sm:text-base" : "text-base sm:text-lg"
              )}
            >
              {label}
            </p>
            <p className="mt-0.5 text-xs text-white/95">{authorLabel}</p>
          </div>
        </div>
      </button>

      <MediaLightbox
        open={open}
        onClose={() => setOpen(false)}
        mode="snap"
        snapGradient={gradient}
        snapLabel={label}
        meta={lightboxMeta}
      />
    </>
  );
}
