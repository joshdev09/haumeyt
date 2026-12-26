import webpush from "web-push";

export interface WebPushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
  icon?: string;
  badge?: string;
}

export interface StoredPushSubscription {
  endpoint: string;
  p256dh: string;
  auth: string;
}

const DEFAULT_ICON_PATH = "/icons/icon-192.png";
let vapidConfigured = false;

export function isWebPushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() &&
      process.env.VAPID_PRIVATE_KEY?.trim()
  );
}

function ensureVapidConfigured(): boolean {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  if (!publicKey || !privateKey) return false;
  if (vapidConfigured) return true;

  const subject =
    process.env.VAPID_SUBJECT?.trim() || "mailto:haumeyt@hau.edu.ph";
  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export async function sendWebPushToSubscriptions(
  subscriptions: StoredPushSubscription[],
  payload: WebPushPayload,
  onExpiredEndpoint: (endpoint: string) => Promise<void>
): Promise<void> {
  if (!subscriptions.length || !ensureVapidConfigured()) return;

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: payload.url ?? "/",
    tag: payload.tag ?? "haumeyt-general",
    icon: payload.icon ?? DEFAULT_ICON_PATH,
    badge: payload.badge ?? DEFAULT_ICON_PATH,
  });

  await Promise.allSettled(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          body,
          { TTL: 60 * 60 * 24 }
        );
      } catch (err) {
        const statusCode =
          err && typeof err === "object" && "statusCode" in err
            ? Number((err as { statusCode?: unknown }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          await onExpiredEndpoint(sub.endpoint).catch(() => undefined);
        }
      }
    })
  );
}
