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
  type Variants,
} from "framer-motion";
import {
  ArrowUpRight,
  Bookmark,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coffee,
  EyeOff,
  Flame,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Repeat2,
  Send,
  Share2,
  ShieldCheck,
  Star,
  ThumbsUp,
  Users,
  X,
} from "lucide-react";
import { CreatePostModal } from "@/components/CreatePostModal";
import { HolographicMusicTwinCard } from "@/components/HolographicMusicTwinCard";
import { CampusSnapCard } from "@/components/MediaLightbox";
import { PostMediaViewer } from "@/components/PostMediaViewer";
import {
  PostOwnerMenu,
  PostVisibilityBadge,
} from "@/components/PostOwnerMenu";
import { SharePostModal } from "@/components/SharePostModal";
import {
  FeedPostsSkeleton,
  SkeletonReveal,
} from "@/components/SkeletonReveal";
import { StoryComposerModal } from "@/components/StoryComposerModal";
import { rankRandomizedFeedPosts } from "@/lib/feedAlgorithm";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import {
  DEMO_USER_PROFILE,
  SEED_CAMPUS_EVENTS,
  SEED_POSTS,
  SEED_STORIES,
} from "@/lib/db";
import {
  cn,
  extractPostHashtags,
  getStoredProfile,
  playAsmrSfx,
  profileHrefFromHandle,
  subscribeStoredProfile,
  tokenizeHashtagText,
} from "@/lib/utils";
import type {
  FeedPost,
  MusicTwinProfile,
  PostReply,
  PostVisibility,
  StoryItem,
} from "@/types";

const STORY_DURATION_MS = 5500;
const STORY_LONG_PRESS_MS = 180;
const STORY_HOLD_MOVE_TOLERANCE_PX = 12;
const SEEN_STORIES_STORAGE_KEY = "haumeyt_seen_stories_v1";
const MAX_SEEN_STORIES = 200;

function readSeenStoryIds(): Set<string> {
  if (typeof window === "undefined") return new Set<string>();
  try {
    const raw = window.localStorage.getItem(SEEN_STORIES_STORAGE_KEY);
    if (!raw) return new Set<string>();
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return new Set<string>();
    return new Set(
      parsed.filter((item): item is string => typeof item === "string" && item.length > 0)
    );
  } catch {
    return new Set<string>();
  }
}

