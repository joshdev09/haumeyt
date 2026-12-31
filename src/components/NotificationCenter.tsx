"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Bell,
  CheckCheck,
  Heart,
  IdCard,
  Loader2,
  MessageCircle,
  Repeat2,
  UserCheck,
  UserPlus,
  X,
} from "lucide-react";
import { SkeletonBlock, SkeletonReveal } from "@/components/SkeletonReveal";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import {
  disableDevicePushNotifications,
  enableDevicePushNotifications,
  getActivePushSubscription,
  getPushEnvironment,
} from "@/lib/pushNotifications";
import {
  NOTIFICATION_BUCKET_ORDER,
  formatGroupedActorsLabel,
  formatNotificationVerb,
  matchesNotificationFilter,
} from "@/lib/notifications";
import { cn, playAsmrSfx } from "@/lib/utils";
import type {
  GroupedNotificationItem,
  NotificationFilter,
  NotificationType,
  NotificationsApiResponse,
} from "@/types";

const NOTIFICATIONS_CACHE_KEY = "haumeyt_notifications_v1";
const POLL_INTERVAL_MS = 45000;

interface NotificationsStoreSnapshot {
  items: GroupedNotificationItem[];
  unreadCount: number;
  totalCount: number;
  loaded: boolean;
  error: string | null;
}

const SERVER_SNAPSHOT: NotificationsStoreSnapshot = {
  items: [],
  unreadCount: 0,
  totalCount: 0,
  loaded: false,
  error: null,
};

let storeState: NotificationsStoreSnapshot = SERVER_SNAPSHOT;
let storeEpoch = 0;
const storeListeners = new Set<() => void>();
let activeSubscribers = 0;
let pollTimerId: number | null = null;
let inFlightFetch: Promise<void> | null = null;
let cacheHydrated = false;
let windowListenersAttached = false;

function emitStoreChange() {
  storeListeners.forEach((listener) => listener());
}

function saveCache(snapshot: NotificationsStoreSnapshot) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      NOTIFICATIONS_CACHE_KEY,
      JSON.stringify({
        items: snapshot.items.slice(0, 60),
        unreadCount: snapshot.unreadCount,
        totalCount: snapshot.totalCount,
      })
    );
  } catch {
    // Ignore storage quota errors safely.
  }
}

function hydrateCacheOnce() {
  if (cacheHydrated || typeof window === "undefined") return;
  cacheHydrated = true;
  try {
    const raw = window.sessionStorage.getItem(NOTIFICATIONS_CACHE_KEY);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<NotificationsStoreSnapshot>;
    if (Array.isArray(parsed.items)) {
      storeState = {
        items: parsed.items,
        unreadCount: typeof parsed.unreadCount === "number" ? parsed.unreadCount : 0,
        totalCount: typeof parsed.totalCount === "number" ? parsed.totalCount : parsed.items.length,
        loaded: true,
        error: null,
      };
      emitStoreChange();
    }
  } catch {
    // Ignore malformed cache safely.
  }
}

async function fetchNotifications(): Promise<void> {
  if (inFlightFetch) return inFlightFetch;
  const startEpoch = storeEpoch;
  inFlightFetch = (async () => {
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (res.status === 401) {
        if (storeEpoch !== startEpoch) return;
        storeState = {
          items: [],
          unreadCount: 0,
          totalCount: 0,
          loaded: true,
          error: null,
        };
        if (typeof window !== "undefined") {
          try {
            window.sessionStorage.removeItem(NOTIFICATIONS_CACHE_KEY);
          } catch {
            // Ignore storage removal errors safely.
          }
        }
        emitStoreChange();
        return;
      }
      const data = (await res.json()) as NotificationsApiResponse;
      if (storeEpoch !== startEpoch) return;
      if (!res.ok || !data.ok) {
        storeState = {
          ...storeState,
          loaded: true,
          error: data.error ?? "Unable to load notifications.",
        };
        emitStoreChange();
        return;
      }
      storeState = {
        items: Array.isArray(data.items) ? data.items : [],
        unreadCount: Math.max(0, data.unreadCount ?? 0),
        totalCount: Math.max(0, data.totalCount ?? 0),
        loaded: true,
        error: null,
      };
      saveCache(storeState);
      emitStoreChange();
    } catch {
      if (storeEpoch !== startEpoch) return;
      storeState = {
        ...storeState,
        loaded: true,
        error: storeState.items.length > 0 ? null : "Network error loading notifications.",
      };
      emitStoreChange();
    } finally {
      inFlightFetch = null;
    }
  })();
  return inFlightFetch;
}

