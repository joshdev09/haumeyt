"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  type PanInfo,
} from "framer-motion";
import {
  ArrowUpRight,
  Bookmark,
  Calendar,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  EyeOff,
  Flame,
  Hash,
  Heart,
  IdCard,
  ImagePlus,
  MapPin,
  Maximize2,
  MessageCircle,
  Minimize2,
  Music2,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat2,
  Send,
  Share2,
  ShieldCheck,
  Star,
  ThumbsUp,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { LocationPicker } from "@/components/LocationPicker";
import { SharePostModal } from "@/components/SharePostModal";
import { CAMPUS_SPOTS } from "@/lib/constants";
import {
  DEMO_USER_PROFILE,
  SEED_CAMPUS_EVENTS,
  SEED_MUSIC_TWINS,
  SEED_POSTS,
  SEED_STORIES,
  SEED_TAP_STUDENTS,
} from "@/lib/db";
import {
  cn,
  extractPostHashtags,
  getStoredProfile,
  normalizeHashtag,
  playAsmrSfx,
  subscribeStoredProfile,
} from "@/lib/utils";
import type {
  FeedPost,
  FreedomWallCategory,
  PostKind,
  PostReply,
  StoryItem,
} from "@/types";

type FeedTab = "for-you" | "freedom-wall" | "snap";

interface SnapGradientOption {
  id: string;
  label: string;
  gradient: string;
}

const SNAP_GRADIENTS: SnapGradientOption[] = [
  {
    id: "maroon-gold",
    label: "HAU Sunset",
    gradient: "from-[#7B1113] via-rose-800 to-amber-500",
  },
  {
    id: "matcha-calm",
    label: "Matcha Calm",
    gradient: "from-emerald-800 via-teal-600 to-lime-500",
  },
  {
    id: "midnight-soc",
    label: "Midnight SOC",
    gradient: "from-slate-950 via-indigo-900 to-violet-600",
  },
  {
    id: "courtside-heat",
    label: "Courtside",
    gradient: "from-amber-700 via-orange-600 to-rose-600",
  },
  {
    id: "velvet-pop",
    label: "Velvet Pop",
    gradient: "from-fuchsia-700 via-pink-600 to-orange-400",
  },
];

const FEED_TABS: Array<{ id: FeedTab; label: string }> = [
  { id: "for-you", label: "For You" },
  { id: "freedom-wall", label: "Freedom Wall" },
  { id: "snap", label: "Campus Snaps" },
];

const FREEDOM_CATEGORIES: Array<{
  id: FreedomWallCategory;
  label: string;
  badgeClass: string;
}> = [
  {
    id: "confession",
    label: "Confession",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
  },
  {
    id: "rant",
    label: "Rant",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  {
    id: "insight",
    label: "Insight",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  {
    id: "lifestyle",
    label: "Lifestyle",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
];

type StoryReactionId = "heart" | "flame" | "coffee" | "star" | "cheer";

const STORY_REACTIONS: ReadonlyArray<{
  id: StoryReactionId;
  label: string;
  icon: typeof Heart;
  accentClass: string;
}> = [
  { id: "heart", label: "Love", icon: Heart, accentClass: "text-rose-400" },
  { id: "flame", label: "Fire", icon: Flame, accentClass: "text-amber-400" },
  { id: "coffee", label: "Coffee", icon: Coffee, accentClass: "text-orange-300" },
  { id: "star", label: "Favorite", icon: Star, accentClass: "text-yellow-300" },
  { id: "cheer", label: "Cheer", icon: ThumbsUp, accentClass: "text-emerald-300" },
];

function getReactionMeta(reactionId: StoryReactionId) {
  return (
    STORY_REACTIONS.find((item) => item.id === reactionId) ?? STORY_REACTIONS[0]
  );
}

function getCategoryMeta(category?: FreedomWallCategory) {
  return (
    FREEDOM_CATEGORIES.find((item) => item.id === category) ??
    FREEDOM_CATEGORIES[3]
  );
}

interface FloatingReaction {
  id: number;
  reactionId: StoryReactionId;
}

interface ReplyTargetState {
  replyId: string;
  rootReplyId: string;
  authorName: string;
  handle: string;
}

let nextOptimisticReplySeq = 0;
let nextOptimisticStorySeq = 0;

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

function ReplyItemRow({
  reply,
  isNested,
  onToggleLike,
  onStartReply,
}: {
  reply: PostReply;
  isNested: boolean;
  onToggleLike: (replyId: string) => void;
  onStartReply: (reply: PostReply) => void;
}) {
  const replyLikes = reply.likes ?? 0;

  return (
    <div
      className={cn(
        "flex items-start gap-2.5 rounded-2xl px-3 py-2.5",
        isNested ? "bg-zinc-100/80" : "bg-zinc-50"
      )}
    >
      <Image
        src={reply.avatarUrl}
        alt={reply.authorName}
        width={26}
        height={26}
        unoptimized
        className="mt-0.5 h-6 w-6 shrink-0 rounded-full object-cover"
      />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <span className="text-xs font-semibold text-zinc-900">
            {reply.authorName}
          </span>
          <span className="text-[11px] text-zinc-600">
            {reply.handle} · {reply.createdAt}
          </span>
        </div>

        {reply.replyToHandle && (
          <p className="mt-0.5 text-[11px] font-medium text-zinc-600">
            Replying to {reply.replyToHandle}
          </p>
        )}

        <p className="mt-1 break-words text-xs leading-relaxed text-zinc-800">
          {reply.text}
        </p>

        <div className="mt-1.5 flex items-center gap-2">
          <button
            type="button"
            aria-pressed={Boolean(reply.likedByMe)}
            aria-label={`${reply.likedByMe ? "Unlike" : "Like"} ${reply.authorName}'s comment (${replyLikes} likes)`}
            onClick={() => onToggleLike(reply.id)}
            className={cn(
              "inline-flex min-h-[36px] items-center gap-1 rounded-full px-2 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
              reply.likedByMe
                ? "bg-rose-50 text-rose-700"
                : "text-zinc-600 hover:bg-white hover:text-zinc-950"
            )}
          >
            <Heart
              aria-hidden="true"
              className={cn(
                "h-3.5 w-3.5",
                reply.likedByMe && "fill-rose-700 text-rose-700"
              )}
              strokeWidth={1.5}
            />
            <span>{replyLikes > 0 ? replyLikes : "Like"}</span>
          </button>

          <button
            type="button"
            aria-label={`Reply to ${reply.authorName}`}
            onClick={() => onStartReply(reply)}
            className="inline-flex min-h-[36px] items-center rounded-full px-2.5 py-1 text-xs font-medium text-zinc-600 transition hover:bg-white hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            Reply
          </button>
        </div>
      </div>
    </div>
  );
}

export function FeedExperience() {
  const prefersReducedMotion = useReducedMotion();
  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const currentUser = storedProfile ?? DEMO_USER_PROFILE;

  // Stories state
  const [stories, setStories] = useState<StoryItem[]>(SEED_STORIES);
  const [activeStoryIndex, setActiveStoryIndex] = useState<number | null>(null);
  const [storyPaused, setStoryPaused] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [addSnapOpen, setAddSnapOpen] = useState(false);
  const [snapCaption, setSnapCaption] = useState("");
  const [snapSpot, setSnapSpot] = useState(CAMPUS_SPOTS[0]);
  const [snapGradient, setSnapGradient] = useState(SNAP_GRADIENTS[0].gradient);
  const [snapPhotoUrl, setSnapPhotoUrl] = useState<string | null>(null);
  const [snapPhotoUploading, setSnapPhotoUploading] = useState(false);
  const [snapPhotoError, setSnapPhotoError] = useState<string | null>(null);
  const [snapPhotoFit, setSnapPhotoFit] = useState<"cover" | "contain">("cover");
  const [snapToolPanel, setSnapToolPanel] = useState<"location" | "theme" | null>(
    null
  );
  const snapFileInputRef = useRef<HTMLInputElement | null>(null);
  const [floatingReactions, setFloatingReactions] = useState<
    FloatingReaction[]
  >([]);
  const [storyReactionCounts, setStoryReactionCounts] = useState<
    Record<string, number>
  >({});
  const reactionSeqRef = useRef(0);
  const storiesRailRef = useRef<HTMLDivElement>(null);
  const [storiesScroll, setStoriesScroll] = useState({
    left: false,
    right: true,
  });

  const updateStoriesScrollState = useCallback(() => {
    const el = storiesRailRef.current;
    if (!el) return;
    setStoriesScroll({
      left: el.scrollLeft > 8,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 8,
    });
  }, []);

  useEffect(() => {
    const raf = window.requestAnimationFrame(updateStoriesScrollState);
    window.addEventListener("resize", updateStoriesScrollState);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateStoriesScrollState);
    };
  }, [updateStoriesScrollState, stories.length]);

  // Feed & filter state
  const [posts, setPosts] = useState<FeedPost[]>(SEED_POSTS);
  const [activeTab, setActiveTab] = useState<FeedTab>("for-you");
  const [freedomFilter, setFreedomFilter] = useState<
    FreedomWallCategory | "all"
  >("all");
  const [spotFilter, setSpotFilter] = useState<string | null>(null);
  const [hashtagFilter, setHashtagFilter] = useState<string | null>(null);

  // Composer state
  const [composerKind, setComposerKind] = useState<PostKind>("feed");
  const [composerContent, setComposerContent] = useState("");
  const [composerCategory, setComposerCategory] =
    useState<FreedomWallCategory>("confession");
  const [composerAnonymous, setComposerAnonymous] = useState(true);
  const [composerSpot, setComposerSpot] = useState(CAMPUS_SPOTS[0]);
  const [composerHashtags, setComposerHashtags] = useState<string[]>([]);
  const [composerHashtagInput, setComposerHashtagInput] = useState("");
  const [composerHashtagOpen, setComposerHashtagOpen] = useState(false);
  const [composerGradient, setComposerGradient] = useState<string>(
    SNAP_GRADIENTS[0].gradient
  );
  const [composerIncludeCard, setComposerIncludeCard] = useState(false);
  const [composerCardLabel, setComposerCardLabel] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Post interactions state
  const [repostedByMe, setRepostedByMe] = useState<Record<string, boolean>>({});
  const [openReplies, setOpenReplies] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<
    Record<string, ReplyTargetState | null>
  >({});

  // Share Post Modal state
  const [shareModalPost, setShareModalPost] = useState<FeedPost | null>(null);

  // Hydrate server-side Supabase posts and active stories on mount
  useEffect(() => {
    let cancelled = false;
    async function loadFeedData() {
      try {
        const [postsRes, storiesRes] = await Promise.all([
          fetch("/api/posts", { cache: "no-store" }),
          fetch("/api/stories", { cache: "no-store" }),
        ]);

        if (postsRes.ok) {
          const data = (await postsRes.json()) as {
            ok?: boolean;
            posts?: FeedPost[];
          };
          if (!cancelled && data.ok && Array.isArray(data.posts)) {
            setPosts(data.posts);
            const repostMap: Record<string, boolean> = {};
            data.posts.forEach((item) => {
              if (item.repostedByMe) {
                repostMap[item.id] = true;
              }
            });
            setRepostedByMe(repostMap);
          }
        }

        if (storiesRes.ok) {
          const storyData = (await storiesRes.json()) as {
            ok?: boolean;
            stories?: StoryItem[];
          };
          if (!cancelled && storyData.ok && Array.isArray(storyData.stories)) {
            setStories(storyData.stories);
            const reactionMap: Record<string, number> = {};
            storyData.stories.forEach((story) => {
              if (typeof story.reactionCount === "number") {
                reactionMap[story.id] = story.reactionCount;
              }
            });
            setStoryReactionCounts(reactionMap);
          }
        }
      } catch {
        // Keep seeded posts and stories cleanly on offline/network errors.
      }
    }
    void loadFeedData();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeStory =
    activeStoryIndex !== null ? stories[activeStoryIndex] ?? null : null;

  const openStoryAt = useCallback((index: number) => {
    playAsmrSfx("tap");
    setStoryPaused(false);
    setActiveStoryIndex(index);
    setStories((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, seen: true } : item))
    );
  }, []);

  const closeStoryViewer = useCallback(() => {
    playAsmrSfx("click");
    setStoryPaused(false);
    setActiveStoryIndex(null);
  }, []);

  const goToNextStory = useCallback(() => {
    setStoryPaused(false);
    setActiveStoryIndex((prev) => {
      if (prev === null) return null;
      const next = prev + 1;
      if (next >= stories.length) {
        return null;
      }
      setStories((list) =>
        list.map((item, idx) => (idx === next ? { ...item, seen: true } : item))
      );
      return next;
    });
  }, [stories.length]);

  const goToPrevStory = useCallback(() => {
    setStoryPaused(false);
    setActiveStoryIndex((prev) => {
      if (prev === null) return null;
      const target = Math.max(0, prev - 1);
      setStories((list) =>
        list.map((item, idx) =>
          idx === target ? { ...item, seen: true } : item
        )
      );
      return target;
    });
  }, []);

  // Auto-advance active story every 5.5s unless paused or reduced motion
  useEffect(() => {
    if (activeStoryIndex === null || storyPaused || prefersReducedMotion) return;
    const timer = window.setTimeout(() => {
      goToNextStory();
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [activeStoryIndex, goToNextStory, prefersReducedMotion, storyPaused]);

  // Keyboard support for Story Viewer and Add Snap modal (WCAG 2.1.1)
  useEffect(() => {
    if (!addSnapOpen && activeStoryIndex === null) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        if (addSnapOpen) {
          setAddSnapOpen(false);
        } else if (activeStoryIndex !== null) {
          closeStoryViewer();
        }
        return;
      }

      if (activeStoryIndex === null) return;

      if (event.key === "ArrowRight") {
        event.preventDefault();
        playAsmrSfx("tap");
        goToNextStory();
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        playAsmrSfx("tap");
        goToPrevStory();
      } else if (event.key === " ") {
        const tag = (event.target as HTMLElement | null)?.tagName;
        if (tag !== "BUTTON" && tag !== "INPUT" && tag !== "TEXTAREA") {
          event.preventDefault();
          setStoryPaused((prev) => !prev);
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    activeStoryIndex,
    addSnapOpen,
    closeStoryViewer,
    goToNextStory,
    goToPrevStory,
  ]);

  function handleStoryDragEnd(
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) {
    if (info.offset.x < -55 || info.velocity.x < -300) {
      playAsmrSfx("swipe");
      goToNextStory();
      return;
    }
    if (info.offset.x > 55 || info.velocity.x > 300) {
      playAsmrSfx("swipe");
      goToPrevStory();
      return;
    }
    if (info.offset.y > 90) {
      closeStoryViewer();
    }
  }

  async function handleStoryReact(reactionType: StoryReactionId) {
    if (!activeStory) return;
    const storyId = activeStory.id;
    playAsmrSfx("tap");
    reactionSeqRef.current += 1;
    const seqId = reactionSeqRef.current;
    setFloatingReactions((prev) => [
      ...prev.slice(-6),
      { id: seqId, reactionId: reactionType },
    ]);
    setStoryReactionCounts((prev) => ({
      ...prev,
      [storyId]: (prev[storyId] ?? 0) + 1,
    }));
    window.setTimeout(() => {
      setFloatingReactions((prev) =>
        prev.filter((item) => item.id !== seqId)
      );
    }, 1000);

    try {
      const res = await fetch(
        `/api/stories/${encodeURIComponent(storyId)}/react`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reactionType }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          reactionCount?: number;
        };
        if (data.ok && typeof data.reactionCount === "number") {
          setStoryReactionCounts((prev) => ({
            ...prev,
            [storyId]: data.reactionCount!,
          }));
        }
      }
    } catch {
      // Keep optimistic story reaction count cleanly on transient network error.
    }
  }

  function readStoryPhotoAsDataUrl(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        playAsmrSfx("select");
        setSnapPhotoUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSnapPhotoChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    setSnapPhotoError(null);

    const allowed = new Set([
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
    ]);
    if (!allowed.has(file.type)) {
      setSnapPhotoError("Please choose a PNG, JPG, WebP, or GIF image.");
      event.target.value = "";
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setSnapPhotoError("Story photo must be 8 MB or smaller.");
      event.target.value = "";
      return;
    }

    setSnapPhotoUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", file);

      const res = await fetch("/api/stories/upload", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        fallbackAllowed?: boolean;
        error?: string;
      };

      if (res.ok && data.ok && data.url) {
        playAsmrSfx("select");
        setSnapPhotoUrl(data.url);
        return;
      }

      if (data.fallbackAllowed) {
        readStoryPhotoAsDataUrl(file);
        return;
      }

      setSnapPhotoError(data.error ?? "Unable to upload story photo.");
    } catch {
      readStoryPhotoAsDataUrl(file);
    } finally {
      setSnapPhotoUploading(false);
      event.target.value = "";
    }
  }

  async function handleAddSnapSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = snapCaption.trim();
    if (snapPhotoUploading || (!trimmed && !snapPhotoUrl)) return;

    playAsmrSfx("select");
    nextOptimisticStorySeq += 1;
    const optimisticId = `st-temp-${nextOptimisticStorySeq}`;
    const uploadedUrl = snapPhotoUrl ?? undefined;
    const optimisticStory: StoryItem = {
      id: optimisticId,
      authorId: currentUser.id,
      authorName: `${currentUser.firstName} ${currentUser.lastName}`,
      handle: currentUser.handle,
      college: currentUser.college,
      avatarUrl: currentUser.avatarUrl,
      mediaGradient: snapGradient,
      mediaUrl: uploadedUrl,
      caption: trimmed,
      campusSpot: snapSpot,
      postedAt: "Just now",
      seen: false,
      reactionCount: 0,
    };

    setStories((prev) => [optimisticStory, ...prev]);
    setSnapCaption("");
    setSnapPhotoUrl(null);
    setSnapPhotoError(null);
    setSnapPhotoFit("cover");
    setSnapToolPanel(null);
    setAddSnapOpen(false);
    setActiveStoryIndex(0);
    setLiveAnnouncement("Campus story shared.");

    try {
      const res = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption: trimmed,
          campusSpot: snapSpot,
          mediaGradient: snapGradient,
          mediaUrl: uploadedUrl,
          authorName: `${currentUser.firstName} ${currentUser.lastName}`,
          authorHandle: currentUser.handle,
          authorCollege: currentUser.college,
          authorAvatar: currentUser.avatarUrl,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; story?: StoryItem };
        if (data.ok && data.story) {
          setStories((prev) =>
            prev.map((item) => (item.id === optimisticId ? data.story! : item))
          );
        }
      }
    } catch {
      // Keep optimistic story on transient network failure.
    }
  }

  function addComposerHashtag(raw: string) {
    const clean = normalizeHashtag(raw);
    if (!clean) return;
    setComposerHashtags((prev) => {
      if (prev.length >= 5) return prev;
      if (prev.some((t) => t.toLowerCase() === clean.toLowerCase())) {
        return prev;
      }
      return [...prev, clean];
    });
    setComposerHashtagInput("");
    playAsmrSfx("select");
  }

  function removeComposerHashtag(tagToRemove: string) {
    playAsmrSfx("tap");
    setComposerHashtags((prev) =>
      prev.filter((tag) => tag.toLowerCase() !== tagToRemove.toLowerCase())
    );
  }

  async function handleComposerSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = composerContent.trim();
    if (!trimmed || isSubmitting) return;

    setIsSubmitting(true);
    const isAnon = composerKind === "freedom-wall" && composerAnonymous;
    const shouldAttachCard =
      composerKind === "snap" || composerIncludeCard;
    const pendingTag = normalizeHashtag(composerHashtagInput);
    const combinedExplicitTags = pendingTag
      ? [...composerHashtags, pendingTag]
      : [...composerHashtags];
    const finalHashtags = extractPostHashtags({
      content: trimmed,
      hashtags: combinedExplicitTags,
      moodTag: undefined,
    }).slice(0, 5);
    const moodTag =
      finalHashtags[0] ??
      (composerKind === "freedom-wall"
        ? getCategoryMeta(composerCategory).label
        : composerKind === "snap"
          ? "Campus Snap"
          : "Campus Pulse");

    const payload = {
      kind: composerKind,
      category: composerKind === "freedom-wall" ? composerCategory : "lifestyle",
      isAnonymous: isAnon,
      authorName: `${currentUser.firstName} ${currentUser.lastName}`,
      authorHandle: currentUser.handle,
      authorCollege: currentUser.college,
      authorAvatar: currentUser.avatarUrl,
      content: trimmed,
      campusSpot: composerSpot,
      moodTag,
      hashtags: finalHashtags,
      imageGradient: shouldAttachCard ? composerGradient : undefined,
      imageLabel: shouldAttachCard
        ? composerCardLabel.trim() || `${composerSpot} • Live Snap`
        : undefined,
    };

    let createdPost: FeedPost | null = null;

    try {
      const response = await fetch("/api/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          ok?: boolean;
          post?: FeedPost;
        };
        if (data.ok && data.post) {
          createdPost = data.post;
        }
      }
    } catch {
      // Fallback to local optimistic post below.
    }

    if (!createdPost) {
      createdPost = {
        id: `post-${Date.now()}`,
        kind: payload.kind,
        category: payload.category,
        isAnonymous: payload.isAnonymous,
        authorName: payload.isAnonymous
          ? "Anonymous Angelite"
          : payload.authorName,
        authorHandle: payload.isAnonymous
          ? `@anon-${payload.authorCollege.toLowerCase()}`
          : payload.authorHandle,
        authorCollege: payload.authorCollege,
        authorAvatar: payload.authorAvatar,
        content: payload.content,
        campusSpot: payload.campusSpot,
        moodTag: payload.moodTag,
        hashtags: finalHashtags.length > 0 ? finalHashtags : undefined,
        imageGradient: payload.imageGradient,
        imageLabel: payload.imageLabel,
        likes: 0,
        reposts: 0,
        replies: [],
        createdAt: "Just now",
      };
    }

    playAsmrSfx("select");
    setPosts((prev) => [createdPost, ...prev]);
    setComposerContent("");
    setComposerCardLabel("");
    setComposerHashtags([]);
    setComposerHashtagInput("");
    setComposerHashtagOpen(false);
    setIsSubmitting(false);
    setLiveAnnouncement("Your post has been shared to the HAUmeyt feed.");

    if (
      activeTab !== "for-you" &&
      ((activeTab === "freedom-wall" && createdPost.kind !== "freedom-wall") ||
        (activeTab === "snap" && createdPost.kind !== "snap"))
    ) {
      setActiveTab(
        createdPost.kind === "freedom-wall"
          ? "freedom-wall"
          : createdPost.kind === "snap"
            ? "snap"
            : "for-you"
      );
    }
  }

  async function handleToggleLike(postId: string) {
    playAsmrSfx("tap");
    const target = posts.find((post) => post.id === postId);
    if (!target) return;

    const prevLiked = Boolean(target.likedByMe);
    const prevLikes = target.likes;
    const optimisticLiked = !prevLiked;
    const optimisticLikes = Math.max(0, prevLikes + (optimisticLiked ? 1 : -1));

    setLiveAnnouncement(optimisticLiked ? "Post liked." : "Post unliked.");
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? { ...post, likedByMe: optimisticLiked, likes: optimisticLikes }
          : post
      )
    );

    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(postId)}/like`, {
        method: "POST",
      });
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          liked?: boolean;
          likes?: number;
        };
        if (data.ok && typeof data.liked === "boolean" && typeof data.likes === "number") {
          setPosts((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, likedByMe: data.liked, likes: data.likes! }
                : post
            )
          );
          return;
        }
      }
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? { ...post, likedByMe: prevLiked, likes: prevLikes }
            : post
        )
      );
    } catch {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? { ...post, likedByMe: prevLiked, likes: prevLikes }
            : post
        )
      );
    }
  }

  async function handleToggleRepost(postId: string) {
    playAsmrSfx("tap");
    const target = posts.find((post) => post.id === postId);
    if (!target) return;

    const alreadyReposted = Boolean(repostedByMe[postId]);
    const prevReposts = target.reposts;
    const optimisticReposted = !alreadyReposted;
    const optimisticReposts = Math.max(
      0,
      prevReposts + (optimisticReposted ? 1 : -1)
    );

    setLiveAnnouncement(optimisticReposted ? "Post reposted." : "Repost removed.");
    setRepostedByMe((prev) => ({ ...prev, [postId]: optimisticReposted }));
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, reposts: optimisticReposts } : post
      )
    );

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/repost`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          reposted?: boolean;
          reposts?: number;
        };
        if (
          data.ok &&
          typeof data.reposted === "boolean" &&
          typeof data.reposts === "number"
        ) {
          setRepostedByMe((prev) => ({ ...prev, [postId]: data.reposted! }));
          setPosts((prev) =>
            prev.map((post) =>
              post.id === postId ? { ...post, reposts: data.reposts! } : post
            )
          );
          return;
        }
      }
      setRepostedByMe((prev) => ({ ...prev, [postId]: alreadyReposted }));
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId ? { ...post, reposts: prevReposts } : post
        )
      );
    } catch {
      setRepostedByMe((prev) => ({ ...prev, [postId]: alreadyReposted }));
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId ? { ...post, reposts: prevReposts } : post
        )
      );
    }
  }

  async function handleToggleBookmark(postId: string) {
    playAsmrSfx("tap");
    const target = posts.find((post) => post.id === postId);
    if (!target) return;

    const prevBookmarked = Boolean(target.bookmarked);
    const optimisticBookmarked = !prevBookmarked;

    setLiveAnnouncement(
      optimisticBookmarked ? "Post bookmarked." : "Removed bookmark."
    );
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId ? { ...post, bookmarked: optimisticBookmarked } : post
      )
    );

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/bookmark`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          bookmarked?: boolean;
        };
        if (data.ok && typeof data.bookmarked === "boolean") {
          setPosts((prev) =>
            prev.map((post) =>
              post.id === postId
                ? { ...post, bookmarked: data.bookmarked }
                : post
            )
          );
          return;
        }
      }
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId ? { ...post, bookmarked: prevBookmarked } : post
        )
      );
    } catch {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId ? { ...post, bookmarked: prevBookmarked } : post
        )
      );
    }
  }

  function handleToggleReplies(postId: string) {
    playAsmrSfx("click");
    setOpenReplies((prev) => ({ ...prev, [postId]: !prev[postId] }));
  }

  function handleStartReplyToComment(postId: string, reply: PostReply) {
    playAsmrSfx("tap");
    const rootReplyId = reply.parentReplyId ?? reply.id;
    setOpenReplies((prev) => ({ ...prev, [postId]: true }));
    setReplyingTo((prev) => ({
      ...prev,
      [postId]: {
        replyId: reply.id,
        rootReplyId,
        authorName: reply.authorName,
        handle: reply.handle,
      },
    }));
    window.setTimeout(() => {
      document.getElementById(`reply-input-${postId}`)?.focus();
    }, 60);
  }

  async function handleToggleReplyLike(postId: string, replyId: string) {
    playAsmrSfx("tap");
    const targetPost = posts.find((p) => p.id === postId);
    const targetReply = targetPost?.replies.find((r) => r.id === replyId);
    if (!targetReply) return;

    const prevLiked = Boolean(targetReply.likedByMe);
    const prevLikes = targetReply.likes ?? 0;
    const optimisticLiked = !prevLiked;
    const optimisticLikes = Math.max(0, prevLikes + (optimisticLiked ? 1 : -1));

    setLiveAnnouncement(
      optimisticLiked ? "Comment liked." : "Comment unliked."
    );
    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? {
              ...post,
              replies: post.replies.map((r) =>
                r.id === replyId
                  ? { ...r, likedByMe: optimisticLiked, likes: optimisticLikes }
                  : r
              ),
            }
          : post
      )
    );

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/replies/${encodeURIComponent(replyId)}/like`,
        { method: "POST" }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          ok?: boolean;
          liked?: boolean;
          likes?: number;
        };
        if (
          data.ok &&
          typeof data.liked === "boolean" &&
          typeof data.likes === "number"
        ) {
          setPosts((prev) =>
            prev.map((post) =>
              post.id === postId
                ? {
                    ...post,
                    replies: post.replies.map((r) =>
                      r.id === replyId
                        ? { ...r, likedByMe: data.liked, likes: data.likes! }
                        : r
                    ),
                  }
                : post
            )
          );
          return;
        }
      }
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                replies: post.replies.map((r) =>
                  r.id === replyId
                    ? { ...r, likedByMe: prevLiked, likes: prevLikes }
                    : r
                ),
              }
            : post
        )
      );
    } catch {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                replies: post.replies.map((r) =>
                  r.id === replyId
                    ? { ...r, likedByMe: prevLiked, likes: prevLikes }
                    : r
                ),
              }
            : post
        )
      );
    }
  }

  async function handleSubmitReply(
    event: React.FormEvent<HTMLFormElement>,
    postId: string
  ) {
    event.preventDefault();
    const text = (replyDrafts[postId] ?? "").trim();
    if (!text) return;

    const activeTarget = replyingTo[postId] ?? null;

    playAsmrSfx("select");
    nextOptimisticReplySeq += 1;
    const optimisticId = `rep-temp-${nextOptimisticReplySeq}`;
    const optimisticReply: PostReply = {
      id: optimisticId,
      parentReplyId: activeTarget?.rootReplyId,
      replyToHandle: activeTarget?.handle,
      authorName: `${currentUser.firstName} ${currentUser.lastName}`,
      handle: currentUser.handle,
      avatarUrl: currentUser.avatarUrl,
      text,
      likes: 0,
      likedByMe: false,
      createdAt: "Just now",
    };

    setPosts((prev) =>
      prev.map((post) =>
        post.id === postId
          ? { ...post, replies: [...post.replies, optimisticReply] }
          : post
      )
    );
    setReplyDrafts((prev) => ({ ...prev, [postId]: "" }));
    setReplyingTo((prev) => ({ ...prev, [postId]: null }));
    setLiveAnnouncement(
      activeTarget ? `Reply to ${activeTarget.handle} posted.` : "Reply posted."
    );

    try {
      const res = await fetch(
        `/api/posts/${encodeURIComponent(postId)}/replies`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text,
            parentReplyId: activeTarget?.rootReplyId,
            replyToHandle: activeTarget?.handle,
            authorName: `${currentUser.firstName} ${currentUser.lastName}`,
            authorHandle: currentUser.handle,
            authorCollege: currentUser.college,
            authorAvatar: currentUser.avatarUrl,
          }),
        }
      );
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; reply?: PostReply };
        if (data.ok && data.reply) {
          setPosts((prev) =>
            prev.map((post) =>
              post.id === postId
                ? {
                    ...post,
                    replies: post.replies.map((r) =>
                      r.id === optimisticId ? data.reply! : r
                    ),
                  }
                : post
            )
          );
          return;
        }
      }
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                replies: post.replies.filter((r) => r.id !== optimisticId),
              }
            : post
        )
      );
      setReplyDrafts((prev) => ({ ...prev, [postId]: text }));
      setReplyingTo((prev) => ({ ...prev, [postId]: activeTarget }));
    } catch {
      setPosts((prev) =>
        prev.map((post) =>
          post.id === postId
            ? {
                ...post,
                replies: post.replies.filter((r) => r.id !== optimisticId),
              }
            : post
        )
      );
      setReplyDrafts((prev) => ({ ...prev, [postId]: text }));
      setReplyingTo((prev) => ({ ...prev, [postId]: activeTarget }));
    }
  }

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      if (activeTab === "freedom-wall" && post.kind !== "freedom-wall") {
        return false;
      }
      if (
        activeTab === "freedom-wall" &&
        freedomFilter !== "all" &&
        post.category !== freedomFilter
      ) {
        return false;
      }
      if (activeTab === "snap" && post.kind !== "snap") {
        return false;
      }
      if (spotFilter && post.campusSpot !== spotFilter) {
        return false;
      }
      if (hashtagFilter) {
        const postTags = extractPostHashtags(post);
        const target = hashtagFilter.toLowerCase();
        if (!postTags.some((tag) => tag.toLowerCase() === target)) {
          return false;
        }
      }
      return true;
    });
  }, [activeTab, freedomFilter, hashtagFilter, posts, spotFilter]);

  const trendingHashtags = useMemo(() => {
    const stats = new Map<
      string,
      {
        tag: string;
        likes: number;
        comments: number;
        postCount: number;
        score: number;
      }
    >();

    posts.forEach((post) => {
      const tags = extractPostHashtags(post);
      const commentCount = post.replies.length;
      tags.forEach((tag) => {
        const key = tag.toLowerCase();
        const existing = stats.get(key);
        if (existing) {
          existing.likes += post.likes;
          existing.comments += commentCount;
          existing.postCount += 1;
          existing.score += post.likes + commentCount;
        } else {
          stats.set(key, {
            tag,
            likes: post.likes,
            comments: commentCount,
            postCount: 1,
            score: post.likes + commentCount,
          });
        }
      });
    });

    return Array.from(stats.values())
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.comments - a.comments ||
          b.postCount - a.postCount
      )
      .slice(0, 5);
  }, [posts]);

  const suggestedHashtags = useMemo(() => {
    const defaults = ["CampusPulse", "FinalsWeek", "StudySpot", "HAULife"];
    const merged = new Map<string, string>();
    trendingHashtags.forEach((item) =>
      merged.set(item.tag.toLowerCase(), item.tag)
    );
    defaults.forEach((tag) => {
      if (!merged.has(tag.toLowerCase())) {
        merged.set(tag.toLowerCase(), tag);
      }
    });
    return Array.from(merged.values()).slice(0, 5);
  }, [trendingHashtags]);

  const topMusicTwin = SEED_MUSIC_TWINS[0];
  const featuredEvent = SEED_CAMPUS_EVENTS[0];

  return (
    <div className="mx-auto w-full max-w-6xl overflow-x-clip px-0 py-2 sm:px-4 sm:py-5 lg:px-8 lg:py-6">
      <div
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        {liveAnnouncement}
      </div>

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-center lg:gap-7">
        {/* Center Feed Column */}
        <section
          aria-label="Campus feed"
          className="mx-auto w-full min-w-0 max-w-2xl space-y-3.5 px-3 sm:space-y-4 sm:px-0 lg:mx-0"
        >
          {/* Header Strip */}
          <div
            className={cn(
              "flex flex-wrap items-center justify-between gap-2 px-0.5",
              !spotFilter && !hashtagFilter && "-mb-3.5 sm:-mb-4 md:mb-0"
            )}
          >
            <h1 className="sr-only truncate text-lg font-bold tracking-tight text-zinc-950 md:not-sr-only sm:text-xl">
              HAUmeyt
            </h1>

            {(spotFilter || hashtagFilter) && (
              <div className="flex flex-wrap items-center gap-2">
                {spotFilter && (
                  <button
                    type="button"
                    aria-label={`Clear campus spot filter ${spotFilter}`}
                    onClick={() => {
                      playAsmrSfx("click");
                      setSpotFilter(null);
                      setLiveAnnouncement("Cleared campus spot filter.");
                    }}
                    className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3 py-1 text-xs font-medium text-zinc-800 shadow-xs transition hover:border-zinc-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <MapPin
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-[#7B1113]"
                      strokeWidth={1.5}
                    />
                    <span className="max-w-[120px] truncate">{spotFilter}</span>
                    <X aria-hidden="true" className="h-3.5 w-3.5 text-zinc-600" strokeWidth={1.5} />
                  </button>
                )}

                {hashtagFilter && (
                  <button
                    type="button"
                    aria-label={`Clear hashtag filter #${hashtagFilter}`}
                    onClick={() => {
                      playAsmrSfx("click");
                      setHashtagFilter(null);
                      setLiveAnnouncement("Cleared hashtag filter.");
                    }}
                    className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full border border-[#7B1113]/35 bg-[#7B1113]/8 px-3 py-1 text-xs font-semibold text-[#7B1113] shadow-xs transition hover:bg-[#7B1113]/14 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <Hash aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span className="max-w-[140px] truncate">{hashtagFilter}</span>
                    <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </button>
                )}
              </div>
            )}
          </div>

          {/* IG-Style Stories Tray */}
          <div className="relative py-1">
            <h2 className="sr-only">Campus Stories</h2>
            <div
              ref={storiesRailRef}
              onScroll={updateStoriesScrollState}
              role="region"
              aria-label="Campus Stories"
              className="no-scrollbar grid grid-flow-col auto-cols-[25%] snap-x snap-mandatory overflow-x-auto py-1.5 sm:auto-cols-[calc(100%/6)]"
            >
              {/* Your Story / Add Snap */}
              <button
                type="button"
                aria-label="Add your campus story"
                onClick={() => {
                  playAsmrSfx("click");
                  setAddSnapOpen(true);
                }}
                className="group flex w-full snap-start flex-col items-center gap-1.5 rounded-2xl px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
              >
                <div className="relative h-[66px] w-[66px] rounded-full p-[3px] transition group-hover:scale-[1.03] group-active:scale-95 min-[390px]:h-[74px] min-[390px]:w-[74px] sm:h-[90px] sm:w-[90px]">
                  <div className="h-full w-full overflow-hidden rounded-full ring-1 ring-zinc-200/90">
                    <Image
                      src={currentUser.avatarUrl}
                      alt={`${currentUser.firstName} avatar`}
                      width={84}
                      height={84}
                      unoptimized
                      className="h-full w-full rounded-full object-cover"
                    />
                  </div>
                  <span
                    aria-hidden="true"
                    className="absolute right-0.5 bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border-[2.5px] border-[#FAFAFB] bg-zinc-950 text-white shadow-xs"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </span>
                </div>
                <span className="w-full max-w-[72px] truncate text-center text-xs font-medium text-zinc-700 min-[390px]:max-w-[82px] sm:max-w-[96px]">
                  Your story
                </span>
              </button>

              {/* Story Rings */}
              {stories.map((story, idx) => (
                <button
                  key={story.id}
                  type="button"
                  aria-label={`View ${story.authorName}'s story${story.seen ? " (seen)" : " (new)"}`}
                  onClick={() => openStoryAt(idx)}
                  className="group flex w-full snap-start flex-col items-center gap-1.5 rounded-2xl px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <div
                    className={cn(
                      "flex h-[66px] w-[66px] items-center justify-center rounded-full transition group-hover:scale-[1.03] group-active:scale-95 min-[390px]:h-[74px] min-[390px]:w-[74px] sm:h-[90px] sm:w-[90px]",
                      story.seen
                        ? "bg-zinc-300/80 p-[2px]"
                        : "bg-gradient-to-tr from-[#FCAF45] via-[#E1306C] to-[#C13584] p-[3px]"
                    )}
                  >
                    <div className="h-full w-full rounded-full bg-[#FAFAFB] p-[3px]">
                      <Image
                        src={story.avatarUrl}
                        alt={story.authorName}
                        width={84}
                        height={84}
                        unoptimized
                        className="h-full w-full rounded-full object-cover"
                      />
                    </div>
                  </div>
                  <span
                    className={cn(
                      "w-full max-w-[72px] truncate text-center text-xs min-[390px]:max-w-[82px] sm:max-w-[96px]",
                      story.seen
                        ? "font-normal text-zinc-600"
                        : "font-semibold text-zinc-900"
                    )}
                  >
                    {story.handle.replace(/^@/, "")}
                  </span>
                </button>
              ))}
            </div>

            {storiesScroll.left && (
              <button
                type="button"
                aria-label="Scroll stories left"
                onClick={() => {
                  playAsmrSfx("tap");
                  const el = storiesRailRef.current;
                  if (!el) return;
                  el.scrollBy({
                    left: -Math.round((el.clientWidth / 6) * 3),
                    behavior: "smooth",
                  });
                }}
                className="absolute top-[49px] left-1.5 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-zinc-900 shadow-md ring-1 ring-black/15 transition hover:scale-105 active:scale-95 sm:top-[55px] sm:flex"
              >
                <ChevronLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}

            {storiesScroll.right && (
              <button
                type="button"
                aria-label="Scroll stories right"
                onClick={() => {
                  playAsmrSfx("tap");
                  const el = storiesRailRef.current;
                  if (!el) return;
                  el.scrollBy({
                    left: Math.round((el.clientWidth / 6) * 3),
                    behavior: "smooth",
                  });
                }}
                className="absolute top-[49px] right-1.5 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-zinc-900 shadow-md ring-1 ring-black/15 transition hover:scale-105 active:scale-95 sm:top-[55px] sm:flex"
              >
                <ChevronRight aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
              </button>
            )}
          </div>

          {/* Interactive Composer */}
          <form
            aria-label="Create a campus post"
            onSubmit={handleComposerSubmit}
            className="rounded-3xl border border-zinc-200/80 bg-white p-3.5 shadow-2xs sm:p-4"
          >
            <h2 className="sr-only">Create a post</h2>
            {/* Mode Switcher */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Post type"
                className="grid w-full grid-cols-3 gap-1 rounded-full bg-zinc-100 p-1 sm:flex sm:w-auto sm:items-center sm:gap-1.5"
              >
                {(
                  [
                    { id: "feed", label: "Feed" },
                    { id: "freedom-wall", label: "Freedom Wall" },
                    { id: "snap", label: "Campus Snap" },
                  ] as const
                ).map((mode) => {
                  const active = composerKind === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        playAsmrSfx("tap");
                        setComposerKind(mode.id);
                      }}
                      className={cn(
                        "min-h-[40px] truncate rounded-full px-2 py-1.5 text-center text-xs font-semibold transition sm:min-h-[34px] sm:px-3 sm:py-1",
                        active
                          ? "bg-white text-zinc-950 shadow-xs"
                          : "text-zinc-600 hover:text-zinc-950"
                      )}
                    >
                      {mode.label}
                    </button>
                  );
                })}
              </div>

              {composerKind === "freedom-wall" && (
                <button
                  type="button"
                  aria-pressed={composerAnonymous}
                  onClick={() => {
                    playAsmrSfx("tap");
                    setComposerAnonymous((prev) => !prev);
                  }}
                  className={cn(
                    "inline-flex min-h-[40px] items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition sm:min-h-[34px] sm:py-1",
                    composerAnonymous
                      ? "border-zinc-900 bg-zinc-950 text-white"
                      : "border-zinc-300 bg-zinc-50 text-zinc-800 hover:border-zinc-500"
                  )}
                >
                  <EyeOff aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>
                    {composerAnonymous ? "Posting Anonymously" : "Show My Name"}
                  </span>
                </button>
              )}
            </div>

            <div className="flex items-start gap-2.5 sm:gap-3">
              {composerKind === "freedom-wall" && composerAnonymous ? (
                <div
                  aria-hidden="true"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-950 text-white sm:h-10 sm:w-10"
                >
                  <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                </div>
              ) : (
                <Image
                  src={currentUser.avatarUrl}
                  alt={currentUser.firstName}
                  width={40}
                  height={40}
                  unoptimized
                  className="h-9 w-9 shrink-0 rounded-full object-cover sm:h-10 sm:w-10"
                />
              )}

              <div className="min-w-0 flex-1">
                <textarea
                  rows={2}
                  aria-label="Post content"
                  value={composerContent}
                  onChange={(e) => setComposerContent(e.target.value)}
                  placeholder={
                    composerKind === "freedom-wall"
                      ? composerAnonymous
                        ? "Confess, rant, or drop campus wisdom anonymously..."
                        : "Share a Freedom Wall thought with your HAU name..."
                      : composerKind === "snap"
                        ? "Caption your campus snap moment..."
                        : `What's happening around HAU, ${currentUser.firstName}?`
                  }
                  className="w-full resize-none rounded-2xl border border-zinc-300/90 bg-zinc-50/70 px-3.5 py-2.5 text-base text-zinc-900 placeholder:text-zinc-500 outline-none transition focus:border-[#7B1113]/60 focus:bg-white sm:text-sm"
                />
              </div>
            </div>

            <div className="mt-3 space-y-2.5 sm:pl-[52px]">
              {/* Freedom Wall Category Pills */}
              {composerKind === "freedom-wall" && (
                <div
                  role="group"
                  aria-label="Freedom Wall category"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {FREEDOM_CATEGORIES.map((cat) => {
                    const active = composerCategory === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playAsmrSfx("tap");
                          setComposerCategory(cat.id);
                        }}
                        className={cn(
                          "min-h-[36px] rounded-full border px-3 py-1 text-xs font-semibold transition",
                          active
                            ? cat.badgeClass
                            : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                        )}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Snap Gradient Picker */}
              {(composerKind === "snap" || composerIncludeCard) && (
                <div className="space-y-2 rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-700">
                      Snap Card Theme
                    </span>
                    <div
                      role="group"
                      aria-label="Snap Card Theme"
                      className="flex items-center gap-2"
                    >
                      {SNAP_GRADIENTS.map((item) => {
                        const selected = composerGradient === item.gradient;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              playAsmrSfx("tap");
                              setComposerGradient(item.gradient);
                            }}
                            title={item.label}
                            aria-label={`Select ${item.label} gradient`}
                            className={cn(
                              "h-8 w-8 rounded-full bg-gradient-to-br transition",
                              item.gradient,
                              selected
                                ? "ring-2 ring-zinc-950 ring-offset-2"
                                : "opacity-80 hover:opacity-100"
                            )}
                          />
                        );
                      })}
                    </div>
                  </div>
                  <input
                    type="text"
                    aria-label="Snap card stamp label"
                    value={composerCardLabel}
                    onChange={(e) => setComposerCardLabel(e.target.value)}
                    placeholder={`Card stamp (e.g. ${composerSpot} • Golden Hour)`}
                    className="min-h-[40px] w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-500 outline-none focus:border-zinc-900 sm:py-1.5 sm:text-xs"
                  />
                </div>
              )}

              {/* Attached Hashtag Chips */}
              {composerHashtags.length > 0 && (
                <div
                  aria-label="Attached hashtags"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {composerHashtags.map((tag) => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => removeComposerHashtag(tag)}
                      aria-label={`Remove hashtag #${tag}`}
                      className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-full border border-[#7B1113]/30 bg-[#7B1113]/8 px-3 py-1 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <span>#{tag}</span>
                      <X aria-hidden="true" className="h-3 w-3" strokeWidth={1.5} />
                    </button>
                  ))}
                </div>
              )}

              {/* Hashtag Drawer */}
              {composerHashtagOpen && (
                <div className="space-y-2.5 rounded-2xl border border-zinc-200 bg-zinc-50/80 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-800">
                      Add Hashtags
                    </span>
                    <span className="text-xs tabular-nums text-zinc-600">
                      {composerHashtags.length}/5 added
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative min-w-0 flex-1">
                      <Hash
                        aria-hidden="true"
                        className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#7B1113]"
                        strokeWidth={1.5}
                      />
                      <input
                        type="text"
                        maxLength={32}
                        aria-label="Type a hashtag"
                        value={composerHashtagInput}
                        onChange={(e) => setComposerHashtagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === "," || e.key === " ") {
                            if (composerHashtagInput.trim()) {
                              e.preventDefault();
                              addComposerHashtag(composerHashtagInput);
                            }
                          }
                        }}
                        placeholder="Type tag (e.g. FinalsWeek) and press Enter"
                        className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-white py-2 pr-3 pl-8 text-base text-zinc-950 placeholder:text-zinc-500 outline-none focus:border-zinc-950 sm:min-h-[40px] sm:text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      disabled={
                        !normalizeHashtag(composerHashtagInput) ||
                        composerHashtags.length >= 5
                      }
                      onClick={() => addComposerHashtag(composerHashtagInput)}
                      className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-zinc-950 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-45 sm:min-h-[40px]"
                    >
                      <Plus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Add</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {suggestedHashtags.map((tag) => {
                      const alreadyAdded = composerHashtags.some(
                        (item) => item.toLowerCase() === tag.toLowerCase()
                      );
                      return (
                        <button
                          key={`suggest-${tag}`}
                          type="button"
                          disabled={alreadyAdded || composerHashtags.length >= 5}
                          onClick={() => addComposerHashtag(tag)}
                          className={cn(
                            "min-h-[34px] cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                            alreadyAdded
                              ? "border-[#7B1113]/30 bg-[#7B1113]/10 text-[#7B1113]"
                              : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500 hover:text-zinc-950"
                          )}
                        >
                          #{tag}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Composer Toolbar */}
              <div className="flex flex-col gap-2.5 border-t border-zinc-100 pt-3 sm:flex-row sm:items-center sm:justify-between sm:border-t-0 sm:pt-0.5">
                <div className="flex min-w-0 flex-wrap items-center gap-2 sm:flex-1">
                  <LocationPicker
                    value={composerSpot}
                    onChange={setComposerSpot}
                    variant="pill"
                    ariaLabel="Select or type campus location"
                    className="min-w-0 flex-1 sm:flex-initial"
                  />

                  <button
                    type="button"
                    aria-expanded={composerHashtagOpen}
                    aria-pressed={composerHashtagOpen || composerHashtags.length > 0}
                    onClick={() => {
                      playAsmrSfx("tap");
                      setComposerHashtagOpen((prev) => !prev);
                    }}
                    className={cn(
                      "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:min-h-[40px] sm:px-3 sm:py-1.5",
                      composerHashtagOpen || composerHashtags.length > 0
                        ? "border-[#7B1113]/40 bg-[#7B1113]/10 text-[#7B1113]"
                        : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                    )}
                  >
                    <Hash aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>
                      {composerHashtags.length > 0
                        ? `Hashtags (${composerHashtags.length})`
                        : "Hashtag"}
                    </span>
                  </button>

                  {composerKind !== "snap" && (
                    <button
                      type="button"
                      aria-pressed={composerIncludeCard}
                      onClick={() => {
                        playAsmrSfx("tap");
                        setComposerIncludeCard((prev) => !prev);
                      }}
                      className={cn(
                        "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-2 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:min-h-[40px] sm:px-3 sm:py-1.5",
                        composerIncludeCard
                          ? "border-[#7B1113]/40 bg-[#7B1113]/10 text-[#7B1113]"
                          : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                      )}
                    >
                      <ImagePlus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Card</span>
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!composerContent.trim() || isSubmitting}
                  aria-busy={isSubmitting}
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#7B1113] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#610d0f] active:scale-[0.99] disabled:opacity-45 sm:min-h-[40px] sm:w-auto sm:shrink-0 sm:px-4 sm:py-1.5 sm:text-xs"
                >
                  <Send aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{isSubmitting ? "Posting..." : "Post"}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Feed / Freedom Wall / Campus Snaps Tabs */}
          <div className="space-y-2.5">
            <div
              role="tablist"
              aria-label="Feed views"
              className="grid grid-cols-3 rounded-2xl border border-zinc-200/80 bg-white p-1 shadow-2xs"
            >
              {FEED_TABS.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      playAsmrSfx("tap");
                      setActiveTab(tab.id);
                      setLiveAnnouncement(`Showing ${tab.label} feed.`);
                    }}
                    className={cn(
                      "relative min-h-[44px] rounded-xl px-2 py-2 text-xs font-semibold transition sm:text-sm",
                      active ? "text-zinc-950" : "text-zinc-600 hover:text-zinc-950"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="feed-active-tab"
                        transition={{
                          type: "spring",
                          stiffness: 420,
                          damping: 32,
                        }}
                        className="absolute inset-0 rounded-xl bg-zinc-100"
                      />
                    )}
                    <span className="relative z-10">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {activeTab === "freedom-wall" && (
              <div
                role="group"
                aria-label="Filter Freedom Wall posts"
                className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
              >
                <button
                  type="button"
                  aria-pressed={freedomFilter === "all"}
                  onClick={() => {
                    playAsmrSfx("tap");
                    setFreedomFilter("all");
                  }}
                  className={cn(
                    "min-h-[36px] shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition",
                    freedomFilter === "all"
                      ? "border-zinc-900 bg-zinc-950 text-white"
                      : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                  )}
                >
                  All Wall Posts
                </button>
                {FREEDOM_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    aria-pressed={freedomFilter === cat.id}
                    onClick={() => {
                      playAsmrSfx("tap");
                      setFreedomFilter(cat.id);
                    }}
                    className={cn(
                      "min-h-[36px] shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition",
                      freedomFilter === cat.id
                        ? cat.badgeClass
                        : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                    )}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Posts Feed List */}
          <div className="space-y-3 sm:space-y-3.5">
            <AnimatePresence initial={false} mode="popLayout">
              {filteredPosts.length === 0 ? (
                <motion.div
                  key="empty-feed"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="rounded-3xl border border-dashed border-zinc-300 bg-white p-8 text-center"
                >
                  <MessageCircle
                    aria-hidden="true"
                    className="mx-auto mb-2 h-6 w-6 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <p className="text-sm font-semibold text-zinc-900">
                    No posts match this filter yet
                  </p>
                  <p className="mt-1 text-xs text-zinc-600">
                    Be the first Angelite to drop an update here.
                  </p>
                </motion.div>
              ) : (
                filteredPosts.map((post) => {
                  const isAnon = Boolean(post.isAnonymous);
                  const categoryMeta = getCategoryMeta(post.category);
                  const isRepliesOpen = Boolean(openReplies[post.id]);
                  const isReposted = Boolean(repostedByMe[post.id]);
                  const activeReplyTarget = replyingTo[post.id] ?? null;
                  const replyThreads = isRepliesOpen
                    ? buildReplyThreads(post.replies)
                    : null;

                  return (
                    <motion.article
                      key={post.id}
                      id={`post-${post.id}`}
                      layout
                      initial={{ opacity: 0, y: -12, scale: 0.985 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.97 }}
                      transition={{
                        type: "spring",
                        stiffness: 380,
                        damping: 30,
                      }}
                      className="scroll-mt-24 rounded-3xl border border-zinc-200/80 bg-white p-3.5 shadow-2xs transition hover:border-zinc-300/90 sm:p-4"
                    >
                      {/* Post Header */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
                          {isAnon ? (
                            <div
                              aria-hidden="true"
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-950 text-white"
                            >
                              <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                            </div>
                          ) : (
                            <Image
                              src={post.authorAvatar}
                              alt={post.authorName}
                              width={40}
                              height={40}
                              unoptimized
                              className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                            />
                          )}

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="truncate text-sm font-semibold text-zinc-950">
                                {isAnon ? "Anonymous Angelite" : post.authorName}
                              </span>
                              {!isAnon && (
                                <span
                                  aria-label="Verified Angelite"
                                  title="Verified Angelite"
                                  className="inline-flex items-center text-emerald-700"
                                >
                                  <ShieldCheck
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                  />
                                </span>
                              )}
                            </div>
                            <p className="truncate text-xs text-zinc-600">
                              {post.authorHandle} · {post.authorCollege} · {post.createdAt}
                            </p>
                          </div>
                        </div>

                        {/* Subtle Category / Kind Label */}
                        <div className="flex shrink-0 items-center">
                          {post.kind === "freedom-wall" && (
                            <span className="text-[11px] font-medium text-zinc-600">
                              {categoryMeta.label}
                            </span>
                          )}
                          {post.kind === "snap" && (
                            <span className="text-[11px] font-medium text-zinc-600">
                              Snap
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Post Body */}
                      <div className="mt-3 space-y-3">
                        <p className="break-words text-sm leading-relaxed text-zinc-800 sm:text-[15px]">
                          {post.content}
                        </p>

                        {/* Optional Gradient Snap Card */}
                        {post.imageGradient && (
                          <div
                            className={cn(
                              "relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-inner sm:p-5",
                              post.imageGradient
                            )}
                          >
                            <div className="editorial-grid-bg pointer-events-none absolute inset-0 opacity-30" />
                            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/25 to-black/35" />
                            <div className="relative flex min-h-[140px] flex-col justify-between gap-4 sm:min-h-[168px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                                  <Camera
                                    aria-hidden="true"
                                    className="h-3 w-3 text-white"
                                    strokeWidth={1.5}
                                  />
                                  HAU Campus Snap
                                </span>
                                {post.campusSpot && (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                                    <MapPin aria-hidden="true" className="h-3 w-3" strokeWidth={1.5} />
                                    {post.campusSpot}
                                  </span>
                                )}
                              </div>
                              <div>
                                <p className="text-base font-bold tracking-tight text-white sm:text-lg">
                                  {post.imageLabel ?? "Live around HAU"}
                                </p>
                                <p className="mt-0.5 text-xs text-white/95">
                                  {isAnon
                                    ? "Anonymous Angelite"
                                    : `${post.authorName} (${post.authorCollege})`}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Inline Campus Spot & Clickable Hashtags */}
                        {(post.campusSpot ||
                          extractPostHashtags(post).length > 0) && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                            {post.campusSpot && (
                              <button
                                type="button"
                                aria-pressed={spotFilter === post.campusSpot}
                                aria-label={`Filter feed by ${post.campusSpot}`}
                                onClick={() => {
                                  playAsmrSfx("tap");
                                  const nextSpot =
                                    spotFilter === post.campusSpot
                                      ? null
                                      : post.campusSpot ?? null;
                                  setSpotFilter(nextSpot);
                                  setLiveAnnouncement(
                                    nextSpot
                                      ? `Filtered feed by ${nextSpot}.`
                                      : "Cleared campus spot filter."
                                  );
                                }}
                                className={cn(
                                  "inline-flex min-h-[32px] cursor-pointer items-center gap-1 font-medium transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                                  spotFilter === post.campusSpot
                                    ? "text-[#7B1113]"
                                    : "text-zinc-700 hover:text-zinc-950"
                                )}
                              >
                                <MapPin
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 text-[#7B1113]"
                                  strokeWidth={1.5}
                                />
                                <span>{post.campusSpot}</span>
                              </button>
                            )}
                            {extractPostHashtags(post).map((tag) => {
                              const tagSelected =
                                hashtagFilter?.toLowerCase() ===
                                tag.toLowerCase();
                              return (
                                <button
                                  key={`${post.id}-tag-${tag}`}
                                  type="button"
                                  aria-pressed={tagSelected}
                                  aria-label={`Filter feed by #${tag}`}
                                  onClick={() => {
                                    playAsmrSfx("tap");
                                    const nextTag = tagSelected ? null : tag;
                                    setHashtagFilter(nextTag);
                                    setLiveAnnouncement(
                                      nextTag
                                        ? `Filtered feed by #${nextTag}.`
                                        : "Cleared hashtag filter."
                                    );
                                  }}
                                  className={cn(
                                    "inline-flex min-h-[32px] cursor-pointer items-center rounded-md px-1 font-medium transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                                    tagSelected
                                      ? "font-semibold text-[#7B1113]"
                                      : "text-zinc-700 hover:text-[#7B1113]"
                                  )}
                                >
                                  #{tag}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {/* Action Bar */}
                      <div className="mt-3.5 flex flex-wrap items-center justify-between gap-1.5 border-t border-zinc-100 pt-2.5 sm:gap-2">
                        <div className="flex items-center gap-1 sm:gap-2">
                          {/* Like */}
                          <motion.button
                            type="button"
                            aria-pressed={Boolean(post.likedByMe)}
                            aria-label={`${post.likedByMe ? "Unlike" : "Like"} post (${post.likes} likes)`}
                            whileTap={{ scale: 0.88 }}
                            onClick={() => handleToggleLike(post.id)}
                            className={cn(
                              "inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition",
                              post.likedByMe
                                ? "bg-rose-50 text-rose-700"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            )}
                          >
                            <motion.span
                              animate={
                                post.likedByMe
                                  ? { scale: [1, 1.35, 1] }
                                  : { scale: 1 }
                              }
                              transition={{ duration: 0.25 }}
                            >
                              <Heart
                                aria-hidden="true"
                                className={cn(
                                  "h-4 w-4",
                                  post.likedByMe && "fill-rose-700 text-rose-700"
                                )}
                                strokeWidth={1.5}
                              />
                            </motion.span>
                            <span>{post.likes}</span>
                          </motion.button>

                          {/* Replies Toggle */}
                          <button
                            type="button"
                            aria-expanded={isRepliesOpen}
                            aria-controls={isRepliesOpen ? `replies-${post.id}` : undefined}
                            aria-label={`${isRepliesOpen ? "Hide" : "Show"} replies (${post.replies.length})`}
                            onClick={() => handleToggleReplies(post.id)}
                            className={cn(
                              "inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition",
                              isRepliesOpen
                                ? "bg-zinc-100 text-zinc-950"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            )}
                          >
                            <MessageCircle
                              aria-hidden="true"
                              className="h-4 w-4"
                              strokeWidth={1.5}
                            />
                            <span>{post.replies.length}</span>
                          </button>

                          {/* Repost */}
                          <motion.button
                            type="button"
                            aria-pressed={isReposted}
                            aria-label={`${isReposted ? "Undo repost" : "Repost"} (${post.reposts} reposts)`}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => handleToggleRepost(post.id)}
                            className={cn(
                              "inline-flex min-h-[40px] min-w-[40px] items-center justify-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition",
                              isReposted
                                ? "bg-emerald-50 text-emerald-800"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            )}
                          >
                            <Repeat2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                            <span>{post.reposts}</span>
                          </motion.button>

                          {/* Bookmark */}
                          <motion.button
                            type="button"
                            aria-pressed={Boolean(post.bookmarked)}
                            whileTap={{ scale: 0.88 }}
                            onClick={() => handleToggleBookmark(post.id)}
                            aria-label={post.bookmarked ? "Remove bookmark" : "Bookmark post"}
                            className={cn(
                              "inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-full p-2 transition",
                              post.bookmarked
                                ? "bg-amber-50 text-amber-800"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            )}
                          >
                            <Bookmark
                              aria-hidden="true"
                              className={cn(
                                "h-4 w-4",
                                post.bookmarked &&
                                  "fill-amber-600 text-amber-800"
                              )}
                              strokeWidth={1.5}
                            />
                          </motion.button>
                        </div>

                        {/* Share Post Button */}
                        <button
                          type="button"
                          aria-label={`Share post by ${isAnon ? "Anonymous Angelite" : post.authorName}`}
                          onClick={() => {
                            playAsmrSfx("click");
                            setShareModalPost(post);
                          }}
                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] active:scale-95 sm:min-h-[40px]"
                        >
                          <Share2
                            aria-hidden="true"
                            className="h-4 w-4"
                            strokeWidth={1.5}
                          />
                          <span>Share</span>
                        </button>
                      </div>

                      {/* Expandable Inline Replies Drawer */}
                      <AnimatePresence>
                        {isRepliesOpen && replyThreads && (
                          <motion.div
                            id={`replies-${post.id}`}
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            transition={{ duration: 0.22 }}
                            className="overflow-hidden"
                          >
                            <div className="mt-3 space-y-2.5 border-t border-zinc-100 pt-3">
                              {post.replies.length === 0 ? (
                                <p className="text-xs text-zinc-600">
                                  No replies yet. Start the conversation!
                                </p>
                              ) : (
                                <div className="space-y-2">
                                  {replyThreads.topLevel.map((reply) => {
                                    const children =
                                      replyThreads.childrenByParent.get(
                                        reply.id
                                      ) ?? [];
                                    return (
                                      <div key={reply.id}>
                                        <ReplyItemRow
                                          reply={reply}
                                          isNested={false}
                                          onToggleLike={(replyId) =>
                                            handleToggleReplyLike(
                                              post.id,
                                              replyId
                                            )
                                          }
                                          onStartReply={(targetReply) =>
                                            handleStartReplyToComment(
                                              post.id,
                                              targetReply
                                            )
                                          }
                                        />
                                        {children.length > 0 && (
                                          <div className="mt-2 ml-4 space-y-2 border-l-2 border-zinc-200 pl-3 sm:ml-7">
                                            {children.map((child) => (
                                              <ReplyItemRow
                                                key={child.id}
                                                reply={child}
                                                isNested={true}
                                                onToggleLike={(replyId) =>
                                                  handleToggleReplyLike(
                                                    post.id,
                                                    replyId
                                                  )
                                                }
                                                onStartReply={(targetReply) =>
                                                  handleStartReplyToComment(
                                                    post.id,
                                                    targetReply
                                                  )
                                                }
                                              />
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    );
                                  })}
                                </div>
                              )}

                              {activeReplyTarget && (
                                <div className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-700">
                                  <span className="truncate font-medium">
                                    Replying to {activeReplyTarget.handle}
                                  </span>
                                  <button
                                    type="button"
                                    aria-label="Cancel reply"
                                    onClick={() => {
                                      playAsmrSfx("tap");
                                      setReplyingTo((prev) => ({
                                        ...prev,
                                        [post.id]: null,
                                      }));
                                    }}
                                    className="flex min-h-[36px] min-w-[36px] shrink-0 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-200/70 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                  >
                                    <X
                                      aria-hidden="true"
                                      className="h-3.5 w-3.5"
                                      strokeWidth={1.5}
                                    />
                                  </button>
                                </div>
                              )}

                              <form
                                aria-label={
                                  activeReplyTarget
                                    ? `Write a reply to ${activeReplyTarget.authorName}`
                                    : `Write a reply to ${isAnon ? "Anonymous Angelite" : post.authorName}`
                                }
                                onSubmit={(e) => handleSubmitReply(e, post.id)}
                                className="flex items-center gap-2"
                              >
                                <Image
                                  src={currentUser.avatarUrl}
                                  alt={currentUser.firstName}
                                  width={28}
                                  height={28}
                                  unoptimized
                                  className="h-7 w-7 shrink-0 rounded-full object-cover"
                                />
                                <input
                                  id={`reply-input-${post.id}`}
                                  type="text"
                                  aria-label="Reply text"
                                  value={replyDrafts[post.id] ?? ""}
                                  onChange={(e) =>
                                    setReplyDrafts((prev) => ({
                                      ...prev,
                                      [post.id]: e.target.value,
                                    }))
                                  }
                                  placeholder={
                                    activeReplyTarget
                                      ? `Reply to ${activeReplyTarget.handle}...`
                                      : "Write a reply..."
                                  }
                                  className="min-h-[44px] min-w-0 flex-1 rounded-full border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-base text-zinc-900 placeholder:text-zinc-500 outline-none focus:border-zinc-900 focus:bg-white sm:min-h-[38px] sm:py-1.5 sm:text-xs"
                                />
                                <button
                                  type="submit"
                                  disabled={!(replyDrafts[post.id] ?? "").trim()}
                                  className="inline-flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-full bg-zinc-950 text-white transition hover:bg-zinc-800 active:scale-95 disabled:opacity-40 sm:min-h-[38px] sm:min-w-[38px]"
                                  aria-label="Submit reply"
                                >
                                  <Send
                                    aria-hidden="true"
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                  />
                                </button>
                              </form>
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.article>
                  );
                })
              )}
            </AnimatePresence>
          </div>
        </section>

        {/* Sticky Right Campus Pulse Rail (lg+ Desktop) */}
        <aside
          aria-label="Campus highlights"
          className="sticky top-6 hidden w-80 shrink-0 space-y-4 lg:block xl:w-[336px]"
        >
          {/* 1. Quick Tap ID Card */}
          <Link
            href="/tap-id"
            onClick={() => playAsmrSfx("click")}
            className="group block rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-2xs transition hover:border-[#7B1113]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#7B1113] text-white shadow-xs"
                >
                  <IdCard className="h-5 w-5" strokeWidth={1.5} />
                </span>
                <div>
                  <h2 className="text-sm font-bold text-zinc-950">
                    Quick Tap ID
                  </h2>
                  <p className="text-xs font-medium tabular-nums text-zinc-700">
                    {currentUser.rfidTagId ?? "HAU-2026-0418"}
                  </p>
                </div>
              </div>
              <ArrowUpRight
                aria-hidden="true"
                className="h-4 w-4 text-zinc-600 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#7B1113]"
                strokeWidth={1.5}
              />
            </div>

            <div className="mt-3 flex items-center justify-between rounded-2xl bg-zinc-50 px-3 py-2">
              <div className="flex -space-x-2">
                {SEED_TAP_STUDENTS.map((stu) => (
                  <Image
                    key={stu.id}
                    src={stu.avatarUrl}
                    alt={stu.firstName}
                    width={26}
                    height={26}
                    unoptimized
                    className="h-6 w-6 rounded-full border-2 border-white object-cover"
                  />
                ))}
              </div>
              <span className="text-xs font-medium tabular-nums text-zinc-700">
                {SEED_TAP_STUDENTS.length} verified nearby
              </span>
            </div>
          </Link>

          {/* 2. Top Music Twin Match Card */}
          <Link
            href="/music"
            onClick={() => playAsmrSfx("click")}
            className="group block rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-2xs transition hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-2 text-sm font-bold text-zinc-950">
                <Music2 aria-hidden="true" className="h-4 w-4 text-emerald-700" strokeWidth={1.5} />
                Top Music Twin
              </h2>
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-bold tabular-nums text-emerald-800">
                {topMusicTwin.matchPercent}% Match
              </span>
            </div>

            <div className="mt-3 flex items-center gap-3">
              <Image
                src={topMusicTwin.avatarUrl}
                alt={topMusicTwin.name}
                width={44}
                height={44}
                unoptimized
                className="h-11 w-11 rounded-full object-cover ring-1 ring-zinc-200"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-zinc-950">
                  {topMusicTwin.name}
                </p>
                <p className="truncate text-xs text-zinc-600">
                  {topMusicTwin.college} · {topMusicTwin.listeningAura}
                </p>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2.5 rounded-2xl bg-zinc-950 p-2.5 text-white">
              <div
                aria-hidden="true"
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br",
                  topMusicTwin.topTrack.albumColor
                )}
              >
                <Music2 className="h-4 w-4 text-white" strokeWidth={1.5} />
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold">
                  {topMusicTwin.topTrack.title}
                </p>
                <p className="truncate text-xs text-zinc-200">
                  {topMusicTwin.topTrack.artist}
                </p>
              </div>
              <ArrowUpRight
                aria-hidden="true"
                className="h-4 w-4 shrink-0 text-zinc-300 transition group-hover:text-white"
                strokeWidth={1.5}
              />
            </div>
          </Link>

          {/* 3. Trending Posts by Hashtag Engagement */}
          <section
            aria-labelledby="trending-posts-heading"
            className="rounded-3xl border border-zinc-200 bg-white p-4 shadow-2xs"
          >
            <div className="mb-3 flex items-center justify-between">
              <h2
                id="trending-posts-heading"
                className="inline-flex items-center gap-2 text-sm font-bold text-zinc-950"
              >
                <Flame aria-hidden="true" className="h-4 w-4 text-amber-700" strokeWidth={1.5} />
                Trending Posts
              </h2>
              {hashtagFilter && (
                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("tap");
                    setHashtagFilter(null);
                    setLiveAnnouncement("Cleared hashtag filter.");
                  }}
                  className="min-h-[44px] min-w-[44px] cursor-pointer rounded-xl px-2.5 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/10 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  Clear
                </button>
              )}
            </div>

            {trendingHashtags.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-4 text-center text-xs text-zinc-700">
                Add a hashtag to your post to start a campus trend.
              </p>
            ) : (
              <ol className="space-y-1.5">
                {trendingHashtags.map((item, idx) => {
                  const active =
                    hashtagFilter?.toLowerCase() === item.tag.toLowerCase();
                  return (
                    <li key={item.tag}>
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playAsmrSfx("tap");
                          const nextTag = active ? null : item.tag;
                          setHashtagFilter(nextTag);
                          setLiveAnnouncement(
                            nextTag
                              ? `Filtered feed by #${nextTag}.`
                              : "Cleared hashtag filter."
                          );
                        }}
                        className={cn(
                          "flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-2xl border px-3 py-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                          active
                            ? "border-[#7B1113]/40 bg-[#7B1113]/8 text-[#7B1113]"
                            : "border-transparent text-zinc-900 hover:border-zinc-200 hover:bg-zinc-50"
                        )}
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span
                            className={cn(
                              "w-5 shrink-0 pt-0.5 text-sm font-semibold tabular-nums",
                              active ? "text-[#7B1113]" : "text-zinc-700"
                            )}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold">
                              #{item.tag}
                            </p>
                            <p
                              className={cn(
                                "text-xs tabular-nums",
                                active ? "text-[#7B1113]" : "text-zinc-600"
                              )}
                            >
                              {item.likes} {item.likes === 1 ? "like" : "likes"} ·{" "}
                              {item.comments}{" "}
                              {item.comments === 1 ? "comment" : "comments"}
                            </p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            "shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold tabular-nums",
                            active
                              ? "bg-[#7B1113] text-white"
                              : "bg-zinc-100 text-zinc-800"
                          )}
                        >
                          {item.postCount}{" "}
                          {item.postCount === 1 ? "post" : "posts"}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            )}
          </section>

          {/* 4. Upcoming Event Preview */}
          <Link
            href="/campus"
            onClick={() => playAsmrSfx("click")}
            className="group block overflow-hidden rounded-3xl border border-zinc-200/80 bg-white shadow-2xs transition hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            <div
              className={cn(
                "relative bg-gradient-to-br p-4 text-white",
                featuredEvent.bannerGradient
              )}
            >
              <div className="pointer-events-none absolute inset-0 bg-black/25" />
              <div className="relative">
                <div className="flex items-center justify-between text-xs font-medium text-white">
                  <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 backdrop-blur-xs">
                    <Calendar aria-hidden="true" className="h-3 w-3" strokeWidth={1.5} />
                    {featuredEvent.dateLabel}
                  </span>
                  <span>{featuredEvent.college}</span>
                </div>
                <h2 className="mt-2.5 text-sm font-bold leading-snug text-white">
                  {featuredEvent.title}
                </h2>
              </div>
            </div>
            <div className="space-y-2 p-3.5">
              <div className="flex items-center gap-1.5 text-xs text-zinc-700">
                <Clock aria-hidden="true" className="h-3.5 w-3.5 text-zinc-600" strokeWidth={1.5} />
                <span>{featuredEvent.timeLabel}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-700">
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Users
                    aria-hidden="true"
                    className="h-3.5 w-3.5 text-emerald-700"
                    strokeWidth={1.5}
                  />
                  <span>{featuredEvent.goingCount} Angelites going</span>
                </span>
                <span className="inline-flex items-center gap-0.5 font-semibold text-[#7B1113] group-hover:underline">
                  Explore
                  <ArrowUpRight aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                </span>
              </div>
            </div>
          </Link>
        </aside>
      </div>

      {/* Full-Canvas IG-Style Story Composer Modal */}
      <AnimatePresence>
        {addSnapOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-0 backdrop-blur-md sm:p-4"
            onClick={() => {
              setSnapToolPanel(null);
              setAddSnapOpen(false);
            }}
          >
            <motion.form
              role="dialog"
              aria-modal="true"
              aria-labelledby="add-snap-modal-title"
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.96, y: 12 }
              }
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 10 }
              }
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={handleAddSnapSubmit}
              className={cn(
                "relative flex h-dvh w-full flex-col justify-between overflow-hidden bg-gradient-to-br text-white shadow-2xl sm:h-[min(90dvh,760px)] sm:max-w-[420px] sm:rounded-[2rem] sm:border sm:border-white/15",
                snapGradient
              )}
            >
              <h2 id="add-snap-modal-title" className="sr-only">
                Create Campus Story
              </h2>

              <input
                ref={snapFileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={handleSnapPhotoChange}
              />

              {/* Full-Screen Story Photo Layer */}
              {snapPhotoUrl && (
                <Image
                  src={snapPhotoUrl}
                  alt="Story photo preview"
                  fill
                  sizes="(max-width: 640px) 100vw, 420px"
                  unoptimized
                  className={
                    snapPhotoFit === "contain"
                      ? "object-contain"
                      : "object-cover"
                  }
                />
              )}

              {/* Legibility Scrims */}
              <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-black/75" />

              {/* Floating Top IG Toolbar */}
              <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("tap");
                    setSnapToolPanel(null);
                    setAddSnapOpen(false);
                  }}
                  aria-label="Close story composer"
                  className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={snapPhotoUploading}
                    aria-busy={snapPhotoUploading}
                    aria-label={snapPhotoUrl ? "Change photo" : "Upload photo"}
                    title={snapPhotoUrl ? "Change photo" : "Upload photo"}
                    onClick={() => {
                      playAsmrSfx("click");
                      snapFileInputRef.current?.click();
                    }}
                    className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
                  >
                    <ImagePlus aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                  </button>

                  {snapPhotoUrl && (
                    <>
                      <button
                        type="button"
                        aria-label={
                          snapPhotoFit === "cover"
                            ? "Fit full photo inside frame"
                            : "Fill story frame with photo"
                        }
                        title={
                          snapPhotoFit === "cover" ? "Fit photo" : "Fill frame"
                        }
                        onClick={() => {
                          playAsmrSfx("tap");
                          setSnapPhotoFit((prev) =>
                            prev === "cover" ? "contain" : "cover"
                          );
                        }}
                        className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        {snapPhotoFit === "cover" ? (
                          <Minimize2
                            aria-hidden="true"
                            className="h-4.5 w-4.5"
                            strokeWidth={1.5}
                          />
                        ) : (
                          <Maximize2
                            aria-hidden="true"
                            className="h-4.5 w-4.5"
                            strokeWidth={1.5}
                          />
                        )}
                      </button>

                      <button
                        type="button"
                        aria-label="Remove uploaded photo"
                        title="Remove photo"
                        onClick={() => {
                          playAsmrSfx("tap");
                          setSnapPhotoUrl(null);
                          setSnapPhotoError(null);
                          setSnapPhotoFit("cover");
                        }}
                        className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-md transition hover:bg-rose-600/80 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        <Trash2
                          aria-hidden="true"
                          className="h-4.5 w-4.5"
                          strokeWidth={1.5}
                        />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    aria-pressed={snapToolPanel === "location"}
                    aria-label="Choose campus location sticker"
                    title="Campus spot"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setSnapToolPanel((prev) =>
                        prev === "location" ? null : "location"
                      );
                    }}
                    className={cn(
                      "flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-white",
                      snapToolPanel === "location"
                        ? "bg-white text-zinc-950"
                        : "bg-black/45 text-white hover:bg-black/65"
                    )}
                  >
                    <MapPin aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                  </button>

                  <button
                    type="button"
                    aria-pressed={snapToolPanel === "theme"}
                    aria-label="Choose backdrop gradient"
                    title="Backdrop gradient"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setSnapToolPanel((prev) =>
                        prev === "theme" ? null : "theme"
                      );
                    }}
                    className={cn(
                      "flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-white",
                      snapToolPanel === "theme"
                        ? "bg-white text-zinc-950"
                        : "bg-black/45 text-white hover:bg-black/65"
                    )}
                  >
                    <Palette aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                  </button>
                </div>
              </div>

              {/* On-Canvas Center Stage */}
              <div className="relative z-10 flex flex-1 flex-col items-center justify-center gap-4 px-5">
                {!snapPhotoUrl && (
                  <button
                    type="button"
                    disabled={snapPhotoUploading}
                    onClick={() => {
                      playAsmrSfx("click");
                      snapFileInputRef.current?.click();
                    }}
                    className="inline-flex min-h-[48px] cursor-pointer items-center gap-2 rounded-full border border-white/30 bg-black/35 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-md transition hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
                  >
                    <ImagePlus aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                    <span>
                      {snapPhotoUploading
                        ? "Uploading photo..."
                        : "Tap to upload a photo"}
                    </span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("tap");
                    setSnapToolPanel((prev) =>
                      prev === "location" ? null : "location"
                    );
                  }}
                  aria-label={`Change campus location sticker, currently ${snapSpot}`}
                  className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-white/25 bg-black/45 px-3.5 py-1.5 text-xs font-semibold text-white backdrop-blur-md transition hover:bg-black/65 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <MapPin aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{snapSpot}</span>
                </button>

                <textarea
                  rows={2}
                  aria-label="Story caption"
                  value={snapCaption}
                  onChange={(e) => setSnapCaption(e.target.value)}
                  placeholder={
                    snapPhotoUrl
                      ? "Add a caption (optional)..."
                      : "Type something for your campus story..."
                  }
                  className="w-full max-w-[340px] resize-none rounded-2xl border border-white/20 bg-black/35 px-4 py-3 text-center text-base font-semibold leading-snug text-white placeholder:text-white/75 backdrop-blur-xs outline-none transition focus:border-white/60 focus:bg-black/55"
                />
              </div>

              {/* Floating Bottom Controls */}
              <div className="relative z-20 space-y-3 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
                {snapPhotoUploading && (
                  <p className="rounded-xl bg-black/55 px-3 py-2 text-center text-xs font-medium text-white backdrop-blur-md">
                    Uploading your story photo...
                  </p>
                )}

                {snapPhotoError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-300/40 bg-rose-950/85 px-3 py-2 text-center text-xs font-medium text-white backdrop-blur-md"
                  >
                    {snapPhotoError}
                  </p>
                )}

                {snapToolPanel === "location" && (
                  <div className="rounded-2xl border border-zinc-200 bg-white p-3 text-zinc-950 shadow-xl">
                    <div className="mb-1.5 flex items-center justify-between">
                      <span className="text-xs font-semibold text-zinc-800">
                        Campus Spot Sticker
                      </span>
                      <button
                        type="button"
                        onClick={() => setSnapToolPanel(null)}
                        className="cursor-pointer text-xs font-semibold text-[#7B1113] hover:underline"
                      >
                        Done
                      </button>
                    </div>
                    <LocationPicker
                      value={snapSpot}
                      onChange={(spot) => {
                        setSnapSpot(spot);
                        setSnapToolPanel(null);
                      }}
                      variant="field"
                      ariaLabel="Select or type story campus spot"
                    />
                  </div>
                )}

                {(snapToolPanel === "theme" || !snapPhotoUrl) && (
                  <div
                    role="group"
                    aria-label="Backdrop Gradient"
                    className="flex items-center justify-center gap-2.5 rounded-2xl bg-black/40 p-2.5 backdrop-blur-md"
                  >
                    {SNAP_GRADIENTS.map((item) => {
                      const selected = snapGradient === item.gradient;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => {
                            playAsmrSfx("tap");
                            setSnapGradient(item.gradient);
                          }}
                          className={cn(
                            "h-10 w-10 cursor-pointer rounded-full bg-gradient-to-br transition focus-visible:outline-2 focus-visible:outline-white",
                            item.gradient,
                            selected
                              ? "ring-2 ring-white ring-offset-2 ring-offset-black/50"
                              : "opacity-80 hover:opacity-100"
                          )}
                          aria-label={item.label}
                        />
                      );
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-black/45 px-3 py-1.5 backdrop-blur-md">
                    <Image
                      src={currentUser.avatarUrl}
                      alt={currentUser.firstName}
                      width={28}
                      height={28}
                      unoptimized
                      className="h-7 w-7 rounded-full border border-white/60 object-cover"
                    />
                    <span className="text-xs font-semibold text-white">
                      Your story
                    </span>
                  </div>

                  <button
                    type="submit"
                    disabled={
                      snapPhotoUploading ||
                      (!snapCaption.trim() && !snapPhotoUrl)
                    }
                    className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-zinc-950 shadow-lg transition hover:bg-zinc-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <Send aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                    <span>Share to Story</span>
                  </button>
                </div>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Full-Screen Animated Story Viewer Modal */}
      <AnimatePresence>
        {activeStory && activeStoryIndex !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 p-0 backdrop-blur-lg sm:p-6"
            onClick={closeStoryViewer}
          >
            <motion.div
              key={activeStory.id}
              role="dialog"
              aria-modal="true"
              aria-label={`${activeStory.authorName}'s campus story`}
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              drag="x"
              dragConstraints={{ left: 0, right: 0 }}
              dragElastic={0.22}
              onDragEnd={handleStoryDragEnd}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "relative flex h-full w-full max-w-md cursor-grab flex-col justify-between overflow-hidden bg-gradient-to-br p-5 text-white shadow-2xl active:cursor-grabbing sm:h-[82vh] sm:max-h-[740px] sm:rounded-3xl",
                activeStory.mediaGradient
              )}
            >
              {activeStory.mediaUrl && (
                <>
                  <Image
                    src={activeStory.mediaUrl}
                    alt={
                      activeStory.caption ||
                      `${activeStory.authorName}'s campus story`
                    }
                    fill
                    sizes="(max-width: 768px) 100vw, 448px"
                    unoptimized
                    className="pointer-events-none object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-black/15 to-black/70" />
                </>
              )}
              {/* Top Progress Bars + Author Header */}
              <div className="relative z-20 space-y-3">
                <div
                  aria-hidden="true"
                  className="grid gap-1.5"
                  style={{ gridTemplateColumns: `repeat(${stories.length}, minmax(0, 1fr))` }}
                >
                  {stories.map((story, idx) => {
                    const isPast = idx < activeStoryIndex;
                    const isCurrent = idx === activeStoryIndex;
                    return (
                      <div
                        key={story.id}
                        className="h-1 overflow-hidden rounded-full bg-white/30"
                      >
                        {isPast && <div className="h-full w-full bg-white" />}
                        {isCurrent && (
                          <motion.div
                            key={`progress-${story.id}-${activeStoryIndex}`}
                            initial={{ width: storyPaused || prefersReducedMotion ? "100%" : "0%" }}
                            animate={{ width: "100%" }}
                            transition={{
                              duration: storyPaused || prefersReducedMotion ? 0 : 5.5,
                              ease: "linear",
                            }}
                            className="h-full bg-white"
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Image
                      src={activeStory.avatarUrl}
                      alt={activeStory.authorName}
                      width={38}
                      height={38}
                      unoptimized
                      className="h-9 w-9 shrink-0 rounded-full border border-white/60 object-cover"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="truncate text-sm font-bold text-white">
                          {activeStory.authorName}
                        </p>
                        <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white">
                          {activeStory.college}
                        </span>
                      </div>
                      <p className="truncate text-xs text-white/90">
                        {activeStory.handle} · {activeStory.postedAt}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <button
                      type="button"
                      aria-pressed={storyPaused}
                      aria-label={storyPaused ? "Resume story" : "Pause story"}
                      onClick={() => {
                        playAsmrSfx("tap");
                        setStoryPaused((prev) => !prev);
                      }}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      {storyPaused ? (
                        <Play aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                      ) : (
                        <Pause aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={closeStoryViewer}
                      aria-label="Close story viewer"
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                    </button>
                  </div>
                </div>

                <div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-black/40 px-3 py-1 text-xs font-medium text-white backdrop-blur-md">
                    <MapPin aria-hidden="true" className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.5} />
                    {activeStory.campusSpot}
                  </span>
                </div>
              </div>

              {/* Left / Right Tap Navigation Zones */}
              <div className="absolute inset-y-24 inset-x-0 z-10 grid grid-cols-2">
                <button
                  type="button"
                  aria-label="Previous story"
                  onClick={() => {
                    playAsmrSfx("tap");
                    goToPrevStory();
                  }}
                  className="flex items-center justify-start pl-2 text-white/0 transition hover:text-white/90 focus-visible:text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ChevronLeft aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} />
                </button>
                <button
                  type="button"
                  aria-label="Next story"
                  onClick={() => {
                    playAsmrSfx("tap");
                    goToNextStory();
                  }}
                  className="flex items-center justify-end pr-2 text-white/0 transition hover:text-white/90 focus-visible:text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ChevronRight aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} />
                </button>
              </div>

              {/* Floating Icon Reaction Bursts */}
              <div className="pointer-events-none absolute right-6 bottom-28 z-30 flex flex-col items-center">
                <AnimatePresence>
                  {floatingReactions.map((item) => {
                    const meta = getReactionMeta(item.reactionId);
                    const ReactionIcon = meta.icon;
                    return (
                      <motion.span
                        key={item.id}
                        initial={{ opacity: 0, y: 16, scale: 0.7 }}
                        animate={{ opacity: 1, y: -90, scale: 1.35 }}
                        exit={{ opacity: 0, y: -130 }}
                        transition={{ duration: 0.85, ease: "easeOut" }}
                        className="rounded-full bg-black/30 p-2 backdrop-blur-xs"
                      >
                        <ReactionIcon
                          className={cn("h-5 w-5", meta.accentClass)}
                          strokeWidth={1.5}
                        />
                      </motion.span>
                    );
                  })}
                </AnimatePresence>
              </div>

              {/* Story Caption + Quick Icon / Heart Reactions */}
              <div className="relative z-20 space-y-4">
                {activeStory.caption.trim() && (
                  <div className="rounded-2xl bg-black/45 p-4 backdrop-blur-md">
                    <p className="text-base font-medium leading-relaxed text-white">
                      {activeStory.caption}
                    </p>
                  </div>
                )}

                <div className="flex items-center justify-between gap-2 rounded-full bg-black/45 px-3 py-2 backdrop-blur-md">
                  <div className="flex items-center gap-1">
                    {STORY_REACTIONS.map((reaction) => {
                      const ReactionIcon = reaction.icon;
                      return (
                        <motion.button
                          key={reaction.id}
                          type="button"
                          aria-label={reaction.label}
                          title={reaction.label}
                          whileTap={{ scale: 1.25 }}
                          onClick={() => handleStoryReact(reaction.id)}
                          className="flex h-10 w-10 items-center justify-center rounded-full transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
                        >
                          <ReactionIcon
                            aria-hidden="true"
                            className={cn("h-4 w-4", reaction.accentClass)}
                            strokeWidth={1.5}
                          />
                        </motion.button>
                      );
                    })}
                  </div>

                  <motion.button
                    type="button"
                    aria-label={`React with love (${storyReactionCounts[activeStory.id] ?? 0} reactions)`}
                    whileTap={{ scale: 0.9 }}
                    onClick={() => handleStoryReact("heart")}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white/20 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/30 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <Heart
                      aria-hidden="true"
                      className="h-4 w-4 fill-rose-400 text-rose-400"
                      strokeWidth={1.5}
                    />
                    <span>{storyReactionCounts[activeStory.id] ?? 0}</span>
                  </motion.button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Share Post Modal */}
      <SharePostModal
        post={shareModalPost}
        isReposted={
          shareModalPost ? Boolean(repostedByMe[shareModalPost.id]) : false
        }
        onClose={() => setShareModalPost(null)}
        onToggleRepost={handleToggleRepost}
        onAnnounce={setLiveAnnouncement}
      />
    </div>
  );
}
