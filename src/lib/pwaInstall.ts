const INSTALLED_STORAGE_KEY = "haumeyt_pwa_installed_v1";
const CLIENT_APP_VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "";
const RELOADED_VERSION_KEY = "haumeyt_pwa_reloaded_version_v1";
const UPDATE_CHECK_COOLDOWN_MS = 15_000;

export interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

export interface PwaInstallSnapshot {
  installed: boolean;
  canNativeInstall: boolean;
  isIos: boolean;
}

const SERVER_SNAPSHOT: PwaInstallSnapshot = {
  installed: false,
  canNativeInstall: false,
  isIos: false,
};

let initialized = false;
let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedViaRelatedApps = false;
let cachedSnapshot: PwaInstallSnapshot = SERVER_SNAPSHOT;
let swRegistration: ServiceWorkerRegistration | null = null;
let lastUpdateCheckAt = 0;
let inFlightUpdateCheck: Promise<void> | null = null;
let pendingUpdateVersion: string | null = null;
let reloadScheduled = false;
const listeners = new Set<() => void>();

function isUserActivelyEditing(): boolean {
  if (typeof document === "undefined") return false;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return false;
  if (active.isContentEditable) return true;
  const tag = active.tagName;
  return tag === "INPUT" || tag === "TEXTAREA";
}

function triggerSafeReload(targetVersion: string): void {
  if (typeof window === "undefined" || reloadScheduled) return;
  try {
    if (window.sessionStorage.getItem(RELOADED_VERSION_KEY) === targetVersion) {
      return;
    }
  } catch {
    // Ignore storage access errors safely.
  }

  if (isUserActivelyEditing()) {
    pendingUpdateVersion = targetVersion;
    return;
  }

  reloadScheduled = true;
  try {
    window.sessionStorage.setItem(RELOADED_VERSION_KEY, targetVersion);
  } catch {
    // Ignore storage access errors safely.
  }
  window.location.reload();
}

function checkForAppUpdate(force = false): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (inFlightUpdateCheck) return inFlightUpdateCheck;

  const now = Date.now();
  if (!force && now - lastUpdateCheckAt < UPDATE_CHECK_COOLDOWN_MS) {
    return Promise.resolve();
  }
  lastUpdateCheckAt = now;

  inFlightUpdateCheck = (async () => {
    try {
      if (swRegistration) {
        void swRegistration.update().catch(() => {
          // Best-effort service worker update check.
        });
      }

      if (!CLIENT_APP_VERSION) return;

      const response = await window.fetch("/api/version", {
        cache: "no-store",
        headers: {
          "Cache-Control": "no-cache",
        },
      });
      if (!response.ok) return;

      const data = (await response.json()) as {
        ok?: boolean;
        version?: string;
      };
      if (
        data.ok &&
        typeof data.version === "string" &&
        data.version.length > 0 &&
        data.version !== CLIENT_APP_VERSION
      ) {
        triggerSafeReload(data.version);
      }
    } catch {
      // Ignore transient network or offline errors during update checks.
    } finally {
      inFlightUpdateCheck = null;
    }
  })();

  return inFlightUpdateCheck;
}

function readIsStandalone(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (window.matchMedia("(display-mode: standalone)").matches) {
      return true;
    }
    if (window.matchMedia("(display-mode: window-controls-overlay)").matches) {
      return true;
    }
    const nav = window.navigator as Navigator & { standalone?: boolean };
    if (nav.standalone === true) {
      return true;
    }
  } catch {
    return false;
  }
  return false;
}

function readIsIos(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent || "";
  return /iphone|ipad|ipod/i.test(ua);
}

