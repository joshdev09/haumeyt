import {
  formatEmailToHandle,
  formatRelativeTime,
  profileHrefFromHandle,
} from "@/lib/utils";
import type {
  GroupedNotificationItem,
  NotificationActor,
  NotificationFilter,
  NotificationTimeBucket,
  NotificationType,
  RawNotificationRecord,
} from "@/types";

export const NOTIFICATION_TYPE_WEIGHTS: Record<NotificationType, number> = {
  post_reply: 100,
  tap_id: 95,
  follow: 85,
  story_react: 72,
  post_repost: 68,
  reply_like: 60,
  post_like: 55,
};

const GROUPABLE_TYPES = new Set<NotificationType>([
  "post_like",
  "post_repost",
  "story_react",
  "reply_like",
]);

const BUCKET_PRIORITY: Record<NotificationTimeBucket, number> = {
  New: 0,
  Today: 1,
  "This Week": 2,
  Earlier: 3,
};

export const NOTIFICATION_BUCKET_ORDER: NotificationTimeBucket[] = [
  "New",
  "Today",
  "This Week",
  "Earlier",
];

const GROUP_WINDOW_MS = 24 * 60 * 60 * 1000;

export function computeNotificationScore(input: {
  type: NotificationType;
  actorCount: number;
  isRead: boolean;
  ageHours: number;
}): number {
  const baseWeight = NOTIFICATION_TYPE_WEIGHTS[input.type] ?? 50;
  const momentumBoost = Math.min(25, Math.max(0, input.actorCount - 1) * 7);
  const unreadBoost = input.isRead ? 0 : 30;
  const decay = 0.35 + 0.65 * Math.exp(-Math.max(0, input.ageHours) / 36);
  return Number(((baseWeight + momentumBoost + unreadBoost) * decay).toFixed(2));
}

export function resolveTimeBucket(
  isRead: boolean,
  ageHours: number
): NotificationTimeBucket {
  if (!isRead) return "New";
  if (ageHours <= 24) return "Today";
  if (ageHours <= 168) return "This Week";
  return "Earlier";
}

export function formatGroupedActorsLabel(
  actors: NotificationActor[],
  actorCount: number
): string {
  const first = actors[0]?.name || "Someone";
  if (actorCount <= 1 || actors.length <= 1) {
    return first;
  }
  const second = actors[1]?.name || "another Angelite";
  if (actorCount === 2) {
    return `${first} and ${second}`;
  }
  const others = actorCount - 2;
  return `${first}, ${second}, and ${others} ${others === 1 ? "other" : "others"}`;
}

export function formatNotificationVerb(
  type: NotificationType,
  snippet?: string
): string {
  switch (type) {
    case "post_like":
      return "liked your post";
    case "post_reply":
      return snippet ? `replied: "${snippet}"` : "replied to your post";
    case "reply_like":
      return "liked your reply";
    case "post_repost":
      return "reposted your post";
    case "story_react":
      return "reacted to your campus story";
    case "follow":
      return "started following you";
    case "tap_id":
      return "tapped your HAU Student ID";
    default:
      return "interacted with you";
  }
}

function resolveNotificationHref(
  type: NotificationType,
  entityId?: string | null,
  primaryActorHandle?: string | null,
  replyId?: string | null
): string {
  if (
    (type === "post_like" ||
      type === "post_reply" ||
      type === "reply_like" ||
      type === "post_repost") &&
    entityId
  ) {
    const base = `/post/${encodeURIComponent(entityId)}`;
    if ((type === "post_reply" || type === "reply_like") && replyId) {
      return `${base}?reply=${encodeURIComponent(replyId)}`;
    }
    return base;
  }
  if (type === "story_react") {
    return "/";
  }
  if (type === "follow") {
    return primaryActorHandle
      ? profileHrefFromHandle(primaryActorHandle)
      : "/profile";
  }
  if (type === "tap_id") {
    return primaryActorHandle
      ? profileHrefFromHandle(primaryActorHandle)
      : "/tap-id";
  }
  return "/";
}

function fallbackActorForEmail(email: string): NotificationActor {
  const normalized = email.trim().toLowerCase();
  const local = normalized.split("@")[0] ?? "angelite";
  const name = local.charAt(0).toUpperCase() + local.slice(1, 20);
  return {
    email: normalized,
    name,
    handle: formatEmailToHandle(normalized),
    avatarUrl: "/images/accountant.svg",
  };
}

function getDayKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getUTCFullYear()}-${d.getUTCMonth() + 1}-${d.getUTCDate()}`;
}

export function groupAndRankNotifications(
  rows: RawNotificationRecord[],
  profilesByEmail: Map<string, NotificationActor>,
  followingSet: Set<string>,
  nowMs: number = Date.now()
): GroupedNotificationItem[] {
  const filtered = rows
    .filter(
      (row) =>
        row.actorEmail.trim().toLowerCase() !==
        row.recipientEmail.trim().toLowerCase()
    )
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

  interface BucketAccumulator {
    key: string;
    type: NotificationType;
    entityId?: string;
    replyId?: string;
    snippet?: string;
    mediaThumbUrl?: string;
    isRead: boolean;
    newestMs: number;
    newestIso: string;
    notificationIds: string[];
    actorEmailSet: Set<string>;
    actors: NotificationActor[];
  }

  const buckets: BucketAccumulator[] = [];
  const activeGroupMap = new Map<string, BucketAccumulator>();

  for (const row of filtered) {
    const actorEmail = row.actorEmail.trim().toLowerCase();
    const rowMs = new Date(row.createdAt).getTime() || nowMs;
    const actor =
      profilesByEmail.get(actorEmail) ?? fallbackActorForEmail(actorEmail);

    if (row.type === "follow") {
      const mapKey = `follow::${actorEmail}`;
      const existing = activeGroupMap.get(mapKey);
      if (existing) {
        existing.notificationIds.push(row.id);
        if (!row.isRead) {
          existing.isRead = false;
        }
        continue;
      }

      const acc: BucketAccumulator = {
        key: `${mapKey}::${row.id}`,
        type: row.type,
        entityId: row.entityId ?? undefined,
        replyId: row.replyId ?? undefined,
        snippet: row.snippet ?? undefined,
        mediaThumbUrl: row.mediaThumbUrl ?? undefined,
        isRead: row.isRead,
        newestMs: rowMs,
        newestIso: row.createdAt,
        notificationIds: [row.id],
        actorEmailSet: new Set([actorEmail]),
        actors: [actor],
      };
      activeGroupMap.set(mapKey, acc);
      buckets.push(acc);
    } else if (GROUPABLE_TYPES.has(row.type)) {
      const entityKey = row.entityId ?? "";
      const stateKey = row.isRead ? getDayKey(rowMs) : "unread";
      const mapKey = `${row.type}::${entityKey}::${stateKey}`;
      const existing = activeGroupMap.get(mapKey);

      if (existing && Math.abs(existing.newestMs - rowMs) <= GROUP_WINDOW_MS) {
        existing.notificationIds.push(row.id);
        if (!existing.actorEmailSet.has(actorEmail)) {
          existing.actorEmailSet.add(actorEmail);
          existing.actors.push(actor);
        }
        if (!existing.mediaThumbUrl && row.mediaThumbUrl) {
          existing.mediaThumbUrl = row.mediaThumbUrl;
        }
        if (!existing.snippet && row.snippet) {
          existing.snippet = row.snippet;
        }
        continue;
      }

      const acc: BucketAccumulator = {
        key: `${mapKey}::${row.id}`,
        type: row.type,
        entityId: row.entityId ?? undefined,
        replyId: row.replyId ?? undefined,
        snippet: row.snippet ?? undefined,
        mediaThumbUrl: row.mediaThumbUrl ?? undefined,
        isRead: row.isRead,
        newestMs: rowMs,
        newestIso: row.createdAt,
        notificationIds: [row.id],
        actorEmailSet: new Set([actorEmail]),
        actors: [actor],
      };
      activeGroupMap.set(mapKey, acc);
      buckets.push(acc);
    } else {
      buckets.push({
        key: `single::${row.id}`,
        type: row.type,
        entityId: row.entityId ?? undefined,
        replyId: row.replyId ?? undefined,
        snippet: row.snippet ?? undefined,
        mediaThumbUrl: row.mediaThumbUrl ?? undefined,
        isRead: row.isRead,
        newestMs: rowMs,
        newestIso: row.createdAt,
        notificationIds: [row.id],
        actorEmailSet: new Set([actorEmail]),
        actors: [actor],
      });
    }
  }

  const items: GroupedNotificationItem[] = buckets.map((acc) => {
    const ageHours = Math.max(0, (nowMs - acc.newestMs) / (1000 * 60 * 60));
    const actorCount = acc.actorEmailSet.size;
    const score = computeNotificationScore({
      type: acc.type,
      actorCount,
      isRead: acc.isRead,
      ageHours,
    });
    const bucket = resolveTimeBucket(acc.isRead, ageHours);
    const primaryActorEmail = acc.actors[0]?.email?.toLowerCase();

    return {
      id: acc.key,
      notificationIds: acc.notificationIds,
      type: acc.type,
      actors: acc.actors.slice(0, 3),
      actorCount,
      entityId: acc.entityId,
      replyId: acc.replyId,
      snippet: acc.snippet,
      mediaThumbUrl: acc.mediaThumbUrl,
      isRead: acc.isRead,
      createdAt: acc.newestIso,
      relativeTime: formatRelativeTime(acc.newestIso),
      bucket,
      score,
      href: resolveNotificationHref(
        acc.type,
        acc.entityId,
        acc.actors[0]?.handle,
        acc.replyId
      ),
      isFollowingActor:
        primaryActorEmail && acc.type === "follow"
          ? followingSet.has(primaryActorEmail)
          : undefined,
    };
  });

  items.sort((a, b) => {
    const bucketDiff = BUCKET_PRIORITY[a.bucket] - BUCKET_PRIORITY[b.bucket];
    if (bucketDiff !== 0) return bucketDiff;
    if (b.score !== a.score) return b.score - a.score;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return items;
}

export function matchesNotificationFilter(
  item: GroupedNotificationItem,
  filter: NotificationFilter
): boolean {
  if (filter === "all") return true;
  if (filter === "likes") {
    return (
      item.type === "post_like" ||
      item.type === "reply_like" ||
      item.type === "story_react"
    );
  }
  if (filter === "replies") {
    return item.type === "post_reply" || item.type === "post_repost";
  }
  if (filter === "follows") {
    return item.type === "follow" || item.type === "tap_id";
  }
  return true;
}
