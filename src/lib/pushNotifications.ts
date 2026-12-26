"use client";

export interface PushEnvironment {
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  isIos: boolean;
  isStandalone: boolean;
  needsIosInstall: boolean;
}

const DEFAULT_ICON_PATH = "/icons/icon-192.png";

export function getPushEnvironment(): PushEnvironment {
  if (typeof window === "undefined") {
    return {
      supported: false,
      permission: "unsupported",
      isIos: false,
      isStandalone: false,
      needsIosInstall: false,
    };
  }

  const ua = window.navigator.userAgent || "";
  const isIos =
    /iphone|ipad|ipod/i.test(ua) ||
    (window.navigator.platform === "MacIntel" &&
      window.navigator.maxTouchPoints > 1);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
      true;

  const hasNotificationApi = "Notification" in window;
  const hasServiceWorker = "serviceWorker" in window.navigator;
  const hasPushManager = "PushManager" in window;
  const supported = hasNotificationApi && hasServiceWorker && hasPushManager;
  const needsIosInstall = isIos && !isStandalone;

  return {
    supported,
    permission: hasNotificationApi ? window.Notification.permission : "unsupported",
    isIos,
    isStandalone,
    needsIosInstall,
  };
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function getActivePushSubscription(): Promise<PushSubscription | null> {
  if (typeof window === "undefined") return null;
  const env = getPushEnvironment();
  if (!env.supported) return null;
  try {
    const existingReg = await window.navigator.serviceWorker.getRegistration("/sw.js");
    const reg = existingReg ?? (await window.navigator.serviceWorker.ready);
    return await reg.pushManager.getSubscription();
  } catch {
    return null;
  }
}

export async function enableDevicePushNotifications(): Promise<{
  ok: boolean;
  error?: string;
  permission?: NotificationPermission;
}> {
  const env = getPushEnvironment();
  if (env.needsIosInstall) {
    return {
      ok: false,
      error: "Install HAUmeyt to your Home Screen to enable iPhone notifications.",
    };
  }
  if (!env.supported) {
    return {
      ok: false,
      error: "Device notifications are not supported in this browser.",
    };
  }

  let publicKey = "";
  try {
    const cfgRes = await fetch("/api/push/subscribe", { cache: "no-store" });
    const cfgData = (await cfgRes.json()) as {
      ok?: boolean;
      configured?: boolean;
      publicKey?: string | null;
    };
    if (!cfgRes.ok || !cfgData.configured || !cfgData.publicKey) {
      return {
        ok: false,
        error: "Push notifications are not configured on the server yet.",
      };
    }
    publicKey = cfgData.publicKey;
  } catch {
    return {
      ok: false,
      error: "Could not reach server to enable notifications.",
    };
  }

  const permission = await window.Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      permission,
      error:
        permission === "denied"
          ? "Notifications are blocked. Allow them in your browser or phone settings."
          : "Notification permission was dismissed.",
    };
  }

  try {
    await window.navigator.serviceWorker.register("/sw.js");
    const registration = await window.navigator.serviceWorker.ready;
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
    }

    const subJson = subscription.toJSON();
    const saveRes = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        endpoint: subJson.endpoint,
        keys: subJson.keys,
      }),
    });
    const saveData = (await saveRes.json()) as { ok?: boolean; error?: string };
    if (!saveRes.ok || !saveData.ok) {
      return {
        ok: false,
        permission,
        error: saveData.error ?? "Failed to save device subscription.",
      };
    }

    await registration
      .showNotification("HAUmeyt", {
        body: "Device notifications are now enabled.",
        icon: DEFAULT_ICON_PATH,
        badge: DEFAULT_ICON_PATH,
        tag: "haumeyt-enabled",
      })
      .catch(() => undefined);

    return { ok: true, permission };
  } catch {
    return {
      ok: false,
      permission,
      error: "Unable to subscribe this device for notifications.",
    };
  }
}

export async function disableDevicePushNotifications(): Promise<{
  ok: boolean;
  error?: string;
}> {
  try {
    const subscription = await getActivePushSubscription();
    const endpoint = subscription?.endpoint ?? null;
    if (subscription) {
      await subscription.unsubscribe().catch(() => false);
    }
    await fetch("/api/push/subscribe", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(endpoint ? { endpoint } : {}),
    });
    return { ok: true };
  } catch {
    return {
      ok: false,
      error: "Could not turn off device notifications.",
    };
  }
}
