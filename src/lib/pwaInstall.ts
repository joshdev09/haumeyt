const INSTALLED_STORAGE_KEY = "haumeyt_pwa_installed_v1";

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
const listeners = new Set<() => void>();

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
    void window.navigator.serviceWorker.register("/sw.js").catch(() => {
      // Service worker registration is best-effort for installability.
    });
  }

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
