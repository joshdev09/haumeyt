"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Bookmark,
  Camera,
  EyeOff,
  Heart,
  Lock,
  MapPin,
  MessageCircle,
  Repeat2,
  Send,
  Share2,
  ShieldCheck,
  X,
} from "lucide-react";
import { CreatePostModal } from "@/components/CreatePostModal";
import { PostMediaViewer } from "@/components/PostMediaViewer";
import {
  PostOwnerMenu,
  PostVisibilityBadge,
} from "@/components/PostOwnerMenu";
import { SharePostModal } from "@/components/SharePostModal";
import { SkeletonBlock, SkeletonReveal } from "@/components/SkeletonReveal";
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
import type {
  FeedPost,
  FreedomWallCategory,
  PostReply,
  PostVisibility,
} from "@/types";

const FREEDOM_CATEGORY_META: Record<
  FreedomWallCategory,
  { label: string; badgeClass: string }
> = {
  confession: {
    label: "Confession",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
  },
  rant: {
    label: "Rant",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  insight: {
    label: "Insight",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  lifestyle: {
    label: "Lifestyle",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
};

type ThreadLoadState = "loading" | "ready" | "not_found" | "forbidden" | "error";

interface ReplyTargetState {
  replyId: string;
  handle: string;
}

let nextOptimisticThreadReplySeq = 0;

function buildReplyThreads(replies: PostReply[]): {
  topLevel: PostReply[];
  childrenByParent: Map<string, PostReply[]>;
} {
  const topIds = new Set(
    replies.filter((r) => !r.parentReplyId).map((r) => r.id)
  );
  const childrenByParent = new Map<string, PostReply[]>();
  const topLevel: PostReply[] = [];

  for (const reply of replies) {
    if (reply.parentReplyId && topIds.has(reply.parentReplyId)) {
      const list = childrenByParent.get(reply.parentReplyId) ?? [];
      list.push(reply);
      childrenByParent.set(reply.parentReplyId, list);
    } else {
      topLevel.push(reply);
    }
  }

  return { topLevel, childrenByParent };
}

function ThreadReplyRow({
  reply,
  isNested,
  hasChildren,
  highlighted,
  onToggleLike,
  onStartReply,
}: {
  reply: PostReply;
  isNested: boolean;
  hasChildren: boolean;
  highlighted: boolean;
  onToggleLike: (replyId: string) => void;
  onStartReply: (reply: PostReply) => void;
}) {
  const replyLikes = reply.likes ?? 0;

  return (
    <div
      id={`reply-${reply.id}`}
      className={cn(
        "flex scroll-mt-28 gap-3 rounded-2xl px-2 py-2.5 transition-colors duration-300",
        highlighted && "bg-[#7B1113]/[0.06] ring-2 ring-[#7B1113]/50"
      )}
    >
      <div className="flex flex-col items-center">
        <Link
          href={profileHrefFromHandle(reply.handle)}
          onClick={() => playAsmrSfx("tap")}
          className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
        >
          <Image
            src={reply.avatarUrl}
            alt={reply.authorName}
            width={isNested ? 32 : 38}
            height={isNested ? 32 : 38}
            unoptimized={shouldUnoptimizeImage(reply.avatarUrl)}
            className={cn(
              "rounded-full object-cover ring-1 ring-zinc-200",
              isNested ? "h-8 w-8" : "h-9 w-9"
            )}
          />
        </Link>
        {hasChildren && (
          <div
            aria-hidden="true"
            className="mt-2 w-0.5 flex-1 rounded-full bg-zinc-200"
          />
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
          <Link
            href={profileHrefFromHandle(reply.handle)}
            onClick={() => playAsmrSfx("tap")}
            className="text-sm font-semibold text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            {reply.authorName}
          </Link>
          <span className="text-xs text-zinc-600">
            <Link
              href={profileHrefFromHandle(reply.handle)}
              onClick={() => playAsmrSfx("tap")}
              className="hover:text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
            >
              {reply.handle}
            </Link>{" "}
            · {reply.createdAt}
          </span>
        </div>

        {reply.replyToHandle && (
          <p className="mt-0.5 text-xs font-medium text-zinc-600">
            Replying to {reply.replyToHandle}
          </p>
        )}

        <p className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-relaxed text-zinc-900">
          {tokenizeHashtagText(reply.text, false).map((seg, idx) =>
            seg.type === "hashtag" ? (
              <span
                key={`${reply.id}-tag-${idx}`}
                className="font-medium text-[#B91C1C]"
              >
                {seg.value}
              </span>
            ) : (
              seg.value
            )
          )}
        </p>

        <div className="mt-1.5 flex items-center gap-2">
          <button
            type="button"
            aria-pressed={Boolean(reply.likedByMe)}
            aria-label={`${reply.likedByMe ? "Unlike" : "Like"} ${reply.authorName}'s comment (${replyLikes} likes)`}
            onClick={() => onToggleLike(reply.id)}
            className={cn(
              "inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
              reply.likedByMe
                ? "bg-rose-50 text-rose-700"
                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
            )}
          >
            <Heart
              aria-hidden="true"
              className={cn(
                "h-4 w-4",
                reply.likedByMe && "fill-current"
              )}
              strokeWidth={1.5}
            />
            <span className="tabular-nums">{replyLikes}</span>
          </button>

          <button
            type="button"
            onClick={() => onStartReply(reply)}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            <MessageCircle
              aria-hidden="true"
              className="h-4 w-4"
              strokeWidth={1.5}
            />
            <span>Reply</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export function PostThreadExperience() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const currentUser = storedProfile ?? DEMO_USER_PROFILE;

  const postId = typeof params?.id === "string" ? params.id : "";
  const targetReplyId = searchParams.get("reply")?.trim() || null;

  const [loadState, setLoadState] = useState<ThreadLoadState>("loading");
  const [post, setPost] = useState<FeedPost | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const [replyDraft, setReplyDraft] = useState("");
  const [replyingTo, setReplyingTo] = useState<ReplyTargetState | null>(null);
  const [isSendingReply, setIsSendingReply] = useState(false);

  const [highlightedReplyId, setHighlightedReplyId] = useState<string | null>(
    null
  );
  const [editingPost, setEditingPost] = useState<FeedPost | null>(null);
  const [shareModalPost, setShareModalPost] = useState<FeedPost | null>(null);

  const highlightTimerRef = useRef<number | null>(null);
  const scrollTimerRef = useRef<number | null>(null);
  const replyInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
        highlightTimerRef.current = null;
      }
      if (scrollTimerRef.current !== null) {
        window.clearTimeout(scrollTimerRef.current);
        scrollTimerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!postId) {
      return;
    }

    let cancelled = false;
    async function loadThread() {
      setLoadState("loading");
      setErrorMessage(null);
      try {
        const res = await fetch(`/api/posts/${encodeURIComponent(postId)}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          post?: FeedPost;
          error?: string;
        };

        if (cancelled) return;

        if (res.status === 404) {
          setPost(null);
          setLoadState("not_found");
          return;
        }
        if (res.status === 403) {
          setPost(null);
          setLoadState("forbidden");
          return;
        }
        if (!res.ok || !data.ok || !data.post) {
          setPost(null);
          setErrorMessage(data.error ?? "Unable to load this thread.");
          setLoadState("error");
          return;
        }

        const loadedPost = data.post;
        setPost(loadedPost);
        setLoadState("ready");

        if (
          targetReplyId &&
          loadedPost.replies.some((r) => r.id === targetReplyId)
        ) {
          setHighlightedReplyId(targetReplyId);
          setLiveAnnouncement("Scrolled to your highlighted comment.");

          if (highlightTimerRef.current !== null) {
            window.clearTimeout(highlightTimerRef.current);
          }
          highlightTimerRef.current = window.setTimeout(() => {
            setHighlightedReplyId(null);
            highlightTimerRef.current = null;
          }, 4500);

          if (scrollTimerRef.current !== null) {
            window.clearTimeout(scrollTimerRef.current);
          }
          scrollTimerRef.current = window.setTimeout(() => {
            const el = document.getElementById(`reply-${targetReplyId}`);
            if (el) {
              el.scrollIntoView({
                behavior: prefersReducedMotion ? "auto" : "smooth",
                block: "center",
              });
            }
            scrollTimerRef.current = null;
          }, 180);
        }
      } catch {
        if (cancelled) return;
        setPost(null);
        setErrorMessage("Could not connect to load this thread.");
        setLoadState("error");
      }
    }

    void loadThread();
    return () => {
      cancelled = true;
    };
  }, [postId, prefersReducedMotion, targetReplyId]);

  const replyThreads = useMemo(
    () => (post ? buildReplyThreads(post.replies) : null),
    [post]
  );

  const handleBack = useCallback(() => {
    playAsmrSfx("tap");
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  }, [router]);

  const handleToggleLike = useCallback(async () => {
    if (!post) return;
    playAsmrSfx("tap");
    const prevLiked = Boolean(post.likedByMe);
    const prevLikes = post.likes;
    const nextLiked = !prevLiked;

    setPost((prev) =>
      prev
        ? {
            ...prev,
            likedByMe: nextLiked,
            likes: Math.max(0, prev.likes + (nextLiked ? 1 : -1)),
          }
        : prev
    );

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(post.id)}/like`,
        { method: "POST" }
      );
      if (!res.ok) throw new Error("Like failed");
      const data = (await res.json()) as {
        ok?: boolean;
        likedByMe?: boolean;
        likes?: number;
      };
      if (data.ok && typeof data.likes === "number") {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                likedByMe: Boolean(data.likedByMe),
                likes: data.likes!,
              }
            : prev
        );
      }
    } catch {
      setPost((prev) =>
        prev ? { ...prev, likedByMe: prevLiked, likes: prevLikes } : prev
      );
    }
  }, [post]);

  const handleToggleRepost = useCallback(async () => {
    if (!post) return;
    playAsmrSfx("tap");
    const prevReposted = Boolean(post.repostedByMe);
    const prevReposts = post.reposts;
    const nextReposted = !prevReposted;

    setPost((prev) =>
      prev
        ? {
            ...prev,
            repostedByMe: nextReposted,
            reposts: Math.max(0, prev.reposts + (nextReposted ? 1 : -1)),
          }
        : prev
    );

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(post.id)}/repost`,
        { method: "POST" }
      );
      if (!res.ok) throw new Error("Repost failed");
      const data = (await res.json()) as {
        ok?: boolean;
        repostedByMe?: boolean;
        reposts?: number;
      };
      if (data.ok && typeof data.reposts === "number") {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                repostedByMe: Boolean(data.repostedByMe),
                reposts: data.reposts!,
              }
            : prev
        );
      }
    } catch {
      setPost((prev) =>
        prev
          ? { ...prev, repostedByMe: prevReposted, reposts: prevReposts }
          : prev
      );
    }
  }, [post]);

  const handleToggleBookmark = useCallback(async () => {
    if (!post) return;
    playAsmrSfx("tap");
    const prevBookmarked = Boolean(post.bookmarked);

    setPost((prev) =>
      prev ? { ...prev, bookmarked: !prevBookmarked } : prev
    );

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(post.id)}/bookmark`,
        { method: "POST" }
      );
      if (!res.ok) throw new Error("Bookmark failed");
      const data = (await res.json()) as {
        ok?: boolean;
        bookmarked?: boolean;
      };
      if (data.ok && typeof data.bookmarked === "boolean") {
        setPost((prev) =>
          prev ? { ...prev, bookmarked: data.bookmarked } : prev
        );
      }
    } catch {
      setPost((prev) =>
        prev ? { ...prev, bookmarked: prevBookmarked } : prev
      );
    }
  }, [post]);

  const handleStartReplyToComment = useCallback((reply: PostReply) => {
    playAsmrSfx("tap");
    setReplyingTo({ replyId: reply.id, handle: reply.handle });
    window.setTimeout(() => {
      replyInputRef.current?.focus();
      replyInputRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }, 40);
  }, []);

  const handleToggleReplyLike = useCallback(
    async (replyId: string) => {
      if (!post) return;
      playAsmrSfx("tap");
      const targetReply = post.replies.find((r) => r.id === replyId);
      if (!targetReply) return;

      const prevLiked = Boolean(targetReply.likedByMe);
      const prevLikes = targetReply.likes ?? 0;
      const nextLiked = !prevLiked;

      setPost((prev) =>
        prev
          ? {
              ...prev,
              replies: prev.replies.map((r) =>
                r.id === replyId
                  ? {
                      ...r,
                      likedByMe: nextLiked,
                      likes: Math.max(0, (r.likes ?? 0) + (nextLiked ? 1 : -1)),
                    }
                  : r
              ),
            }
          : prev
      );

      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(post.id)}/replies/${encodeURIComponent(replyId)}/like`,
          { method: "POST" }
        );
        if (!res.ok) throw new Error("Reply like failed");
        const data = (await res.json()) as {
          ok?: boolean;
          likedByMe?: boolean;
          likes?: number;
        };
        if (data.ok && typeof data.likes === "number") {
          setPost((prev) =>
            prev
              ? {
                  ...prev,
                  replies: prev.replies.map((r) =>
                    r.id === replyId
                      ? {
                          ...r,
                          likedByMe: Boolean(data.likedByMe),
                          likes: data.likes!,
                        }
                      : r
                  ),
                }
              : prev
          );
        }
      } catch {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                replies: prev.replies.map((r) =>
                  r.id === replyId
                    ? { ...r, likedByMe: prevLiked, likes: prevLikes }
                    : r
                ),
              }
            : prev
        );
      }
    },
    [post]
  );

  async function handleSubmitReply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!post || isSendingReply) return;
    const text = replyDraft.trim();
    if (!text) return;

    playAsmrSfx("select");
    nextOptimisticThreadReplySeq += 1;
    const optimisticId = `thread-rep-temp-${nextOptimisticThreadReplySeq}`;
    const targetParent = replyingTo;

    const optimisticReply: PostReply = {
      id: optimisticId,
      parentReplyId: targetParent?.replyId,
      replyToHandle: targetParent?.handle,
      authorName: `${currentUser.firstName} ${currentUser.lastName}`,
      handle: currentUser.handle,
      avatarUrl: currentUser.avatarUrl,
      text,
      likes: 0,
      likedByMe: false,
      createdAt: "Just now",
    };

    setIsSendingReply(true);
    setReplyDraft("");
    setReplyingTo(null);
    setPost((prev) =>
      prev ? { ...prev, replies: [...prev.replies, optimisticReply] } : prev
    );
    setLiveAnnouncement("Reply posted.");

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(post.id)}/replies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            parentReplyId: targetParent?.replyId,
            authorName: `${currentUser.firstName} ${currentUser.lastName}`,
            authorHandle: currentUser.handle,
            authorAvatar: currentUser.avatarUrl,
          }),
        }
      );
      if (!res.ok) throw new Error("Failed to post reply");
      const data = (await res.json()) as { ok?: boolean; reply?: PostReply };
      if (data.ok && data.reply) {
        setPost((prev) =>
          prev
            ? {
                ...prev,
                replies: prev.replies.map((r) =>
                  r.id === optimisticId ? data.reply! : r
                ),
              }
            : prev
        );
      }
    } catch {
      setPost((prev) =>
        prev
          ? {
              ...prev,
              replies: prev.replies.filter((r) => r.id !== optimisticId),
            }
          : prev
      );
      setReplyDraft(text);
      setReplyingTo(targetParent);
      setLiveAnnouncement("Could not post reply. Please try again.");
    } finally {
      setIsSendingReply(false);
    }
  }

  const handleUpdateVisibility = useCallback(
    async (targetPost: FeedPost, nextVisibility: PostVisibility) => {
      const prevVisibility: PostVisibility = targetPost.visibility ?? "public";
      setPost((prev) =>
        prev ? { ...prev, visibility: nextVisibility } : prev
      );
      const label =
        nextVisibility === "only_me"
          ? "Only me"
          : nextVisibility === "friends"
            ? "Friends only"
            : "Public";
      setLiveAnnouncement(`Post visibility updated to ${label}.`);

      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(targetPost.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ visibility: nextVisibility }),
          }
        );
        if (!res.ok) throw new Error("Failed to update visibility");
      } catch {
        setPost((prev) =>
          prev ? { ...prev, visibility: prevVisibility } : prev
        );
        setLiveAnnouncement("Could not update post visibility.");
      }
    },
    []
  );

  const handleDeletePost = useCallback(
    async (targetPost: FeedPost) => {
      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(targetPost.id)}`,
          { method: "DELETE" }
        );
        if (!res.ok) throw new Error("Failed to delete post");
        setLiveAnnouncement("Post deleted.");
        router.push("/");
      } catch {
        setLiveAnnouncement("Could not delete post. Please try again.");
      }
    },
    [router]
  );

  const categoryMeta =
    post?.kind === "freedom-wall" && post.category
      ? FREEDOM_CATEGORY_META[post.category]
      : null;

  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl pb-16">
      <div aria-live="polite" className="sr-only">
        {liveAnnouncement}
      </div>

      {/* Sticky Top Thread Header */}
      <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-zinc-200/80 bg-[#FAFAFB]/90 px-4 py-3 backdrop-blur-md">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-900 transition hover:bg-zinc-200/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
        >
          <ArrowLeft aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
        </button>

        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-tight text-zinc-950">
            Thread
          </h1>
          {loadState === "ready" && post && (
            <p className="text-xs font-medium text-zinc-600 tabular-nums">
              {post.replies.length}{" "}
              {post.replies.length === 1 ? "reply" : "replies"}
            </p>
          )}
        </div>
      </header>

      {/* Loading Skeleton & Smooth Reveal */}
      <SkeletonReveal
        loading={loadState === "loading"}
        label="Loading thread..."
        skeleton={
          <div className="space-y-4 rounded-3xl border border-zinc-200/80 bg-white p-5 sm:mt-4">
            <div className="flex items-center gap-3">
              <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
              <div className="space-y-2">
                <SkeletonBlock className="h-3.5 w-36 rounded-full" />
                <SkeletonBlock className="h-3 w-24 rounded-full" />
              </div>
            </div>
            <div className="space-y-2">
              <SkeletonBlock className="h-4 w-full rounded-full" />
              <SkeletonBlock className="h-4 w-4/5 rounded-full" />
            </div>
            <SkeletonBlock className="h-48 w-full rounded-2xl" />
            <div className="space-y-3 pt-2">
              {[0, 1].map((idx) => (
                <div key={idx} className="flex gap-3">
                  <SkeletonBlock className="h-9 w-9 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <SkeletonBlock className="h-3.5 w-32 rounded-full" />
                    <SkeletonBlock className="h-3.5 w-full rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        }
      >

      {/* Not Found / Forbidden / Error States */}
      {(loadState === "not_found" ||
        loadState === "forbidden" ||
        loadState === "error") && (
        <div className="px-4 py-16 text-center">
          {loadState === "forbidden" && (
            <Lock
              aria-hidden="true"
              className="mx-auto mb-3 h-7 w-7 text-zinc-500"
              strokeWidth={1.5}
            />
          )}
          <h2 className="text-lg font-bold text-zinc-950">
            {loadState === "not_found"
              ? "This thread could not be found"
              : loadState === "forbidden"
                ? "This post is private"
                : "Unable to load thread"}
          </h2>
          <p className="mt-1.5 text-sm text-zinc-600">
            {loadState === "not_found"
              ? "It may have been deleted or removed by its author."
              : loadState === "forbidden"
                ? "You do not have permission to view this post."
                : errorMessage ?? "Please check your connection and try again."}
          </p>
          <Link
            href="/"
            className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#610d0f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            Back to Feed
          </Link>
        </div>
      )}

      {/* Loaded Focal Post + Inline Reply Composer + Threaded Replies */}
      {loadState === "ready" && post && replyThreads && (
        <div className="bg-white sm:mt-4 sm:rounded-3xl sm:border sm:border-zinc-200/80 sm:shadow-2xs">
          {/* Focal Post */}
          <article className="px-4 pt-5 pb-4 sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                {post.isAnonymous ? (
                  <div
                    aria-hidden="true"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-950 text-white"
                  >
                    <EyeOff className="h-5 w-5" strokeWidth={1.5} />
                  </div>
                ) : (
                  <Link
                    href={profileHrefFromHandle(post.authorHandle)}
                    onClick={() => playAsmrSfx("tap")}
                    className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <Image
                      src={post.authorAvatar}
                      alt={post.authorName}
                      width={44}
                      height={44}
                      unoptimized={shouldUnoptimizeImage(post.authorAvatar)}
                      className="h-11 w-11 rounded-full object-cover ring-1 ring-zinc-200 transition hover:opacity-90"
                    />
                  </Link>
                )}

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {post.isAnonymous ? (
                      <span className="truncate text-[15px] font-bold text-zinc-950">
                        Anonymous Angelite
                      </span>
                    ) : (
                      <Link
                        href={profileHrefFromHandle(post.authorHandle)}
                        onClick={() => playAsmrSfx("tap")}
                        className="truncate text-[15px] font-bold text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                      >
                        {post.authorName}
                      </Link>
                    )}
                    {!post.isAnonymous && (
                      <span
                        aria-label="Verified Angelite"
                        title="Verified Angelite"
                        className="inline-flex items-center text-emerald-700"
                      >
                        <ShieldCheck
                          aria-hidden="true"
                          className="h-4 w-4"
                          strokeWidth={1.5}
                        />
                      </span>
                    )}
                  </div>
                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-zinc-600">
                    <span>
                      {post.isAnonymous ? (
                        post.authorHandle
                      ) : (
                        <Link
                          href={profileHrefFromHandle(post.authorHandle)}
                          onClick={() => playAsmrSfx("tap")}
                          className="hover:text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          {post.authorHandle}
                        </Link>
                      )}{" "}
                      · {post.authorCollege} · {post.createdAt}
                    </span>
                    <PostVisibilityBadge visibility={post.visibility} />
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                {categoryMeta && (
                  <span
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold",
                      categoryMeta.badgeClass
                    )}
                  >
                    {categoryMeta.label}
                  </span>
                )}
                {post.authoredByMe && (
                  <PostOwnerMenu
                    post={post}
                    onEdit={(target) => setEditingPost(target)}
                    onChangeVisibility={handleUpdateVisibility}
                    onDelete={handleDeletePost}
                  />
                )}
              </div>
            </div>

            <div className="mt-4 space-y-3">
              {post.content.trim() && (
                <p className="whitespace-pre-wrap break-words text-[16px] leading-relaxed text-zinc-950 sm:text-[17px]">
                  {tokenizeHashtagText(post.content, false).map((seg, idx) =>
                    seg.type === "hashtag" ? (
                      <span
                        key={`${post.id}-tag-${idx}`}
                        className="font-medium text-[#B91C1C]"
                      >
                        {seg.value}
                      </span>
                    ) : (
                      seg.value
                    )
                  )}
                </p>
              )}

              {post.mediaUrl && (
                <PostMediaViewer
                  mediaUrl={post.mediaUrl}
                  mediaType={post.mediaType}
                  alt={
                    post.content
                      ? post.content.slice(0, 120)
                      : "Campus post media"
                  }
                  imageMaxHeightClass="max-h-[540px]"
                  videoMaxHeightClass="max-h-[520px]"
                />
              )}

              {post.imageGradient && !post.mediaUrl && (
                <div
                  className={cn(
                    "relative overflow-hidden rounded-2xl bg-gradient-to-br p-5 text-white",
                    post.imageGradient
                  )}
                >
                  <div className="pointer-events-none absolute inset-0 bg-black/25" />
                  <div className="relative flex min-h-[160px] flex-col justify-between gap-4">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                        <Camera
                          aria-hidden="true"
                          className="h-3 w-3"
                          strokeWidth={1.5}
                        />
                        HAU Campus Snap
                      </span>
                      {post.campusSpot && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                          <MapPin
                            aria-hidden="true"
                            className="h-3 w-3"
                            strokeWidth={1.5}
                          />
                          {post.campusSpot}
                        </span>
                      )}
                    </div>
                    <div>
                      <p className="text-lg font-bold tracking-tight text-white">
                        {post.imageLabel ?? "Live around HAU"}
                      </p>
                      <p className="mt-0.5 text-xs text-white/95">
                        {post.isAnonymous
                          ? "Anonymous Angelite"
                          : `${post.authorName} (${post.authorCollege})`}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {post.campusSpot && (
                <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                  <MapPin
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-[#7B1113]"
                    strokeWidth={1.5}
                  />
                  <span>{post.campusSpot}</span>
                </div>
              )}
            </div>

            {/* Action Bar */}
            <div className="mt-4 flex items-center justify-between gap-1 border-t border-zinc-100 pt-2">
              <div className="flex items-center gap-1 sm:gap-2">
                <motion.button
                  type="button"
                  aria-pressed={Boolean(post.likedByMe)}
                  aria-label={`${post.likedByMe ? "Unlike" : "Like"} post (${post.likes} likes)`}
                  whileTap={{ scale: 0.88 }}
                  onClick={() => void handleToggleLike()}
                  className={cn(
                    "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                    post.likedByMe
                      ? "bg-rose-50 text-rose-700"
                      : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                  )}
                >
                  <Heart
                    aria-hidden="true"
                    className={cn(
                      "h-5 w-5",
                      post.likedByMe && "fill-current"
                    )}
                    strokeWidth={1.5}
                  />
                  <span className="tabular-nums">{post.likes}</span>
                </motion.button>

                <button
                  type="button"
                  aria-label="Reply to this post"
                  onClick={() => replyInputRef.current?.focus()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <MessageCircle
                    aria-hidden="true"
                    className="h-5 w-5"
                    strokeWidth={1.5}
                  />
                  <span className="tabular-nums">{post.replies.length}</span>
                </button>

                <motion.button
                  type="button"
                  aria-pressed={Boolean(post.repostedByMe)}
                  aria-label={`${post.repostedByMe ? "Undo repost" : "Repost"} (${post.reposts} reposts)`}
                  whileTap={{ scale: 0.88 }}
                  onClick={() => void handleToggleRepost()}
                  className={cn(
                    "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                    post.repostedByMe
                      ? "bg-emerald-50 text-emerald-800"
                      : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                  )}
                >
                  <Repeat2
                    aria-hidden="true"
                    className="h-5 w-5"
                    strokeWidth={1.5}
                  />
                  <span className="tabular-nums">{post.reposts}</span>
                </motion.button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-pressed={Boolean(post.bookmarked)}
                  aria-label={
                    post.bookmarked ? "Remove bookmark" : "Bookmark post"
                  }
                  onClick={() => void handleToggleBookmark()}
                  className={cn(
                    "flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                    post.bookmarked
                      ? "bg-amber-50 text-amber-800"
                      : "text-zinc-700 hover:bg-zinc-100 hover:text-zinc-950"
                  )}
                >
                  <Bookmark
                    aria-hidden="true"
                    className={cn(
                      "h-5 w-5",
                      post.bookmarked && "fill-current"
                    )}
                    strokeWidth={1.5}
                  />
                </button>

                <button
                  type="button"
                  aria-label="Share post"
                  onClick={() => {
                    playAsmrSfx("click");
                    setShareModalPost(post);
                  }}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <Share2
                    aria-hidden="true"
                    className="h-5 w-5"
                    strokeWidth={1.5}
                  />
                  <span className="hidden sm:inline">Share</span>
                </button>
              </div>
            </div>
          </article>

          {/* Always-Open Inline Reply Composer (Threads / X Style) */}
          <form
            onSubmit={handleSubmitReply}
            className="border-y border-zinc-100 bg-zinc-50/70 px-4 py-3.5 sm:px-6"
          >
            {replyingTo && (
              <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs text-zinc-700">
                <span className="truncate font-medium">
                  Replying to {replyingTo.handle}
                </span>
                <button
                  type="button"
                  aria-label="Cancel reply target"
                  onClick={() => {
                    playAsmrSfx("tap");
                    setReplyingTo(null);
                  }}
                  className="flex min-h-[32px] min-w-[32px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}

            <div className="flex items-start gap-3">
              <Image
                src={currentUser.avatarUrl}
                alt={currentUser.firstName}
                width={36}
                height={36}
                unoptimized={shouldUnoptimizeImage(currentUser.avatarUrl)}
                className="mt-0.5 h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
              />
              <div className="min-w-0 flex-1 space-y-2">
                <textarea
                  ref={replyInputRef}
                  id="thread-reply-input"
                  rows={2}
                  aria-label="Write a reply"
                  value={replyDraft}
                  onChange={(e) => setReplyDraft(e.target.value)}
                  placeholder={
                    replyingTo
                      ? `Reply to ${replyingTo.handle}...`
                      : `Reply to ${post.isAnonymous ? "Anonymous Angelite" : post.authorName}...`
                  }
                  className="w-full resize-none rounded-2xl border border-zinc-200 bg-white px-3.5 py-2.5 text-base leading-relaxed text-zinc-950 placeholder:text-zinc-500 outline-none transition focus:border-[#7B1113] focus:ring-2 focus:ring-[#7B1113]/15"
                />
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={isSendingReply || !replyDraft.trim()}
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-[#7B1113] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#610d0f] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <Send
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                      strokeWidth={1.5}
                    />
                    <span>Reply</span>
                  </button>
                </div>
              </div>
            </div>
          </form>

          {/* Threaded Replies List */}
          <section
            aria-label="Replies"
            className="divide-y divide-zinc-100 px-3 py-2 sm:px-5"
          >
            {post.replies.length === 0 ? (
              <p className="py-10 text-center text-sm text-zinc-600">
                No replies yet. Start the conversation above!
              </p>
            ) : (
              replyThreads.topLevel.map((reply) => {
                const children =
                  replyThreads.childrenByParent.get(reply.id) ?? [];
                return (
                  <div key={reply.id} className="py-2">
                    <ThreadReplyRow
                      reply={reply}
                      isNested={false}
                      hasChildren={children.length > 0}
                      highlighted={highlightedReplyId === reply.id}
                      onToggleLike={(id) => void handleToggleReplyLike(id)}
                      onStartReply={handleStartReplyToComment}
                    />
                    {children.length > 0 && (
                      <div className="mt-1 ml-11 space-y-1 sm:ml-12">
                        {children.map((child, childIdx) => (
                          <ThreadReplyRow
                            key={child.id}
                            reply={child}
                            isNested={true}
                            hasChildren={childIdx < children.length - 1}
                            highlighted={highlightedReplyId === child.id}
                            onToggleLike={(id) => void handleToggleReplyLike(id)}
                            onStartReply={handleStartReplyToComment}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </section>
        </div>
      )}
      </SkeletonReveal>

      {/* Edit Post Modal */}
      {editingPost && (
        <CreatePostModal
          key={`edit-thread-${editingPost.id}`}
          open={true}
          editingPost={editingPost}
          onClose={() => setEditingPost(null)}
          currentUser={currentUser}
          onPostCreated={() => {}}
          onPostUpdated={(updated) => setPost(updated)}
          onDraftChange={() => {}}
          onAnnounce={setLiveAnnouncement}
        />
      )}

      {/* In-Website Share Post Modal */}
      <SharePostModal
        post={shareModalPost}
        isReposted={Boolean(shareModalPost?.repostedByMe)}
        onClose={() => setShareModalPost(null)}
        onToggleRepost={() => {
          void handleToggleRepost();
        }}
        onAnnounce={setLiveAnnouncement}
      />
    </div>
  );
}