function handleVisibilityOrFocus() {
  if (typeof document !== "undefined" && document.hidden) return;
  void fetchNotifications();
}

function subscribeNotifications(listener: () => void): () => void {
  storeListeners.add(listener);
  activeSubscribers += 1;

  if (typeof window !== "undefined") {
    if (activeSubscribers === 1) {
      hydrateCacheOnce();
      void Promise.resolve().then(() => {
        void fetchNotifications();
      });
      pollTimerId = window.setInterval(() => {
        if (!document.hidden) {
          void fetchNotifications();
        }
      }, POLL_INTERVAL_MS);
      if (!windowListenersAttached) {
        windowListenersAttached = true;
        window.addEventListener("focus", handleVisibilityOrFocus);
        document.addEventListener("visibilitychange", handleVisibilityOrFocus);
      }
    }
  }

  return () => {
    storeListeners.delete(listener);
    activeSubscribers = Math.max(0, activeSubscribers - 1);
    if (activeSubscribers === 0 && typeof window !== "undefined") {
      if (pollTimerId !== null) {
        window.clearInterval(pollTimerId);
        pollTimerId = null;
      }
      if (windowListenersAttached) {
        windowListenersAttached = false;
        window.removeEventListener("focus", handleVisibilityOrFocus);
        document.removeEventListener("visibilitychange", handleVisibilityOrFocus);
      }
    }
  };
}

function getNotificationsSnapshot(): NotificationsStoreSnapshot {
  return storeState;
}

function getServerNotificationsSnapshot(): NotificationsStoreSnapshot {
  return SERVER_SNAPSHOT;
}

function applyOptimisticMarkRead(ids: string[] | "all") {
  storeEpoch += 1;
  if (ids === "all") {
    storeState = {
      ...storeState,
      unreadCount: 0,
      items: storeState.items.map((item) => ({
        ...item,
        isRead: true,
        bucket: item.bucket === "New" ? "Today" : item.bucket,
      })),
    };
  } else {
    const idSet = new Set(ids);
    let cleared = 0;
    const nextItems = storeState.items.map((item) => {
      const overlaps = item.notificationIds.some((nid) => idSet.has(nid));
      if (!overlaps || item.isRead) return item;
      cleared += item.notificationIds.filter((nid) => idSet.has(nid)).length;
      return {
        ...item,
        isRead: true,
        bucket: item.bucket === "New" ? "Today" : item.bucket,
      };
    });
    storeState = {
      ...storeState,
      unreadCount: Math.max(0, storeState.unreadCount - cleared),
      items: nextItems,
    };
  }
  saveCache(storeState);
  emitStoreChange();
}

function applyOptimisticFollowState(actorEmail: string, nextFollowing: boolean) {
  storeEpoch += 1;
  const normalized = actorEmail.trim().toLowerCase();
  storeState = {
    ...storeState,
    items: storeState.items.map((item) => {
      if (
        item.type === "follow" &&
        item.actors[0]?.email?.trim().toLowerCase() === normalized
      ) {
        return { ...item, isFollowingActor: nextFollowing };
      }
      return item;
    }),
  };
  saveCache(storeState);
  emitStoreChange();
}