function writeSeenStoryIds(ids: Set<string>): void {
  if (typeof window === "undefined") return;
  try {
    const list = Array.from(ids);
    const trimmed =
      list.length > MAX_SEEN_STORIES ? list.slice(list.length - MAX_SEEN_STORIES) : list;
    window.localStorage.setItem(SEEN_STORIES_STORAGE_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors safely.
  }
}

const STORY_SLIDE_VARIANTS: Variants = {
  enter: (dir: 1 | -1) => ({
    x: dir > 0 ? "100%" : "-100%",
    opacity: 0.78,
    scale: 0.96,
    rotateY: dir > 0 ? 10 : -10,
  }),
  center: {
    x: "0%",
    opacity: 1,
    scale: 1,
    rotateY: 0,
  },
  exit: (dir: 1 | -1) => ({
    x: dir > 0 ? "-100%" : "100%",
    opacity: 0.65,
    scale: 0.96,
    rotateY: dir > 0 ? -10 : 10,
  }),
};

const STORY_REDUCED_VARIANTS: Variants = {
  enter: {
    x: "0%",
    opacity: 0,
    scale: 1,
    rotateY: 0,
  },
  center: {
    x: "0%",
    opacity: 1,
    scale: 1,
    rotateY: 0,
  },
  exit: {
    x: "0%",
    opacity: 0,
    scale: 1,
    rotateY: 0,
  },
};

type FeedTab = "for-you" | "freedom-wall" | "snap";

const FEED_TABS: Array<{ id: FeedTab; label: string }> = [
  { id: "for-you", label: "For You" },
  { id: "freedom-wall", label: "Freedom Wall" },
  { id: "snap", label: "Campus Snaps" },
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

interface StoryGroup {
  authorKey: string;
  authorName: string;
  handle: string;
  avatarUrl: string;
  isCurrentUser: boolean;
  items: StoryItem[];
  hasUnseen: boolean;
}

interface ActiveStoryViewerState {
  groupKey: string;
  itemIndex: number;
}

let nextOptimisticReplySeq = 0;

function parsePostDeepLinkFromLocation(): {
  postId: string | null;
  replyId: string | null;
} {
  if (typeof window === "undefined") {
    return { postId: null, replyId: null };
  }
  const params = new URLSearchParams(window.location.search);
  let postId = params.get("post")?.trim() || null;
  const replyId = params.get("reply")?.trim() || null;

  if (!postId && window.location.hash.startsWith("#post-")) {
    try {
      postId =
        decodeURIComponent(window.location.hash.slice("#post-".length)).trim() ||
        null;
    } catch {
      postId = window.location.hash.slice("#post-".length).trim() || null;
    }
  }

  return { postId, replyId };
}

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
  highlighted = false,
  onToggleLike,
  onStartReply,
}: {
  reply: PostReply;
  isNested: boolean;
  highlighted?: boolean;
  onToggleLike: (replyId: string) => void;
  onStartReply: (reply: PostReply) => void;
}) {
  const replyLikes = reply.likes ?? 0;

  return (
    <div
      id={`reply-${reply.id}`}
      className={cn(
        "flex scroll-mt-28 items-start gap-2.5 rounded-2xl px-3 py-2.5 transition-shadow",
        highlighted
          ? "bg-[#7B1113]/[0.07] ring-2 ring-[#7B1113]/50"
          : isNested
            ? "bg-zinc-100/80"
            : "bg-zinc-50"
      )}
    >
      <Link
        href={profileHrefFromHandle(reply.handle)}
        onClick={() => playAsmrSfx("tap")}
        className="mt-0.5 shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
      >
        <Image
          src={reply.avatarUrl}
          alt={reply.authorName}
          width={26}
          height={26}
          unoptimized={shouldUnoptimizeImage(reply.avatarUrl)}
          className="h-6 w-6 rounded-full object-cover"
        />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          <Link
            href={profileHrefFromHandle(reply.handle)}
            onClick={() => playAsmrSfx("tap")}
            className="text-xs font-semibold text-zinc-900 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            {reply.authorName}
          </Link>
          <span className="text-[11px] text-zinc-600">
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
          <p className="mt-0.5 text-[11px] font-medium text-zinc-600">
            Replying to {reply.replyToHandle}
          </p>
        )}

        <p className="mt-1 whitespace-pre-wrap break-words text-xs leading-relaxed text-zinc-800">
          {tokenizeHashtagText(reply.text, false).map((seg, segIdx) =>
            seg.type === "hashtag" ? (
              <span
                key={`${reply.id}-tag-${segIdx}`}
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

  // Stories state (grouped per author like Instagram & Facebook)
  const [stories, setStories] = useState<StoryItem[]>(SEED_STORIES);
  const [seenStoryIds, setSeenStoryIds] = useState<Set<string>>(() => new Set());
  const seenStoryIdsRef = useRef<Set<string>>(new Set());
  const [activeViewer, setActiveViewer] =
    useState<ActiveStoryViewerState | null>(null);
  const [frozenStoryOrder, setFrozenStoryOrder] = useState<string[] | null>(
    null
  );
  const isViewerOpen = activeViewer !== null;
  const [storyPaused, setStoryPaused] = useState(false);
  const [storyHoldPaused, setStoryHoldPaused] = useState(false);
  const [storySlideDirection, setStorySlideDirection] = useState<1 | -1>(1);
  const isStoryEffectivelyPaused = storyPaused || storyHoldPaused;
  const storyElapsedRef = useRef(0);
  const storyProgressBarMapRef = useRef<Map<string, HTMLDivElement>>(new Map());
  const storyHoldTimerRef = useRef<number | null>(null);
  const storyHoldStartRef = useRef<{ x: number; y: number } | null>(null);
  const suppressNextStoryClickRef = useRef(false);
  const suppressResetTimerRef = useRef<number | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [addSnapOpen, setAddSnapOpen] = useState(false);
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
  const [topMusicTwin, setTopMusicTwin] = useState<MusicTwinProfile | null>(
    null
  );
  const [musicTwinsUnlocked, setMusicTwinsUnlocked] = useState(false);
  const [musicTwinLoaded, setMusicTwinLoaded] = useState(false);
  const [feedHydrated, setFeedHydrated] = useState(false);

  const updateStoriesScrollState = useCallback(() => {
    const el = storiesRailRef.current;
    if (!el) return;
    setStoriesScroll({
      left: el.scrollLeft > 8,
      right: el.scrollLeft + el.clientWidth < el.scrollWidth - 8,
    });
  }, []);

  const currentUserHandleKey = currentUser.handle.trim().toLowerCase();

  const { myStoryGroup, otherStoryGroups, viewerGroups } = useMemo(() => {
    const groupedMap = new Map<string, StoryGroup>();

    stories.forEach((story) => {
      const handleKey = story.handle.trim().toLowerCase();
      const isMe =
        handleKey === currentUserHandleKey ||
        (Boolean(currentUser.id) && story.authorId === currentUser.id);
      const authorKey = isMe ? currentUserHandleKey : handleKey;
      const isSeen = Boolean(story.seen) || seenStoryIds.has(story.id);
      const storyWithSeen = isSeen === story.seen ? story : { ...story, seen: isSeen };
      const existing = groupedMap.get(authorKey);

      if (existing) {
        existing.items.push(storyWithSeen);
        if (!isSeen) {
          existing.hasUnseen = true;
        }
      } else {
        groupedMap.set(authorKey, {
          authorKey,
          authorName: story.authorName,
          handle: story.handle,
          avatarUrl: isMe ? currentUser.avatarUrl : story.avatarUrl,
          isCurrentUser: isMe,
          items: [storyWithSeen],
          hasUnseen: !isSeen,
        });
      }
    });

    // Reverse each user's items so stories play oldest -> newest like IG/FB.
    const groups = Array.from(groupedMap.values()).map((group) => ({
      ...group,
      items: [...group.items].reverse(),
    }));

    const mine = groups.find((group) => group.isCurrentUser) ?? null;
    const rawOthers = groups.filter((group) => !group.isCurrentUser);
    let others: StoryGroup[];
    if (isViewerOpen && frozenStoryOrder) {
      const orderIndex = new Map<string, number>();
      frozenStoryOrder.forEach((key, idx) => orderIndex.set(key, idx));
      others = [...rawOthers].sort((a, b) => {
        const aIdx = orderIndex.get(a.authorKey);
        const bIdx = orderIndex.get(b.authorKey);
        if (aIdx !== undefined && bIdx !== undefined) return aIdx - bIdx;
        if (aIdx !== undefined) return -1;
        if (bIdx !== undefined) return 1;
        return 0;
      });
    } else {
      others = [
        ...rawOthers.filter((group) => group.hasUnseen),
        ...rawOthers.filter((group) => !group.hasUnseen),
      ];
    }
    return {
      myStoryGroup: mine,
      otherStoryGroups: others,
      viewerGroups: mine ? [mine, ...others] : others,
    };
  }, [
    currentUser.avatarUrl,
    currentUser.id,
    currentUserHandleKey,
    frozenStoryOrder,
    isViewerOpen,
    seenStoryIds,
    stories,
  ]);

  useEffect(() => {
    const raf = window.requestAnimationFrame(updateStoriesScrollState);
    window.addEventListener("resize", updateStoriesScrollState);
    return () => {
      window.cancelAnimationFrame(raf);
      window.removeEventListener("resize", updateStoriesScrollState);
    };
  }, [updateStoriesScrollState, otherStoryGroups.length]);

  // Feed & filter state
  const [posts, setPosts] = useState<FeedPost[]>(SEED_POSTS);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [loadingMorePosts, setLoadingMorePosts] = useState(false);
  const [activeTab, setActiveTab] = useState<FeedTab>("for-you");
  const [spotFilter, setSpotFilter] = useState<string | null>(null);
  const [hashtagFilter, setHashtagFilter] = useState<string | null>(null);

  // Composer modal trigger state (isolated inside CreatePostModal for performance)
  const [composerOpen, setComposerOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<FeedPost | null>(null);
  const [composerDraftPreview, setComposerDraftPreview] = useState("");

  // Post interactions state
  const [repostedByMe, setRepostedByMe] = useState<Record<string, boolean>>({});
  const [openReplies, setOpenReplies] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [replyingTo, setReplyingTo] = useState<
    Record<string, ReplyTargetState | null>
  >({});

  // Share Post Modal state
  const [shareModalPost, setShareModalPost] = useState<FeedPost | null>(null);

  // Deep-link highlight & reliable scroll state (for "View thread" / "View Post")
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(
    null
  );
  const [highlightedReplyId, setHighlightedReplyId] = useState<string | null>(
    null
  );
  const postsRef = useRef<FeedPost[]>(SEED_POSTS);
  const highlightClearTimerRef = useRef<number | null>(null);
  const scrollFollowupTimerRef = useRef<number | null>(null);

  useEffect(() => {
    postsRef.current = posts;
  }, [posts]);

  const focusDeepLinkedPost = useCallback(
    (availablePosts: FeedPost[]) => {
      const { postId, replyId } = parsePostDeepLinkFromLocation();
      if (!postId) return;

      const exists = availablePosts.some((post) => post.id === postId);
      if (!exists) {
        setLiveAnnouncement("That post is no longer available.");
        return;
      }

      setActiveTab("for-you");
      setSpotFilter(null);
      setHashtagFilter(null);
      setOpenReplies((prev) => ({ ...prev, [postId]: true }));
      setHighlightedPostId(postId);
      setHighlightedReplyId(replyId);
      setLiveAnnouncement("Jumped to commented thread.");

      if (highlightClearTimerRef.current !== null) {
        window.clearTimeout(highlightClearTimerRef.current);
      }
      highlightClearTimerRef.current = window.setTimeout(() => {
        setHighlightedPostId(null);
        setHighlightedReplyId(null);
        highlightClearTimerRef.current = null;
      }, 4000);

      const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth";

      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          const postEl = document.getElementById(`post-${postId}`);
          if (postEl) {
            postEl.scrollIntoView({ behavior, block: "center" });
          }
        });
      });

      if (scrollFollowupTimerRef.current !== null) {
        window.clearTimeout(scrollFollowupTimerRef.current);
      }
      scrollFollowupTimerRef.current = window.setTimeout(() => {
        const replyEl = replyId
          ? document.getElementById(`reply-${replyId}`)
          : null;
        const targetEl = replyEl ?? document.getElementById(`post-${postId}`);
        if (targetEl) {
          targetEl.scrollIntoView({ behavior, block: "center" });
        }
        scrollFollowupTimerRef.current = null;
      }, 260);
    },
    [prefersReducedMotion]
  );

  const focusDeepLinkedPostRef = useRef(focusDeepLinkedPost);
  useEffect(() => {
    focusDeepLinkedPostRef.current = focusDeepLinkedPost;
  }, [focusDeepLinkedPost]);

  useEffect(() => {
    function handleHashChange() {
      focusDeepLinkedPostRef.current(postsRef.current);
    }
    window.addEventListener("hashchange", handleHashChange);
    return () => {
      window.removeEventListener("hashchange", handleHashChange);
      if (highlightClearTimerRef.current !== null) {
        window.clearTimeout(highlightClearTimerRef.current);
        highlightClearTimerRef.current = null;
      }
      if (scrollFollowupTimerRef.current !== null) {
        window.clearTimeout(scrollFollowupTimerRef.current);
        scrollFollowupTimerRef.current = null;
      }
    };
  }, []);

  // Hydrate server-side Supabase posts and active stories on mount with SWR cache
  useEffect(() => {
    const FEED_CACHE_KEY = "haumeyt_feed_cache_v1";
    const STORIES_CACHE_KEY = "haumeyt_stories_cache_v1";
    const TOP_TWIN_CACHE_KEY = "haumeyt_top_music_twin_v1";
    let cancelled = false;
    async function loadFeedData() {
      await Promise.resolve();
      if (cancelled) return;

      let hadCachedPosts = false;
      const persistedSeen = readSeenStoryIds();
      seenStoryIdsRef.current = persistedSeen;
      if (persistedSeen.size > 0) {
        setSeenStoryIds(persistedSeen);
      }
      try {
        const cachedPostsRaw = window.sessionStorage.getItem(FEED_CACHE_KEY);
        if (cachedPostsRaw) {
          const cachedPosts = JSON.parse(cachedPostsRaw) as FeedPost[];
          if (Array.isArray(cachedPosts) && cachedPosts.length > 0) {
            hadCachedPosts = true;
            setPosts(cachedPosts);
            setFeedHydrated(true);
            const cachedReposts: Record<string, boolean> = {};
            cachedPosts.forEach((item) => {
              if (item.repostedByMe) cachedReposts[item.id] = true;
            });
            setRepostedByMe(cachedReposts);
            focusDeepLinkedPostRef.current(cachedPosts);
          }
        }
        const cachedStoriesRaw = window.sessionStorage.getItem(STORIES_CACHE_KEY);
        if (cachedStoriesRaw) {
          const cachedStories = JSON.parse(cachedStoriesRaw) as StoryItem[];
          if (Array.isArray(cachedStories) && cachedStories.length > 0) {
            const mergedCachedStories = cachedStories.map((story) =>
              seenStoryIdsRef.current.has(story.id)
                ? { ...story, seen: true }
                : story
            );
            setStories(mergedCachedStories);
            const cachedReactions: Record<string, number> = {};
            mergedCachedStories.forEach((story) => {
              if (typeof story.reactionCount === "number") {
                cachedReactions[story.id] = story.reactionCount;
              }
            });
            setStoryReactionCounts(cachedReactions);
          }
        }
        const cachedTwinRaw = window.sessionStorage.getItem(TOP_TWIN_CACHE_KEY);
        if (cachedTwinRaw) {
          const cachedTwin = JSON.parse(cachedTwinRaw) as {
            unlocked?: boolean;
            topTwin?: MusicTwinProfile | null;
          };
          setMusicTwinsUnlocked(Boolean(cachedTwin.unlocked));
          setTopMusicTwin(cachedTwin.topTwin ?? null);
          setMusicTwinLoaded(true);
        }
      } catch {
        // Ignore sessionStorage parse/quota errors cleanly.
      }

      try {
        const [postsRes, storiesRes, twinsRes] = await Promise.all([
          fetch("/api/posts?limit=20", { cache: "no-store" }),
          fetch("/api/stories", { cache: "no-store" }),
          fetch("/api/music/twins", { cache: "no-store" }),
        ]);

        if (postsRes.ok) {
          const data = (await postsRes.json()) as {
            ok?: boolean;
            posts?: FeedPost[];
            nextCursor?: string | null;
            hasMore?: boolean;
          };
          if (!cancelled && data.ok && Array.isArray(data.posts)) {
            setPosts(data.posts);
            setNextCursor(data.nextCursor ?? null);
            setHasMorePosts(Boolean(data.hasMore && data.nextCursor));
            const repostMap: Record<string, boolean> = {};
            data.posts.forEach((item) => {
              if (item.repostedByMe) {
                repostMap[item.id] = true;
              }
            });
            setRepostedByMe(repostMap);
            focusDeepLinkedPostRef.current(data.posts);
            try {
              window.sessionStorage.setItem(
                FEED_CACHE_KEY,
                JSON.stringify(data.posts.slice(0, 50))
              );
            } catch {
              // Ignore quota errors.
            }
          }
        }

        if (storiesRes.ok) {
          const storyData = (await storiesRes.json()) as {
            ok?: boolean;
            stories?: StoryItem[];
          };
          if (!cancelled && storyData.ok && Array.isArray(storyData.stories)) {
            const mergedStories = storyData.stories.map((story) =>
              seenStoryIdsRef.current.has(story.id)
                ? { ...story, seen: true }
                : story
            );
            setStories(mergedStories);
            const reactionMap: Record<string, number> = {};
            mergedStories.forEach((story) => {
              if (typeof story.reactionCount === "number") {
                reactionMap[story.id] = story.reactionCount;
              }
            });
            setStoryReactionCounts(reactionMap);
            try {
              window.sessionStorage.setItem(
                STORIES_CACHE_KEY,
                JSON.stringify(mergedStories.slice(0, 30))
              );
            } catch {
              // Ignore quota errors.
            }
          }
        }

        if (twinsRes.ok) {
          const twinsData = (await twinsRes.json()) as {
            ok?: boolean;
            unlocked?: boolean;
            twins?: MusicTwinProfile[];
          };
          if (!cancelled && twinsData.ok) {
            const bestTwin =
              Array.isArray(twinsData.twins) && twinsData.twins.length > 0
                ? twinsData.twins[0]
                : null;
            const unlocked = Boolean(twinsData.unlocked);
            setMusicTwinsUnlocked(unlocked);
            setTopMusicTwin(bestTwin);
            setMusicTwinLoaded(true);
            try {
              window.sessionStorage.setItem(
                TOP_TWIN_CACHE_KEY,
                JSON.stringify({ unlocked, topTwin: bestTwin })
              );
            } catch {
              // Ignore quota errors.
            }
          }
        } else if (!cancelled) {
          setMusicTwinLoaded(true);
        }
      } catch {
        // Randomize seeded posts cleanly on offline/network errors (post-mount only).
        if (!cancelled) {
          setMusicTwinLoaded(true);
          if (!hadCachedPosts) {
            const randomized = rankRandomizedFeedPosts(SEED_POSTS);
            setPosts(randomized);
            focusDeepLinkedPostRef.current(randomized);
          }
        }
      } finally {
        if (!cancelled) {
          setFeedHydrated(true);
        }
      }
    }
    void loadFeedData();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLoadMorePosts = useCallback(async () => {
    if (!nextCursor || loadingMorePosts) return;
    setLoadingMorePosts(true);
    playAsmrSfx("tap");
    try {
      const res = await fetch(
        `/api/posts?limit=20&before=${encodeURIComponent(nextCursor)}`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as {
        ok?: boolean;
        posts?: FeedPost[];
        nextCursor?: string | null;
        hasMore?: boolean;
      };
      if (!res.ok || !data.ok || !Array.isArray(data.posts)) {
        return;
      }
      const incoming = data.posts;
      setPosts((prev) => {
        const existingIds = new Set(prev.map((p) => p.id));
        const unique = incoming.filter((p) => !existingIds.has(p.id));
        return unique.length > 0 ? [...prev, ...unique] : prev;
      });
      setRepostedByMe((prev) => {
        const next = { ...prev };
        incoming.forEach((item) => {
          if (item.repostedByMe) next[item.id] = true;
        });
        return next;
      });
      setNextCursor(data.nextCursor ?? null);
      setHasMorePosts(Boolean(data.hasMore && data.nextCursor));
      setLiveAnnouncement(
        incoming.length > 0
          ? `Loaded ${incoming.length} more posts.`
          : "No more posts to load."
      );
    } catch {
      setLiveAnnouncement("Could not load more posts. Please try again.");
    } finally {
      setLoadingMorePosts(false);
    }
  }, [loadingMorePosts, nextCursor]);

  const activeGroupIndex = useMemo(() => {
    if (!activeViewer) return -1;
    return viewerGroups.findIndex(
      (group) => group.authorKey === activeViewer.groupKey
    );
  }, [activeViewer, viewerGroups]);

  const activeGroup =
    activeGroupIndex >= 0 ? viewerGroups[activeGroupIndex] ?? null : null;

  const activeStoryItemIndex =
    activeGroup && activeViewer
      ? Math.max(0, Math.min(activeGroup.items.length - 1, activeViewer.itemIndex))
      : 0;

  const activeStory =
    activeGroup ? activeGroup.items[activeStoryItemIndex] ?? null : null;
  const activeStoryId = activeStory?.id ?? null;

  const getActiveProgressBarEl = useCallback(
    (storyId: string | null, itemIdx: number) =>
      storyId
        ? (storyProgressBarMapRef.current.get(`${storyId}-${itemIdx}`) ?? null)
        : null,
    []
  );

  const clearStoryHoldState = useCallback(() => {
    if (storyHoldTimerRef.current !== null) {
      window.clearTimeout(storyHoldTimerRef.current);
      storyHoldTimerRef.current = null;
    }
    storyHoldStartRef.current = null;
    setStoryHoldPaused(false);
  }, []);

  useEffect(() => {
    return () => {
      if (storyHoldTimerRef.current !== null) {
        window.clearTimeout(storyHoldTimerRef.current);
        storyHoldTimerRef.current = null;
      }
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
    };
  }, []);

  const consumeSuppressedStoryClick = useCallback(() => {
    if (suppressNextStoryClickRef.current) {
      suppressNextStoryClickRef.current = false;
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
      return true;
    }
    return false;
  }, []);

  const handleStoryPointerDown = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      if (storyHoldTimerRef.current !== null) {
        window.clearTimeout(storyHoldTimerRef.current);
        storyHoldTimerRef.current = null;
      }
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
        suppressResetTimerRef.current = null;
      }
      suppressNextStoryClickRef.current = false;
      storyHoldStartRef.current = { x: event.clientX, y: event.clientY };
      storyHoldTimerRef.current = window.setTimeout(() => {
        storyHoldTimerRef.current = null;
        suppressNextStoryClickRef.current = true;
        setStoryHoldPaused(true);
      }, STORY_LONG_PRESS_MS);
    },
    []
  );

  const handleStoryPointerMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const start = storyHoldStartRef.current;
      if (!start) return;
      const dx = event.clientX - start.x;
      const dy = event.clientY - start.y;
      if (Math.hypot(dx, dy) > STORY_HOLD_MOVE_TOLERANCE_PX) {
        if (storyHoldTimerRef.current !== null) {
          window.clearTimeout(storyHoldTimerRef.current);
          storyHoldTimerRef.current = null;
        }
        storyHoldStartRef.current = null;
      }
    },
    []
  );

  const handleStoryPointerRelease = useCallback(() => {
    if (storyHoldTimerRef.current !== null) {
      window.clearTimeout(storyHoldTimerRef.current);
      storyHoldTimerRef.current = null;
    }
    storyHoldStartRef.current = null;
    setStoryHoldPaused(false);
    if (suppressNextStoryClickRef.current) {
      if (suppressResetTimerRef.current !== null) {
        window.clearTimeout(suppressResetTimerRef.current);
      }
      suppressResetTimerRef.current = window.setTimeout(() => {
        suppressNextStoryClickRef.current = false;
        suppressResetTimerRef.current = null;
      }, 60);
    }
  }, []);

  const toggleStoryPause = useCallback(() => {
    playAsmrSfx("tap");
    const nextPaused = !storyPaused;
    setStoryPaused(nextPaused);
    setLiveAnnouncement(nextPaused ? "Story paused." : "Story resumed.");
  }, [storyPaused]);

  const markStorySeenById = useCallback((storyId: string) => {
    if (!storyId) return;
    if (!seenStoryIdsRef.current.has(storyId)) {
      const nextSeen = new Set(seenStoryIdsRef.current);
      nextSeen.add(storyId);
      seenStoryIdsRef.current = nextSeen;
      writeSeenStoryIds(nextSeen);
      setSeenStoryIds(nextSeen);
    }
    setStories((prev) => {
      const next = prev.map((item) =>
        item.id === storyId ? { ...item, seen: true } : item
      );
      try {
        window.sessionStorage.setItem(
          "haumeyt_stories_cache_v1",
          JSON.stringify(next.slice(0, 30))
        );
      } catch {
        // Ignore quota errors.
      }
      return next;
    });
  }, []);

  // Automatically persist every viewed story slide as seen (including auto-advance)
  useEffect(() => {
    if (!activeStoryId) return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        markStorySeenById(activeStoryId);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeStoryId, markStorySeenById]);

  const openStoryGroup = useCallback(
    (groupKey: string, explicitItemIndex?: number) => {
      const targetGroup = viewerGroups.find(
        (group) => group.authorKey === groupKey
      );
      if (!targetGroup || targetGroup.items.length === 0) return;

      const firstUnseenIdx = targetGroup.items.findIndex((item) => !item.seen);
      const startIndex =
        explicitItemIndex !== undefined
          ? Math.max(0, Math.min(targetGroup.items.length - 1, explicitItemIndex))
          : firstUnseenIdx >= 0
            ? firstUnseenIdx
            : 0;
      const startStory = targetGroup.items[startIndex];

      playAsmrSfx("tap");
      clearStoryHoldState();
      setStorySlideDirection(1);
      setStoryPaused(false);
      setFrozenStoryOrder(viewerGroups.map((group) => group.authorKey));
      setActiveViewer({ groupKey: targetGroup.authorKey, itemIndex: startIndex });
      if (startStory) {
        markStorySeenById(startStory.id);
      }
    },
    [clearStoryHoldState, markStorySeenById, viewerGroups]
  );

  const closeStoryViewer = useCallback(() => {
    playAsmrSfx("click");
    clearStoryHoldState();
    setStoryPaused(false);
    setFrozenStoryOrder(null);
    setActiveViewer(null);
  }, [clearStoryHoldState]);

  const goToNextStory = useCallback(() => {
    clearStoryHoldState();
    setStorySlideDirection(1);
    setStoryPaused(false);
    setActiveViewer((prev) => {
      if (!prev) return null;
      const gIdx = viewerGroups.findIndex((g) => g.authorKey === prev.groupKey);
      if (gIdx === -1) return null;
      const group = viewerGroups[gIdx];
      const nextItemIdx = prev.itemIndex + 1;

      if (nextItemIdx < group.items.length) {
        markStorySeenById(group.items[nextItemIdx].id);
        return { groupKey: group.authorKey, itemIndex: nextItemIdx };
      }

      const nextGroupIdx = gIdx + 1;
      if (nextGroupIdx >= viewerGroups.length) {
        return null;
      }

      const nextGroup = viewerGroups[nextGroupIdx];
      const firstUnseenIdx = nextGroup.items.findIndex((item) => !item.seen);
      const startIdx = firstUnseenIdx >= 0 ? firstUnseenIdx : 0;
      if (nextGroup.items[startIdx]) {
        markStorySeenById(nextGroup.items[startIdx].id);
      }
      return { groupKey: nextGroup.authorKey, itemIndex: startIdx };
    });
  }, [clearStoryHoldState, markStorySeenById, viewerGroups]);

  const goToPrevStory = useCallback(() => {
    clearStoryHoldState();
    setStorySlideDirection(-1);
    setStoryPaused(false);
    setActiveViewer((prev) => {
      if (!prev) return null;
      const gIdx = viewerGroups.findIndex((g) => g.authorKey === prev.groupKey);
      if (gIdx === -1) return null;
      const group = viewerGroups[gIdx];

      if (prev.itemIndex > 0) {
        const targetIdx = prev.itemIndex - 1;
        markStorySeenById(group.items[targetIdx].id);
        return { groupKey: group.authorKey, itemIndex: targetIdx };
      }

      if (gIdx > 0) {
        const prevGroup = viewerGroups[gIdx - 1];
        const lastIdx = Math.max(0, prevGroup.items.length - 1);
        if (prevGroup.items[lastIdx]) {
          markStorySeenById(prevGroup.items[lastIdx].id);
        }
        return { groupKey: prevGroup.authorKey, itemIndex: lastIdx };
      }

      storyElapsedRef.current = 0;
      const firstStoryId = group.items[0]?.id ?? null;
      const barEl = getActiveProgressBarEl(firstStoryId, 0);
      if (barEl) {
        barEl.style.transform = "scaleX(0)";
      }
      return prev;
    });
  }, [
    clearStoryHoldState,
    getActiveProgressBarEl,
    markStorySeenById,
    viewerGroups,
  ]);

  const goToNextGroup = useCallback(() => {
    clearStoryHoldState();
    setStorySlideDirection(1);
    setStoryPaused(false);
    setActiveViewer((prev) => {
      if (!prev) return null;
      const gIdx = viewerGroups.findIndex((g) => g.authorKey === prev.groupKey);
      if (gIdx === -1) return null;
      const nextGroupIdx = gIdx + 1;
      if (nextGroupIdx >= viewerGroups.length) {
        return null;
      }
      const nextGroup = viewerGroups[nextGroupIdx];
      const firstUnseenIdx = nextGroup.items.findIndex((item) => !item.seen);
      const startIdx = firstUnseenIdx >= 0 ? firstUnseenIdx : 0;
      if (nextGroup.items[startIdx]) {
        markStorySeenById(nextGroup.items[startIdx].id);
      }
      return { groupKey: nextGroup.authorKey, itemIndex: startIdx };
    });
  }, [clearStoryHoldState, markStorySeenById, viewerGroups]);

  const goToPrevGroup = useCallback(() => {
    clearStoryHoldState();
    setStorySlideDirection(-1);
    setStoryPaused(false);
    setActiveViewer((prev) => {
      if (!prev) return null;
      const gIdx = viewerGroups.findIndex((g) => g.authorKey === prev.groupKey);
      if (gIdx <= 0) {
        return prev;
      }
      const prevGroup = viewerGroups[gIdx - 1];
      const firstUnseenIdx = prevGroup.items.findIndex((item) => !item.seen);
      const startIdx = firstUnseenIdx >= 0 ? firstUnseenIdx : 0;
      if (prevGroup.items[startIdx]) {
        markStorySeenById(prevGroup.items[startIdx].id);
      }
      return { groupKey: prevGroup.authorKey, itemIndex: startIdx };
    });
  }, [clearStoryHoldState, markStorySeenById, viewerGroups]);

  // Reset elapsed progress whenever the active story changes
  useEffect(() => {
    storyElapsedRef.current = 0;
    const barEl = getActiveProgressBarEl(activeStoryId, activeStoryItemIndex);
    if (barEl) {
      barEl.style.transform = prefersReducedMotion
        ? "scaleX(1)"
        : "scaleX(0)";
    }
  }, [
    activeStoryId,
    activeStoryItemIndex,
    getActiveProgressBarEl,
    prefersReducedMotion,
  ]);

  // Synchronized rAF progress & auto-advance (freezes cleanly on pause or long-press)
  useEffect(() => {
    if (!activeStoryId || prefersReducedMotion) return;

    const currentRatio = Math.min(
      1,
      storyElapsedRef.current / STORY_DURATION_MS
    );
    const initialBarEl = getActiveProgressBarEl(
      activeStoryId,
      activeStoryItemIndex
    );
    if (initialBarEl) {
      initialBarEl.style.transform = `scaleX(${currentRatio})`;
    }

    if (isStoryEffectivelyPaused) return;

    let rafId = 0;
    let lastFrameTime = performance.now();

    const tick = (now: number) => {
      const delta = Math.min(Math.max(0, now - lastFrameTime), 120);
      lastFrameTime = now;
      storyElapsedRef.current += delta;

      const ratio = Math.min(1, storyElapsedRef.current / STORY_DURATION_MS);
      const barEl = getActiveProgressBarEl(activeStoryId, activeStoryItemIndex);
      if (barEl) {
        barEl.style.transform = `scaleX(${ratio})`;
      }

      if (storyElapsedRef.current >= STORY_DURATION_MS) {
        goToNextStory();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [
    activeStoryId,
    activeStoryItemIndex,
    getActiveProgressBarEl,
    goToNextStory,
    isStoryEffectivelyPaused,
    prefersReducedMotion,
  ]);

  // Keyboard support for Story Viewer modal (WCAG 2.1.1)
  useEffect(() => {
    if (!activeViewer) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        closeStoryViewer();
        return;
      }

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
          toggleStoryPause();
        }
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    activeViewer,
    closeStoryViewer,
    goToNextStory,
    goToPrevStory,
    toggleStoryPause,
  ]);

  function handleStoryDragEnd(
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) {
    clearStoryHoldState();
    if (info.offset.x < -50 || info.velocity.x < -250) {
      playAsmrSfx("swipe");
      goToNextGroup();
      return;
    }
    if (info.offset.x > 50 || info.velocity.x > 250) {
      playAsmrSfx("swipe");
      goToPrevGroup();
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

  const handleStoryCreated = useCallback(
    (newStory: StoryItem) => {
      setStories((prev) => [newStory, ...prev]);
      setActiveViewer({
        groupKey: currentUserHandleKey,
        itemIndex: myStoryGroup ? myStoryGroup.items.length : 0,
      });
    },
    [currentUserHandleKey, myStoryGroup]
  );

  const handleStorySynced = useCallback(
    (tempId: string, serverStory: StoryItem) => {
      setStories((prev) =>
        prev.map((item) => (item.id === tempId ? serverStory : item))
      );
    },
    []
  );

  const handleCloseAddSnap = useCallback(() => {
    setAddSnapOpen(false);
  }, []);

  const handlePostCreated = useCallback(
    (createdPost: FeedPost) => {
      setPosts((prev) => [createdPost, ...prev]);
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
    },
    [activeTab]
  );

  const handlePostSynced = useCallback(
    (tempId: string, serverPost: FeedPost) => {
      setPosts((prev) =>
        prev.map((item) => (item.id === tempId ? serverPost : item))
      );
    },
    []
  );

  const handlePostSyncFailed = useCallback((tempId: string) => {
    setPosts((prev) => prev.filter((item) => item.id !== tempId));
  }, []);

  const handleCloseComposer = useCallback(() => {
    setComposerOpen(false);
    setEditingPost(null);
  }, []);

  const handleEditPost = useCallback((post: FeedPost) => {
    setComposerOpen(false);
    setEditingPost(post);
  }, []);

  const handlePostUpdated = useCallback((updatedPost: FeedPost) => {
    setPosts((prev) =>
      prev.map((item) => (item.id === updatedPost.id ? updatedPost : item))
    );
  }, []);

  const handleUpdateVisibility = useCallback(
    async (post: FeedPost, nextVisibility: PostVisibility) => {
      const prevVisibility: PostVisibility = post.visibility ?? "public";
      setPosts((prev) =>
        prev.map((item) =>
          item.id === post.id ? { ...item, visibility: nextVisibility } : item
        )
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
          `/api/posts/${encodeURIComponent(post.id)}`,
          {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ visibility: nextVisibility }),
          }
        );
        if (!res.ok) {
          throw new Error("Failed to update post visibility.");
        }
      } catch {
        setPosts((prev) =>
          prev.map((item) =>
            item.id === post.id ? { ...item, visibility: prevVisibility } : item
          )
        );
        setLiveAnnouncement("Could not update post visibility.");
      }
    },
    []
  );

  const handleDeletePost = useCallback(
    async (post: FeedPost) => {
      let snapshot: FeedPost[] = [];
      setPosts((prev) => {
        snapshot = prev;
        return prev.filter((item) => item.id !== post.id);
      });
      setLiveAnnouncement("Post deleted.");

      try {
        const res = await fetch(
          `/api/posts/${encodeURIComponent(post.id)}`,
          {
            method: "DELETE",
          }
        );
        if (!res.ok) {
          throw new Error("Failed to delete post.");
        }
      } catch {
        setPosts(snapshot);
        setLiveAnnouncement("Could not delete post. Please try again.");
      }
    },
    []
  );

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
  }, [activeTab, hashtagFilter, posts, spotFilter]);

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
          <h1 className="sr-only">HAUmeyt Campus Feed</h1>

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
              {/* Your Story (shows your active stories inside your own pfp ring like IG/FB) */}
              <div className="relative flex w-full snap-start flex-col items-center gap-1.5 px-1 py-0.5">
                <div className="relative">
                  <button
                    type="button"
                    aria-label={
                      myStoryGroup
                        ? `View your campus story (${myStoryGroup.items.length} ${myStoryGroup.items.length === 1 ? "snap" : "snaps"})`
                        : "Add your campus story"
                    }
                    onClick={() => {
                      if (myStoryGroup) {
                        openStoryGroup(myStoryGroup.authorKey);
                      } else {
                        playAsmrSfx("click");
                        setAddSnapOpen(true);
                      }
                    }}
                    className="group block cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <div
                      className={cn(
                        "flex h-[66px] w-[66px] items-center justify-center rounded-full transition group-hover:scale-[1.03] group-active:scale-95 min-[390px]:h-[74px] min-[390px]:w-[74px] sm:h-[90px] sm:w-[90px]",
                        myStoryGroup
                          ? myStoryGroup.hasUnseen
                            ? "bg-gradient-to-tr from-[#FCAF45] via-[#E1306C] to-[#C13584] p-[3px]"
                            : "bg-zinc-300/90 p-[2px]"
                          : "p-[3px]"
                      )}
                    >
                      <div
                        className={cn(
                          "h-full w-full overflow-hidden rounded-full",
                          myStoryGroup
                            ? "bg-[#FAFAFB] p-[3px]"
                            : "ring-1 ring-zinc-200/90"
                        )}
                      >
                        <Image
                          src={currentUser.avatarUrl}
                          alt={`${currentUser.firstName} avatar`}
                          width={84}
                          height={84}
                          loading="eager"
                          unoptimized
                          className="h-full w-full rounded-full object-cover"
                        />
                      </div>
                    </div>
                  </button>

                  {myStoryGroup ? (
                    <button
                      type="button"
                      aria-label="Add another campus story"
                      onClick={() => {
                        playAsmrSfx("click");
                        setAddSnapOpen(true);
                      }}
                      className="absolute right-0.5 bottom-0.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full border-[2.5px] border-[#FAFAFB] bg-zinc-950 text-white shadow-xs transition hover:scale-105 hover:bg-[#7B1113] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Plus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </button>
                  ) : (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute right-0.5 bottom-0.5 flex h-6 w-6 items-center justify-center rounded-full border-[2.5px] border-[#FAFAFB] bg-zinc-950 text-white shadow-xs"
                    >
                      <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </span>
                  )}
                </div>
                <span
                  className={cn(
                    "w-full max-w-[72px] truncate text-center text-xs min-[390px]:max-w-[82px] sm:max-w-[96px]",
                    myStoryGroup?.hasUnseen
                      ? "font-semibold text-zinc-900"
                      : "font-medium text-zinc-700"
                  )}
                >
                  Your story
                </span>
              </div>

              {/* Other Students' Story Rings (strictly 1 ring per person) */}
              {otherStoryGroups.map((group) => (
                <button
                  key={group.authorKey}
                  type="button"
                  aria-label={`View ${group.authorName}'s story${group.hasUnseen ? " (new)" : " (seen)"}`}
                  onClick={() => openStoryGroup(group.authorKey)}
                  className="group flex w-full snap-start cursor-pointer flex-col items-center gap-1.5 rounded-2xl px-1 py-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <div
                    className={cn(
                      "flex h-[66px] w-[66px] items-center justify-center rounded-full transition group-hover:scale-[1.03] group-active:scale-95 min-[390px]:h-[74px] min-[390px]:w-[74px] sm:h-[90px] sm:w-[90px]",
                      group.hasUnseen
                        ? "bg-gradient-to-tr from-[#FCAF45] via-[#E1306C] to-[#C13584] p-[3px]"
                        : "bg-zinc-300/90 p-[2px]"
                    )}
                  >
                    <div className="h-full w-full rounded-full bg-[#FAFAFB] p-[3px]">
                      <Image
                        src={group.avatarUrl}
                        alt={group.authorName}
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
                      group.hasUnseen
                        ? "font-semibold text-zinc-900"
                        : "font-normal text-zinc-500"
                    )}
                  >
                    {group.handle.replace(/^@/, "")}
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

          {/* Facebook-Style Create Post Trigger */}
          <div className="rounded-3xl border border-zinc-200/80 bg-white p-3.5 shadow-2xs sm:p-4">
            <h2 className="sr-only">Create a post</h2>
            <div className="flex items-center gap-2.5 sm:gap-3">
              <Image
                src={currentUser.avatarUrl}
                alt={currentUser.firstName}
                width={40}
                height={40}
                loading="eager"
                unoptimized
                className="h-10 w-10 shrink-0 rounded-full object-cover"
              />
              <button
                type="button"
                onClick={() => {
                  playAsmrSfx("tap");
                  setComposerOpen(true);
                }}
                aria-haspopup="dialog"
                aria-expanded={composerOpen}
                className="min-h-[44px] min-w-0 flex-1 cursor-pointer truncate rounded-full border border-zinc-200/90 bg-zinc-100/85 px-4 py-2.5 text-left text-sm text-zinc-600 transition hover:bg-zinc-200/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
              >
                {composerDraftPreview
                  ? composerDraftPreview
                  : `What's happening around HAU, ${currentUser.firstName}?`}
              </button>
            </div>
          </div>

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

            {(spotFilter || hashtagFilter) && (
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200/80 bg-white px-3.5 py-2 text-xs shadow-2xs">
                <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5 text-zinc-600">
                  <span>Showing posts for</span>
                  {hashtagFilter && (
                    <span className="font-semibold text-[#B91C1C]">
                      #{hashtagFilter}
                    </span>
                  )}
                  {spotFilter && (
                    <span className="inline-flex items-center gap-1 font-semibold text-zinc-900">
                      <MapPin
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-[#7B1113]"
                        strokeWidth={1.5}
                      />
                      <span className="truncate">{spotFilter}</span>
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("click");
                    setSpotFilter(null);
                    setHashtagFilter(null);
                    setLiveAnnouncement("Cleared feed filters.");
                  }}
                  className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2 py-1 font-semibold text-zinc-700 transition hover:bg-zinc-100 hover:text-[#7B1113] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <span>Clear</span>
                  <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                </button>
              </div>
            )}
          </div>

          {/* Posts Feed List */}
          <SkeletonReveal
            loading={!feedHydrated}
            skeleton={<FeedPostsSkeleton count={3} />}
            label="Loading campus feed..."
          >
            <div className="space-y-3 sm:space-y-3.5">
              <AnimatePresence initial={false} mode="popLayout">
              {filteredPosts.length === 0 ? (
                <motion.div
                  key="empty-feed"
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center px-6 py-16 text-center"
                >
                  <MessageCircle
                    aria-hidden="true"
                    className="h-9 w-9 text-zinc-500"
                    strokeWidth={1.5}
                  />
                  <p className="mt-3.5 text-base font-semibold tracking-tight text-zinc-950">
                    No posts match this filter yet
                  </p>
                  <p className="mt-1.5 max-w-xs text-sm text-zinc-600">
                    Be the first Angelite to drop an update here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setComposerOpen(true);
                    }}
                    className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-5 text-sm font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    Create a post
                  </button>
                </motion.div>
              ) : (
                filteredPosts.map((post) => {
                  const isAnon = Boolean(post.isAnonymous);
                  const isRepliesOpen = Boolean(openReplies[post.id]);
                  const isReposted = Boolean(repostedByMe[post.id]);
                  const activeReplyTarget = replyingTo[post.id] ?? null;
                  const replyThreads = isRepliesOpen
                    ? buildReplyThreads(post.replies)
                    : null;

                  return (
                    <article
                      key={post.id}
                      id={`post-${post.id}`}
                      className={cn(
                        "scroll-mt-24 rounded-3xl border bg-white p-3.5 shadow-2xs transition sm:p-4",
                        !highlightedPostId &&
                          "[content-visibility:auto] [contain-intrinsic-size:auto_320px]",
                        highlightedPostId === post.id
                          ? "border-[#7B1113]/55 ring-2 ring-[#7B1113]/25"
                          : "border-zinc-200/80 hover:border-zinc-300/90"
                      )}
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
                            <Link
                              href={profileHrefFromHandle(post.authorHandle)}
                              onClick={() => playAsmrSfx("tap")}
                              className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                            >
                              <Image
                                src={post.authorAvatar}
                                alt={post.authorName}
                                width={40}
                                height={40}
                                unoptimized={shouldUnoptimizeImage(post.authorAvatar)}
                                className="h-10 w-10 rounded-full object-cover ring-1 ring-zinc-200 transition hover:opacity-90"
                              />
                            </Link>
                          )}

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {isAnon ? (
                                <span className="truncate text-sm font-semibold text-zinc-950">
                                  Anonymous Angelite
                                </span>
                              ) : (
                                <Link
                                  href={profileHrefFromHandle(post.authorHandle)}
                                  onClick={() => playAsmrSfx("tap")}
                                  className="truncate text-sm font-semibold text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                >
                                  {post.authorName}
                                </Link>
                              )}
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
                            <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 truncate text-xs text-zinc-600">
                              <span>
                                {isAnon ? (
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
                                · {post.authorCollege} ·{" "}
                                <Link
                                  href={`/post/${encodeURIComponent(post.id)}`}
                                  onClick={() => playAsmrSfx("click")}
                                  className="cursor-pointer hover:text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                >
                                  {post.createdAt}
                                </Link>
                              </span>
                              <PostVisibilityBadge visibility={post.visibility} />
                            </p>
                          </div>
                        </div>

                        {/* Kind Label + Owner 3-Dot Menu */}
                        <div className="flex shrink-0 items-center gap-1">
                          {post.kind === "snap" && (
                            <span className="text-[11px] font-medium text-zinc-600">
                              Snap
                            </span>
                          )}
                          {(Boolean(post.authoredByMe) ||
                            (!post.isAnonymous &&
                              post.authorHandle.toLowerCase() ===
                                currentUser.handle.toLowerCase())) && (
                            <PostOwnerMenu
                              post={post}
                              onEdit={handleEditPost}
                              onChangeVisibility={handleUpdateVisibility}
                              onDelete={handleDeletePost}
                            />
                          )}
                        </div>
                      </div>

                      {/* Post Body */}
                      <div className="mt-3 space-y-3">
                        {post.content.trim() && (
                          <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-zinc-800 sm:text-[15px]">
                            {tokenizeHashtagText(post.content, false).map(
                              (seg, segIdx) =>
                                seg.type === "hashtag" ? (
                                  <button
                                    key={`${post.id}-inline-tag-${segIdx}`}
                                    type="button"
                                    aria-label={`Filter feed by hashtag #${seg.tag}`}
                                    onClick={() => {
                                      playAsmrSfx("tap");
                                      const nextTag =
                                        hashtagFilter?.toLowerCase() ===
                                        seg.tag.toLowerCase()
                                          ? null
                                          : seg.tag;
                                      setHashtagFilter(nextTag);
                                      setLiveAnnouncement(
                                        nextTag
                                          ? `Filtered feed by #${nextTag}.`
                                          : "Cleared hashtag filter."
                                      );
                                    }}
                                    className="cursor-pointer font-medium text-[#B91C1C] transition hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                  >
                                    {seg.value}
                                  </button>
                                ) : (
                                  seg.value
                                )
                            )}
                          </p>
                        )}

                        {/* Uploaded Photo / Video Media */}
                        {post.mediaUrl && (
                          <PostMediaViewer
                            mediaUrl={post.mediaUrl}
                            mediaType={post.mediaType}
                            alt={
                              post.content
                                ? post.content.slice(0, 120)
                                : "Campus post photo"
                            }
                            lightboxMeta={{
                              postId: post.id,
                              authorName: post.authorName,
                              authorHandle: post.authorHandle,
                              authorAvatar: post.authorAvatar,
                              authorCollege: post.authorCollege,
                              createdAt: post.createdAt,
                              campusSpot: post.campusSpot,
                              caption: post.content,
                              postHref: `/post/${encodeURIComponent(post.id)}`,
                              isAnonymous: isAnon,
                              initialLikes: post.likes,
                              initialLikedByMe: post.likedByMe,
                              initialReposts: post.reposts,
                              initialRepostedByMe: post.repostedByMe,
                              initialBookmarked: post.bookmarked,
                              initialRepliesCount: post.replies.length,
                            }}
                          />
                        )}

                        {/* Optional Gradient Snap Card */}
                        {post.imageGradient && !post.mediaUrl && (
                          <CampusSnapCard
                            gradient={post.imageGradient}
                            label={post.imageLabel ?? "Live around HAU"}
                            campusSpot={post.campusSpot}
                            authorLabel={
                              isAnon
                                ? "Anonymous Angelite"
                                : `${post.authorName} (${post.authorCollege})`
                            }
                            lightboxMeta={{
                              postId: post.id,
                              authorName: post.authorName,
                              authorHandle: post.authorHandle,
                              authorAvatar: post.authorAvatar,
                              authorCollege: post.authorCollege,
                              createdAt: post.createdAt,
                              campusSpot: post.campusSpot,
                              caption: post.content,
                              postHref: `/post/${encodeURIComponent(post.id)}`,
                              isAnonymous: isAnon,
                              initialLikes: post.likes,
                              initialLikedByMe: post.likedByMe,
                              initialReposts: post.reposts,
                              initialRepostedByMe: post.repostedByMe,
                              initialBookmarked: post.bookmarked,
                              initialRepliesCount: post.replies.length,
                            }}
                          />
                        )}

                        {/* Optional Inline Campus Spot (hashtags remain inline inside post text only) */}
                        {post.campusSpot && (
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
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
                          </div>
                        )}
                      </div>

                      {/* Action Bar */}
                      <div className="mt-3.5 flex flex-nowrap items-center justify-between gap-0.5 border-t border-zinc-100 pt-2.5 sm:gap-2">
                        <div className="flex items-center gap-0.5 sm:gap-2">
                          {/* Like */}
                          <motion.button
                            type="button"
                            aria-pressed={Boolean(post.likedByMe)}
                            aria-label={`${post.likedByMe ? "Unlike" : "Like"} post (${post.likes} likes)`}
                            whileTap={{ scale: 0.88 }}
                            onClick={() => handleToggleLike(post.id)}
                            className={cn(
                              "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-medium transition sm:min-h-[40px] sm:min-w-[40px] sm:px-3",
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
                                  "h-5 w-5",
                                  post.likedByMe && "fill-rose-700 text-rose-700"
                                )}
                                strokeWidth={1.5}
                              />
                            </motion.span>
                            <span className="tabular-nums">{post.likes}</span>
                          </motion.button>

                          {/* Replies Toggle */}
                          <button
                            type="button"
                            aria-expanded={isRepliesOpen}
                            aria-controls={isRepliesOpen ? `replies-${post.id}` : undefined}
                            aria-label={`${isRepliesOpen ? "Hide" : "Show"} replies (${post.replies.length})`}
                            onClick={() => handleToggleReplies(post.id)}
                            className={cn(
                              "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-medium transition sm:min-h-[40px] sm:min-w-[40px] sm:px-3",
                              isRepliesOpen
                                ? "bg-zinc-100 text-zinc-950"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            )}
                          >
                            <MessageCircle
                              aria-hidden="true"
                              className="h-5 w-5"
                              strokeWidth={1.5}
                            />
                            <span className="tabular-nums">{post.replies.length}</span>
                          </button>

                          {/* Repost */}
                          <motion.button
                            type="button"
                            aria-pressed={isReposted}
                            aria-label={`${isReposted ? "Undo repost" : "Repost"} (${post.reposts} reposts)`}
                            whileTap={{ scale: 0.9 }}
                            onClick={() => handleToggleRepost(post.id)}
                            className={cn(
                              "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-2 py-1.5 text-sm font-medium transition sm:min-h-[40px] sm:min-w-[40px] sm:px-3",
                              isReposted
                                ? "bg-emerald-50 text-emerald-800"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            )}
                          >
                            <Repeat2 aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                            <span className="tabular-nums">{post.reposts}</span>
                          </motion.button>

                          {/* Bookmark */}
                          <motion.button
                            type="button"
                            aria-pressed={Boolean(post.bookmarked)}
                            whileTap={{ scale: 0.88 }}
                            onClick={() => handleToggleBookmark(post.id)}
                            aria-label={post.bookmarked ? "Remove bookmark" : "Bookmark post"}
                            className={cn(
                              "inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full p-2 transition sm:min-h-[40px] sm:min-w-[40px]",
                              post.bookmarked
                                ? "bg-amber-50 text-amber-800"
                                : "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                            )}
                          >
                            <Bookmark
                              aria-hidden="true"
                              className={cn(
                                "h-5 w-5",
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
                          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-2.5 py-1.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] active:scale-95 sm:min-h-[40px] sm:px-3"
                        >
                          <Share2
                            aria-hidden="true"
                            className="h-5 w-5"
                            strokeWidth={1.5}
                          />
                          <span className="hidden sm:inline">Share</span>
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
                              <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-medium text-zinc-600 tabular-nums">
                                  {post.replies.length}{" "}
                                  {post.replies.length === 1
                                    ? "reply"
                                    : "replies"}
                                </span>
                                <Link
                                  href={`/post/${encodeURIComponent(post.id)}`}
                                  onClick={() => playAsmrSfx("click")}
                                  className="inline-flex min-h-[32px] cursor-pointer items-center text-xs font-semibold text-[#7B1113] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                >
                                  View full thread
                                </Link>
                              </div>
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
                                          highlighted={
                                            highlightedReplyId === reply.id
                                          }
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
                                                highlighted={
                                                  highlightedReplyId ===
                                                  child.id
                                                }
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
                    </article>
                  );
                })
              )}
            </AnimatePresence>
            </div>
            {hasMorePosts && nextCursor && (
              <div className="mt-4 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMorePosts}
                  aria-busy={loadingMorePosts}
                  onClick={() => void handleLoadMorePosts()}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-400 bg-white px-6 text-sm font-semibold text-zinc-900 shadow-2xs transition hover:border-zinc-700 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {loadingMorePosts && (
                    <Loader2
                      aria-hidden="true"
                      className="h-4 w-4 animate-spin text-[#7B1113]"
                      strokeWidth={1.75}
                    />
                  )}
                  <span>
                    {loadingMorePosts ? "Loading..." : "Load more posts"}
                  </span>
                </button>
              </div>
            )}
          </SkeletonReveal>
        </section>

        {/* Sticky Right Campus Pulse Rail (lg+ Desktop) */}
        <aside
          aria-label="Campus highlights"
          className="no-scrollbar sticky top-4 -mx-4 hidden max-h-[calc(100dvh-1rem)] w-[352px] shrink-0 space-y-4 overflow-y-auto overscroll-contain px-4 pt-2 pb-6 lg:block xl:w-[368px]"
        >
          {/* 1. Quick Tap ID Card */}
          <Link
            href="/tap-id"
            onClick={() => playAsmrSfx("click")}
            className="group block rounded-3xl border border-zinc-200/80 bg-white p-4 shadow-2xs transition hover:border-[#7B1113]/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Image
                  src={currentUser.avatarUrl || DEMO_USER_PROFILE.avatarUrl}
                  alt={`${currentUser.firstName} ${currentUser.lastName}`}
                  width={40}
                  height={40}
                  unoptimized={shouldUnoptimizeImage(
                    currentUser.avatarUrl || DEMO_USER_PROFILE.avatarUrl
                  )}
                  className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                />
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
          </Link>

          {/* 2. Top Music Twin Holographic Match Card */}
          <HolographicMusicTwinCard
            topMusicTwin={topMusicTwin}
            musicTwinLoaded={musicTwinLoaded}
            musicTwinsUnlocked={musicTwinsUnlocked}
          />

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
              <p className="px-2 py-4 text-center text-xs text-zinc-600">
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
                            <p
                              className={cn(
                                "truncate text-sm font-semibold",
                                active ? "text-[#7B1113]" : "text-[#B91C1C]"
                              )}
                            >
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

      {/* Full-Canvas Camera-First IG-Style Story Composer Modal */}
      <StoryComposerModal
        open={addSnapOpen}
        onClose={handleCloseAddSnap}
        currentUser={currentUser}
        onStoryCreated={handleStoryCreated}
        onStorySynced={handleStorySynced}
        onAnnounce={setLiveAnnouncement}
      />

      {/* Full-Screen Animated Story Viewer Modal */}
      <AnimatePresence>
        {activeStory && activeGroup && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/90 p-0 backdrop-blur-lg sm:p-6"
            onClick={closeStoryViewer}
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label={`${activeStory.authorName}'s campus story`}
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.95 }
              }
              animate={{ opacity: 1, scale: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.95 }
              }
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="relative h-full w-full max-w-md overflow-hidden sm:h-[82vh] sm:max-h-[740px] sm:rounded-3xl"
              style={{ perspective: 1100 }}
            >
              <AnimatePresence
                initial={false}
                custom={storySlideDirection}
                mode="popLayout"
              >
                <motion.div
                  key={activeGroup.authorKey}
                  custom={storySlideDirection}
                  variants={
                    prefersReducedMotion
                      ? STORY_REDUCED_VARIANTS
                      : STORY_SLIDE_VARIANTS
                  }
                  initial="enter"
                  animate="center"
                  exit="exit"
                  transition={
                    prefersReducedMotion
                      ? { duration: 0.14 }
                      : {
                          x: {
                            type: "spring",
                            stiffness: 320,
                            damping: 32,
                            mass: 0.85,
                          },
                          opacity: { duration: 0.2 },
                          scale: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                          rotateY: {
                            type: "spring",
                            stiffness: 320,
                            damping: 32,
                          },
                        }
                  }
                  drag="x"
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.42}
                  dragDirectionLock
                  onDragStart={() => {
                    clearStoryHoldState();
                    setStoryHoldPaused(true);
                  }}
                  onDragEnd={handleStoryDragEnd}
                  className="absolute inset-0 flex cursor-grab select-none flex-col overflow-hidden bg-black text-white shadow-2xl active:cursor-grabbing sm:rounded-3xl"
                >
              {/* Section A: Curved Story Media Frame (ends cleanly above the bottom black dock) */}
              <div
                className={cn(
                  "relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-b-[26px] bg-gradient-to-br px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 sm:rounded-[26px] sm:px-5 sm:pt-5",
                  activeStory.mediaGradient
                )}
              >
              {activeStory.mediaUrl && (
                <>
                  {/* Soft ambient blurred backdrop so any photo aspect ratio feels framed */}
                  <Image
                    src={activeStory.mediaUrl}
                    alt=""
                    aria-hidden="true"
                    fill
                    sizes="(max-width: 768px) 100vw, 448px"
                    unoptimized={shouldUnoptimizeImage(activeStory.mediaUrl)}
                    className="pointer-events-none scale-110 object-cover opacity-50 blur-2xl"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-black/25"
                  />
                  {/* Crisp full-subject foreground photo inside the curved frame */}
                  <Image
                    src={activeStory.mediaUrl}
                    alt={
                      activeStory.caption ||
                      `${activeStory.authorName}'s campus story`
                    }
                    fill
                    sizes="(max-width: 768px) 100vw, 448px"
                    unoptimized={shouldUnoptimizeImage(activeStory.mediaUrl)}
                    className="pointer-events-none object-contain"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/50"
                  />
                </>
              )}
              {/* Top Progress Bars (only segments for THIS person's stories) + Author Header */}
              <div className="relative z-20 space-y-3">
                <div
                  aria-hidden="true"
                  className="grid gap-1.5"
                  style={{
                    gridTemplateColumns: `repeat(${activeGroup.items.length}, minmax(0, 1fr))`,
                  }}
                >
                  {activeGroup.items.map((story, idx) => {
                    const isPast = idx < activeStoryItemIndex;
                    const isCurrent = idx === activeStoryItemIndex;
                    return (
                      <div
                        key={story.id}
                        className="h-1 overflow-hidden rounded-full bg-white/30"
                      >
                        {isPast && <div className="h-full w-full bg-white" />}
                        {isCurrent && (
                          <div
                            ref={(el) => {
                              const barKey = `${story.id}-${idx}`;
                              if (el) {
                                storyProgressBarMapRef.current.set(barKey, el);
                              } else {
                                storyProgressBarMapRef.current.delete(barKey);
                              }
                            }}
                            className="h-full w-full origin-left bg-white will-change-transform"
                            style={{
                              transform: prefersReducedMotion
                                ? "scaleX(1)"
                                : "scaleX(0)",
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <Link
                    href={profileHrefFromHandle(activeStory.handle)}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      playAsmrSfx("tap");
                      closeStoryViewer();
                    }}
                    className="flex min-w-0 items-center gap-2.5 rounded-full pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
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
                        <p className="truncate text-sm font-bold text-white hover:underline">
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
                  </Link>

                  <div
                    className="flex shrink-0 items-center gap-1.5"
                    onPointerDown={(e) => e.stopPropagation()}
                  >
                    {activeGroup.isCurrentUser && (
                      <button
                        type="button"
                        aria-label="Add another campus story"
                        onClick={() => {
                          playAsmrSfx("click");
                          closeStoryViewer();
                          setAddSnapOpen(true);
                        }}
                        className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white"
                      >
                        <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    )}

                    <button
                      type="button"
                      aria-pressed={storyPaused}
                      aria-label={storyPaused ? "Resume story" : "Pause story"}
                      onClick={toggleStoryPause}
                      className={cn(
                        "flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full backdrop-blur-xs transition focus-visible:outline-2 focus-visible:outline-white",
                        storyPaused
                          ? "bg-white text-zinc-950 hover:bg-zinc-100"
                          : "bg-black/35 text-white hover:bg-black/55"
                      )}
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
                      className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/35 text-white backdrop-blur-xs transition hover:bg-black/55 focus-visible:outline-2 focus-visible:outline-white"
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

              {/* Interactive 3-Zone Tap (Prev / Pause-Resume / Next) & Long-Press Hold-to-Pause Layer */}
              <div
                onPointerDown={handleStoryPointerDown}
                onPointerMove={handleStoryPointerMove}
                onPointerUp={handleStoryPointerRelease}
                onPointerCancel={handleStoryPointerRelease}
                onPointerLeave={handleStoryPointerRelease}
                onContextMenu={(e) => e.preventDefault()}
                className="absolute inset-x-0 top-24 bottom-4 z-10 flex select-none"
              >
                <button
                  type="button"
                  aria-label="Previous story"
                  onClick={() => {
                    if (consumeSuppressedStoryClick()) return;
                    playAsmrSfx("tap");
                    goToPrevStory();
                  }}
                  className="flex h-full w-[26%] cursor-pointer items-center justify-start pl-2 text-white/0 transition hover:text-white/90 focus-visible:text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ChevronLeft aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} />
                </button>

                <button
                  type="button"
                  aria-pressed={storyPaused}
                  aria-label={storyPaused ? "Resume story" : "Pause story"}
                  onClick={() => {
                    if (consumeSuppressedStoryClick()) return;
                    toggleStoryPause();
                  }}
                  className="flex h-full flex-1 cursor-pointer items-center justify-center focus-visible:outline-2 focus-visible:outline-white"
                />

                <button
                  type="button"
                  aria-label="Next story"
                  onClick={() => {
                    if (consumeSuppressedStoryClick()) return;
                    playAsmrSfx("tap");
                    goToNextStory();
                  }}
                  className="flex h-full w-[26%] cursor-pointer items-center justify-end pr-2 text-white/0 transition hover:text-white/90 focus-visible:text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <ChevronRight aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} />
                </button>
              </div>

              {/* Floating Icon Reaction Bursts */}
              <div className="pointer-events-none absolute right-5 bottom-16 z-30 flex flex-col items-center">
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

              {/* Story Caption inside the curved media frame */}
              {activeStory.caption.trim() && (
                <div className="relative z-20 rounded-2xl bg-black/45 p-4 backdrop-blur-md">
                  <p className="text-base font-medium leading-relaxed text-white">
                    {activeStory.caption}
                  </p>
                </div>
              )}
              </div>

              {/* Section B: Bottom Black Dock below the curved media frame */}
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="relative z-20 shrink-0 bg-black px-3.5 pt-3 pb-[max(0.9rem,env(safe-area-inset-bottom))] sm:px-4 sm:pb-4"
              >
                <div className="flex items-center justify-between gap-2 rounded-full border border-white/15 bg-zinc-900/90 px-3 py-1.5">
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
                          className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-full transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-white"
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
                    className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-white"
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
              </AnimatePresence>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Create / Edit Post Modal (isolated component for smooth typing & upload progress) */}
      <CreatePostModal
        key={editingPost ? `edit-${editingPost.id}` : "create"}
        open={composerOpen || Boolean(editingPost)}
        editingPost={editingPost}
        onClose={handleCloseComposer}
        currentUser={currentUser}
        onPostCreated={handlePostCreated}
        onPostSynced={handlePostSynced}
        onPostSyncFailed={handlePostSyncFailed}
        onPostUpdated={handlePostUpdated}
        onDraftChange={setComposerDraftPreview}
        onAnnounce={setLiveAnnouncement}
      />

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