function readInstalledFlag(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(INSTALLED_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeInstalledFlag(installed: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (installed) {
      window.localStorage.setItem(INSTALLED_STORAGE_KEY, "1");
    } else {
      window.localStorage.removeItem(INSTALLED_STORAGE_KEY);
    }
  } catch {
    // Ignore storage access errors safely.
  }
}

function computeSnapshot(): PwaInstallSnapshot {
  if (typeof window === "undefined") return SERVER_SNAPSHOT;
  const standalone = readIsStandalone();
  const canNativeInstall = deferredPrompt !== null;
  const installed =
    standalone ||
    installedViaRelatedApps ||
    (!canNativeInstall && readInstalledFlag());
  const isIos = readIsIos();

  if (
    cachedSnapshot.installed === installed &&
    cachedSnapshot.canNativeInstall === canNativeInstall &&
    cachedSnapshot.isIos === isIos
  ) {
    return cachedSnapshot;
  }

  cachedSnapshot = { installed, canNativeInstall, isIos };
  return cachedSnapshot;
}

function emitChange(): void {
  computeSnapshot();
  listeners.forEach((listener) => listener());
}

export function initPwaInstallCapture(): void {
  if (typeof window === "undefined" || initialized) return;
  initialized = true;

  if ("serviceWorker" in window.navigator) {
    const hadInitialController = Boolean(
      window.navigator.serviceWorker.controller
    );

    window.navigator.serviceWorker.addEventListener("controllerchange", () => {
      if (!hadInitialController) return;
      triggerSafeReload(`sw-${Date.now()}`);
    });

    void window.navigator.serviceWorker
      .register("/sw.js", { updateViaCache: "none" })
      .then((registration) => {
        swRegistration = registration;
      })
      .catch(() => {
        // Service worker registration is best-effort for installability.
      });
  }

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") {
      void checkForAppUpdate();
    }
  });

  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      void checkForAppUpdate(true);
    }
  });

  window.addEventListener("focus", () => {
    void checkForAppUpdate();
  });

  window.addEventListener("focusout", () => {
    if (!pendingUpdateVersion) return;
    window.setTimeout(() => {
      if (pendingUpdateVersion && !isUserActivelyEditing()) {
        const versionToApply = pendingUpdateVersion;
        pendingUpdateVersion = null;
        triggerSafeReload(versionToApply);
      }
    }, 150);
  });

  void checkForAppUpdate();

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    // If the browser fires beforeinstallprompt, the app is not currently installed.
    writeInstalledFlag(false);
    installedViaRelatedApps = false;
    emitChange();
  });

  window.addEventListener("appinstalled", () => {
    deferredPrompt = null;
    installedViaRelatedApps = true;
    writeInstalledFlag(true);
    emitChange();
  });

  try {
    const standaloneQuery = window.matchMedia("(display-mode: standalone)");
    standaloneQuery.addEventListener("change", () => {
      emitChange();
    });
  } catch {
    // Ignore older matchMedia implementations cleanly.
  }

  const navWithRelatedApps = window.navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<Array<unknown>>;
  };
  if (typeof navWithRelatedApps.getInstalledRelatedApps === "function") {
    void navWithRelatedApps
      .getInstalledRelatedApps()
      .then((apps) => {
        if (Array.isArray(apps) && apps.length > 0) {
          installedViaRelatedApps = true;
          writeInstalledFlag(true);
          emitChange();
        }
      })
      .catch(() => {
        // Ignore browsers blocking or failing getInstalledRelatedApps.
      });
  }

  emitChange();
}

export function subscribePwaInstall(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getPwaInstallSnapshot(): PwaInstallSnapshot {
  return computeSnapshot();
}

export function getServerPwaInstallSnapshot(): PwaInstallSnapshot {
  return SERVER_SNAPSHOT;
}

export async function promptNativePwaInstall(): Promise<
  "accepted" | "dismissed" | "unavailable"
> {
  if (!deferredPrompt) {
    return "unavailable";
  }

  const promptEvent = deferredPrompt;
  deferredPrompt = null;
  emitChange();

  try {
    await promptEvent.prompt();
    const choice = await promptEvent.userChoice;
    if (choice.outcome === "accepted") {
      installedViaRelatedApps = true;
      writeInstalledFlag(true);
      emitChange();
      return "accepted";
    }
    return "dismissed";
  } catch {
    return "unavailable";
  }
}