function TypeBadge({ type }: { type: NotificationType }) {
  if (type === "post_like" || type === "reply_like" || type === "story_react") {
    return (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-rose-700 text-white"
      >
        <Heart className="h-2.5 w-2.5 fill-current" strokeWidth={1.75} />
      </span>
    );
  }
  if (type === "post_reply") {
    return (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-sky-700 text-white"
      >
        <MessageCircle className="h-2.5 w-2.5" strokeWidth={2} />
      </span>
    );
  }
  if (type === "post_repost") {
    return (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-700 text-white"
      >
        <Repeat2 className="h-2.5 w-2.5" strokeWidth={2} />
      </span>
    );
  }
  if (type === "tap_id") {
    return (
      <span
        aria-hidden="true"
        className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-[#7B1113] text-white"
      >
        <IdCard className="h-2.5 w-2.5" strokeWidth={2} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-zinc-900 text-white"
    >
      <UserPlus className="h-2.5 w-2.5" strokeWidth={2} />
    </span>
  );
}

const FILTER_OPTIONS: Array<{ id: NotificationFilter; label: string }> = [
  { id: "all", label: "All" },
  { id: "likes", label: "Likes" },
  { id: "replies", label: "Replies" },
  { id: "follows", label: "Follows" },
];

export function NotificationBellButton({
  className,
  variant = "icon",
}: {
  className?: string;
  variant?: "icon" | "nav-item";
}) {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const snapshot = useSyncExternalStore(
    subscribeNotifications,
    getNotificationsSnapshot,
    getServerNotificationsSnapshot
  );

  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<NotificationFilter>("all");
  const [pendingFollowEmail, setPendingFollowEmail] = useState<string | null>(
    null
  );
  const [followError, setFollowError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [pushStatus, setPushStatus] = useState<
    "checking" | "enabled" | "disabled" | "denied" | "ios-install" | "unsupported"
  >("checking");
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);

  const triggerButtonRef = useRef<HTMLButtonElement | null>(null);
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const closeButtonRef = useRef<HTMLButtonElement | null>(null);
  const tabRefs = useRef<Record<NotificationFilter, HTMLButtonElement | null>>({
    all: null,
    likes: null,
    replies: null,
    follows: null,
  });

  useEffect(() => {
    if (!pushError) return;
    const timer = window.setTimeout(() => setPushError(null), 4500);
    return () => window.clearTimeout(timer);
  }, [pushError]);

  useEffect(() => {
    if (!followError) return;
    const timer = window.setTimeout(() => setFollowError(null), 4500);
    return () => window.clearTimeout(timer);
  }, [followError]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void Promise.resolve().then(async () => {
      const env = getPushEnvironment();
      if (cancelled) return;
      if (env.needsIosInstall) {
        setPushStatus("ios-install");
        return;
      }
      if (!env.supported) {
        setPushStatus("unsupported");
        return;
      }
      if (env.permission === "denied") {
        setPushStatus("denied");
        return;
      }
      const existing = await getActivePushSubscription();
      if (cancelled) return;
      setPushStatus(existing ? "enabled" : "disabled");
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  async function handleToggleDevicePush() {
    if (pushBusy) return;
    playAsmrSfx("tap");
    setPushBusy(true);
    setPushError(null);

    if (pushStatus === "enabled") {
      const result = await disableDevicePushNotifications();
      if (result.ok) {
        setPushStatus("disabled");
        setLiveAnnouncement("Device notifications turned off.");
      } else {
        setPushError(result.error ?? "Unable to turn off notifications.");
      }
      setPushBusy(false);
      return;
    }

    const result = await enableDevicePushNotifications();
    if (result.ok) {
      setPushStatus("enabled");
      setLiveAnnouncement("Device notifications enabled.");
    } else if (result.permission === "denied") {
      setPushStatus("denied");
      setPushError(result.error ?? "Notifications are blocked in settings.");
    } else {
      setPushError(result.error ?? "Unable to enable device notifications.");
    }
    setPushBusy(false);
  }

  function closeDrawer(restoreFocus = true) {
    setOpen(false);
    if (restoreFocus) {
      window.requestAnimationFrame(() => {
        triggerButtonRef.current?.focus();
      });
    }
  }

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const focusTimer = window.setTimeout(() => {
      closeButtonRef.current?.focus();
    }, 30);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        window.requestAnimationFrame(() => {
          triggerButtonRef.current?.focus();
        });
        return;
      }

      if (event.key === "Tab" && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement as HTMLElement | null;

        if (event.shiftKey && (active === first || !drawerRef.current.contains(active))) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && (active === last || !drawerRef.current.contains(active))) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function handleTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) {
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % FILTER_OPTIONS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + FILTER_OPTIONS.length) % FILTER_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = FILTER_OPTIONS.length - 1;
    } else {
      return;
    }

    event.preventDefault();
    const nextOption = FILTER_OPTIONS[nextIndex];
    playAsmrSfx("tap");
    setFilter(nextOption.id);
    setLiveAnnouncement(`Showing ${nextOption.label} notifications.`);
    tabRefs.current[nextOption.id]?.focus();
  }

  const unreadCount = isClient ? snapshot.unreadCount : 0;
  const badgeText = unreadCount > 9 ? "9+" : String(unreadCount);

  const filteredItems = snapshot.items.filter((item) =>
    matchesNotificationFilter(item, filter)
  );

  const groupedBuckets = NOTIFICATION_BUCKET_ORDER.map((bucket) => ({
    bucket,
    items: filteredItems.filter((item) => item.bucket === bucket),
  })).filter((group) => group.items.length > 0);

  async function handleOpen() {
    playAsmrSfx("tap");
    setOpen(true);
    await fetchNotifications();
  }

  async function handleMarkAllRead() {
    playAsmrSfx("click");
    applyOptimisticMarkRead("all");
    setLiveAnnouncement("All notifications marked as read.");
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAll: true }),
      });
    } catch {
      void fetchNotifications();
    }
  }

  async function handleRowClick(item: GroupedNotificationItem) {
    playAsmrSfx("tap");
    if (!item.isRead && item.notificationIds.length > 0) {
      applyOptimisticMarkRead(item.notificationIds);
      void fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationIds: item.notificationIds }),
      }).catch(() => {});
    }
    closeDrawer(false);
    router.push(item.href);
  }

  async function handleFollowToggle(item: GroupedNotificationItem) {
    const actorEmail = item.actors[0]?.email;
    const actorName = item.actors[0]?.name || "this student";
    if (!actorEmail || pendingFollowEmail === actorEmail) return;

    playAsmrSfx("select");
    const prevFollowing = Boolean(item.isFollowingActor);
    const nextFollowing = !prevFollowing;
    setFollowError(null);
    setPendingFollowEmail(actorEmail);
    applyOptimisticFollowState(actorEmail, nextFollowing);
    if (!item.isRead && item.notificationIds.length > 0) {
      applyOptimisticMarkRead(item.notificationIds);
      void fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationIds: item.notificationIds }),
      }).catch(() => {});
    }
    setLiveAnnouncement(
      nextFollowing ? `Now following ${actorName}.` : `Unfollowed ${actorName}.`
    );

    try {
      const res = await fetch("/api/profile/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetEmail: actorEmail }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        following?: boolean;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        applyOptimisticFollowState(actorEmail, prevFollowing);
        const msg = data.error ?? "Could not update follow status.";
        setFollowError(msg);
        setLiveAnnouncement(msg);
        return;
      }
      const confirmedFollowing = Boolean(data.following);
      applyOptimisticFollowState(actorEmail, confirmedFollowing);
      setLiveAnnouncement(
        confirmedFollowing
          ? `Now following ${actorName}.`
          : `Unfollowed ${actorName}.`
      );
    } catch {
      applyOptimisticFollowState(actorEmail, prevFollowing);
      setFollowError("Network error while updating follow status.");
      setLiveAnnouncement("Could not update follow status.");
    } finally {
      setPendingFollowEmail(null);
    }
  }

  return (
    <>
      {variant === "nav-item" ? (
        <button
          ref={triggerButtonRef}
          type="button"
          onClick={() => void handleOpen()}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? "notifications-drawer" : undefined}
          aria-label={
            unreadCount > 0
              ? `Notifications, ${unreadCount} unread`
              : "Notifications"
          }
          className={cn(
            "relative flex min-h-[44px] w-full cursor-pointer items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
            open
              ? "bg-zinc-100 text-zinc-950"
              : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950",
            className
          )}
        >
          <Bell
            aria-hidden="true"
            className={cn(
              "h-5 w-5 shrink-0",
              open ? "text-[#7B1113]" : "text-zinc-600"
            )}
            strokeWidth={1.5}
          />
          <span className="flex-1 truncate">Notifications</span>
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="inline-flex min-h-[20px] min-w-[20px] shrink-0 items-center justify-center rounded-full bg-[#7B1113] px-1.5 text-[11px] font-bold leading-none text-white tabular-nums"
            >
              {badgeText}
            </span>
          )}
        </button>
      ) : (
        <button
          ref={triggerButtonRef}
          type="button"
          onClick={() => void handleOpen()}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-controls={open ? "notifications-drawer" : undefined}
          aria-label={
            unreadCount > 0
              ? `Notifications, ${unreadCount} unread`
              : "Notifications"
          }
          className={cn(
            "relative inline-flex h-11 w-11 min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
            className
          )}
        >
          <Bell aria-hidden="true" className="h-[22px] w-[22px]" strokeWidth={1.75} />
          {unreadCount > 0 && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1.5 right-1.5 inline-flex min-h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#7B1113] px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white tabular-nums"
            >
              {badgeText}
            </span>
          )}
        </button>
      )}

      {isClient && typeof document !== "undefined"
        ? createPortal(
            <AnimatePresence>
              {open && (
                <motion.div
                  key="notifications-backdrop"
                  initial={prefersReducedMotion ? false : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                  onClick={() => closeDrawer(true)}
                  className="fixed inset-0 z-[80] flex justify-end bg-black/45 backdrop-blur-xs"
                >
                  <motion.div
                    ref={drawerRef}
                    id="notifications-drawer"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="notifications-drawer-title"
                    initial={prefersReducedMotion ? false : { x: "100%" }}
                    animate={{ x: 0 }}
                    exit={prefersReducedMotion ? { opacity: 0 } : { x: "100%" }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 360, damping: 34 }
                    }
                    onClick={(event) => event.stopPropagation()}
                    className="flex h-dvh w-full max-w-md flex-col border-l border-zinc-300 bg-white shadow-2xl"
                  >
                    <div
                      className="sr-only"
                      role="status"
                      aria-live="polite"
                      aria-atomic="true"
                    >
                      {liveAnnouncement}
                    </div>

                    {/* Drawer Header */}
                    <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))]">
                      <div className="flex min-w-0 items-center gap-2">
                        <h2
                          id="notifications-drawer-title"
                          className="text-lg font-bold tracking-tight text-zinc-950"
                        >
                          Notifications
                        </h2>
                        {snapshot.unreadCount > 0 && (
                          <span className="rounded-full bg-[#7B1113]/10 px-2 py-0.5 text-xs font-semibold text-[#7B1113] tabular-nums">
                            {snapshot.unreadCount} new
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {snapshot.unreadCount > 0 && (
                          <button
                            type="button"
                            onClick={() => void handleMarkAllRead()}
                            className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 rounded-full px-3 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                          >
                            <CheckCheck
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                              strokeWidth={1.75}
                            />
                            <span>Mark all read</span>
                          </button>
                        )}
                        <button
                          ref={closeButtonRef}
                          type="button"
                          onClick={() => closeDrawer(true)}
                          aria-label="Close notifications"
                          className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-400/80 text-zinc-900 transition hover:border-zinc-700 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>

                    {/* Filter Pills (WAI-ARIA Tabs Pattern) */}
                    <div
                      role="tablist"
                      aria-label="Filter notifications"
                      className="flex gap-2 overflow-x-auto border-b border-zinc-200 px-4 py-2.5 no-scrollbar"
                    >
                      {FILTER_OPTIONS.map((opt, index) => {
                        const active = filter === opt.id;
                        return (
                          <button
                            key={opt.id}
                            ref={(el) => {
                              tabRefs.current[opt.id] = el;
                            }}
                            id={`notifications-tab-${opt.id}`}
                            type="button"
                            role="tab"
                            tabIndex={active ? 0 : -1}
                            aria-selected={active}
                            aria-controls="notifications-tabpanel"
                            onKeyDown={(e) => handleTabKeyDown(e, index)}
                            onClick={() => {
                              playAsmrSfx("tap");
                              setFilter(opt.id);
                              setLiveAnnouncement(
                                `Showing ${opt.label} notifications.`
                              );
                            }}
                            className={cn(
                              "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center rounded-full px-4 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                              active
                                ? "bg-zinc-950 text-white"
                                : "border border-zinc-500 bg-white text-zinc-900 hover:bg-zinc-100"
                            )}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>

                    {/* Device Push Notification Toggle (Mobile & Desktop PWA) */}
                    {pushStatus !== "unsupported" && (
                      <div className="border-b border-zinc-200 bg-[#FAFAFB] px-4 py-2.5">
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Image
                              src="/icons/icon-192.png"
                              alt=""
                              aria-hidden="true"
                              width={28}
                              height={28}
                              unoptimized
                              className="h-7 w-7 shrink-0 rounded-lg border border-zinc-200 bg-white object-contain"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-zinc-950">
                                Device Notifications
                              </p>
                              <p className="truncate text-[11px] text-zinc-700">
                                {pushStatus === "enabled"
                                  ? "Alerts enabled on this device"
                                  : pushStatus === "ios-install"
                                    ? "Install to Home Screen for iPhone alerts"
                                    : pushStatus === "denied"
                                      ? "Blocked in browser settings"
                                      : "Get alerts for likes, replies, and DMs"}
                              </p>
                            </div>
                          </div>

                          {pushStatus === "enabled" || pushStatus === "disabled" ? (
                            <button
                              type="button"
                              disabled={pushBusy}
                              onClick={() => void handleToggleDevicePush()}
                              className={cn(
                                "inline-flex min-h-[38px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60",
                                pushStatus === "enabled"
                                  ? "border border-zinc-400 bg-white text-zinc-900 hover:bg-zinc-100"
                                  : "bg-[#7B1113] text-white hover:bg-[#5E0D0F]"
                              )}
                            >
                              {pushBusy && (
                                <Loader2
                                  aria-hidden="true"
                                  className="h-3.5 w-3.5 animate-spin"
                                  strokeWidth={1.75}
                                />
                              )}
                              <span>
                                {pushStatus === "enabled" ? "Turn Off" : "Turn On"}
                              </span>
                            </button>
                          ) : null}
                        </div>

                        <AnimatePresence initial={false}>
                          {pushError && (
                            <motion.p
                              key={pushError}
                              role="alert"
                              initial={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, y: 4 }
                              }
                              animate={{ opacity: 1, y: 0 }}
                              exit={
                                prefersReducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, y: -4 }
                              }
                              transition={{
                                duration: prefersReducedMotion ? 0.15 : 0.25,
                              }}
                              className="mt-2 rounded-xl border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-medium text-rose-900"
                            >
                              {pushError}
                            </motion.p>
                          )}
                        </AnimatePresence>
                      </div>
                    )}

                    {/* Notification List */}
                    <AnimatePresence initial={false}>
                      {followError && (
                        <motion.p
                          key={followError}
                          role="alert"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: -4 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: -4 }
                          }
                          transition={{
                            duration: prefersReducedMotion ? 0.15 : 0.22,
                          }}
                          className="mx-4 mt-2.5 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
                        >
                          {followError}
                        </motion.p>
                      )}
                    </AnimatePresence>

                    <div
                      id="notifications-tabpanel"
                      role="tabpanel"
                      aria-labelledby={`notifications-tab-${filter}`}
                      tabIndex={0}
                      className="no-scrollbar flex-1 overflow-y-auto overscroll-contain pb-[max(1.5rem,env(safe-area-inset-bottom))] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]"
                    >
                      <SkeletonReveal
                        loading={!snapshot.loaded}
                        label="Loading notifications..."
                        skeleton={
                          <div className="divide-y divide-zinc-200 px-4 py-2">
                            {Array.from({ length: 6 }).map((_, idx) => (
                              <div key={idx} className="flex items-center gap-3 py-3">
                                <SkeletonBlock className="h-11 w-11 shrink-0 rounded-full" />
                                <div className="min-w-0 flex-1 space-y-2">
                                  <SkeletonBlock className="h-3.5 w-3/4 rounded-full" />
                                  <SkeletonBlock className="h-3 w-1/3 rounded-full" />
                                </div>
                                <SkeletonBlock className="h-10 w-10 shrink-0 rounded-xl" />
                              </div>
                            ))}
                          </div>
                        }
                      >
                      {snapshot.error && snapshot.items.length === 0 ? (
                        <div role="alert" className="px-6 py-16 text-center">
                          <p className="text-sm font-semibold text-zinc-950">
                            {snapshot.error}
                          </p>
                          <button
                            type="button"
                            onClick={() => void fetchNotifications()}
                            className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-5 text-xs font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                          >
                            Try again
                          </button>
                        </div>
                      ) : groupedBuckets.length === 0 ? (
                        <div className="flex flex-col items-center justify-center px-6 py-20 text-center">
                          <div
                            aria-hidden="true"
                            className="flex h-14 w-14 items-center justify-center rounded-full border border-zinc-300 bg-zinc-50 text-zinc-700"
                          >
                            <Bell className="h-6 w-6" strokeWidth={1.5} />
                          </div>
                          <p className="mt-4 text-sm font-semibold text-zinc-950">
                            All caught up
                          </p>
                          <p className="mt-1 max-w-xs text-xs leading-relaxed text-zinc-700">
                            Likes, replies, story reactions, follows, and Tap ID
                            scans will appear here.
                          </p>
                        </div>
                      ) : (
                        groupedBuckets.map((group) => (
                          <section
                            key={group.bucket}
                            aria-label={group.bucket}
                            className="py-2"
                          >
                            <h3 className="px-4 py-1.5 text-xs font-bold tracking-wide text-zinc-700 uppercase">
                              {group.bucket}
                            </h3>
                            <ul className="divide-y divide-zinc-200">
                              {group.items.map((item) => {
                                const primary = item.actors[0];
                                const secondary = item.actors[1];
                                const actorLabel = formatGroupedActorsLabel(
                                  item.actors,
                                  item.actorCount
                                );
                                const verb = formatNotificationVerb(
                                  item.type,
                                  item.snippet
                                );

                                return (
                                  <li
                                    key={item.id}
                                    className={cn(
                                      "flex items-center gap-3 border-l-4 px-3.5 py-3 transition",
                                      !item.isRead
                                        ? "border-l-[#7B1113] bg-[#7B1113]/[0.05]"
                                        : "border-l-transparent bg-white hover:bg-zinc-50"
                                    )}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => void handleRowClick(item)}
                                      className="flex min-h-[48px] min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-xl py-1 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                    >
                                      {/* Avatar Stack */}
                                      <div className="relative h-11 w-11 shrink-0">
                                        {secondary ? (
                                          <>
                                            <Image
                                              src={primary?.avatarUrl ?? "/images/accountant.svg"}
                                              alt=""
                                              width={30}
                                              height={30}
                                              unoptimized={shouldUnoptimizeImage(primary?.avatarUrl)}
                                              className="absolute top-0 left-0 h-7.5 w-7.5 rounded-full object-cover ring-2 ring-white"
                                            />
                                            <Image
                                              src={secondary.avatarUrl}
                                              alt=""
                                              width={30}
                                              height={30}
                                              unoptimized={shouldUnoptimizeImage(secondary.avatarUrl)}
                                              className="absolute right-0 bottom-0 h-7.5 w-7.5 rounded-full object-cover ring-2 ring-white"
                                            />
                                          </>
                                        ) : (
                                          <Image
                                            src={primary?.avatarUrl ?? "/images/accountant.svg"}
                                            alt=""
                                            width={44}
                                            height={44}
                                            unoptimized={shouldUnoptimizeImage(primary?.avatarUrl)}
                                            className="h-11 w-11 rounded-full object-cover ring-1 ring-zinc-300"
                                          />
                                        )}
                                        <span className="absolute -right-0.5 -bottom-0.5">
                                          <TypeBadge type={item.type} />
                                        </span>
                                      </div>

                                      {/* Copy */}
                                      <div className="min-w-0 flex-1">
                                        <p className="line-clamp-2 text-sm leading-snug text-zinc-900">
                                          {!item.isRead && (
                                            <span className="sr-only">
                                              Unread notification:{" "}
                                            </span>
                                          )}
                                          <span className="font-semibold text-zinc-950">
                                            {actorLabel}
                                          </span>{" "}
                                          <span className="text-zinc-700">
                                            {verb}
                                          </span>
                                        </p>
                                        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-medium text-zinc-700 tabular-nums">
                                          <span>{item.relativeTime}</span>
                                          {!item.isRead && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-[#7B1113]/10 px-1.5 py-0.5 text-[10px] font-bold text-[#7B1113]">
                                              <span
                                                aria-hidden="true"
                                                className="inline-block h-1.5 w-1.5 rounded-full bg-[#7B1113]"
                                              />
                                              <span>New</span>
                                            </span>
                                          )}
                                        </p>
                                      </div>
                                    </button>

                                    {/* Right Accessory: Follow button OR Media thumbnail */}
                                    {item.type === "follow" && primary?.email ? (
                                      <button
                                        type="button"
                                        disabled={pendingFollowEmail === primary.email}
                                        aria-busy={pendingFollowEmail === primary.email}
                                        aria-pressed={Boolean(item.isFollowingActor)}
                                        aria-label={
                                          item.isFollowingActor
                                            ? `Unfollow ${primary.name}`
                                            : `Follow back ${primary.name}`
                                        }
                                        onClick={() => void handleFollowToggle(item)}
                                        className={cn(
                                          "inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full px-3.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60",
                                          item.isFollowingActor
                                            ? "border border-emerald-700/35 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                                            : "bg-[#7B1113] text-white hover:bg-[#5E0D0F]"
                                        )}
                                      >
                                        {pendingFollowEmail === primary.email ? (
                                          <Loader2
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5 animate-spin"
                                            strokeWidth={1.75}
                                          />
                                        ) : item.isFollowingActor ? (
                                          <UserCheck
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5"
                                            strokeWidth={1.75}
                                          />
                                        ) : (
                                          <UserPlus
                                            aria-hidden="true"
                                            className="h-3.5 w-3.5"
                                            strokeWidth={1.75}
                                          />
                                        )}
                                        <span>
                                          {item.isFollowingActor
                                            ? "Following"
                                            : "Follow back"}
                                        </span>
                                      </button>
                                    ) : item.mediaThumbUrl ? (
                                      <Image
                                        src={item.mediaThumbUrl}
                                        alt=""
                                        width={44}
                                        height={44}
                                        unoptimized={shouldUnoptimizeImage(item.mediaThumbUrl)}
                                        className="h-11 w-11 shrink-0 rounded-xl object-cover ring-1 ring-zinc-300"
                                      />
                                    ) : null}
                                  </li>
                                );
                              })}
                            </ul>
                          </section>
                        ))
                      )}
                      </SkeletonReveal>
                    </div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )
        : null}
    </>
  );
}
