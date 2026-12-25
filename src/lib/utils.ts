import type {
  AuthSession,
  FeedPost,
  SessionDetailsCard,
  UserProfile,
} from "@/types";

const PROFILE_STORAGE_KEY = "haumeyt_user_profile_v1";
const SESSION_STORAGE_KEY = "haumeyt_auth_session_v1";
const PROFILE_EVENT = "haumeyt:profile-updated";
const SESSION_EVENT = "haumeyt:session-updated";

let cachedProfileRaw: string | null = null;
let cachedProfileParsed: UserProfile | null = null;
let cachedSessionRaw: string | null = null;
let cachedSessionParsed: AuthSession | null = null;

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function isValidHauEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  if (!normalized.endsWith("@student.hau.edu.ph")) return false;
  const localPart = normalized.slice(0, -"@student.hau.edu.ph".length);
  if (!localPart || localPart.includes("..")) return false;
  return /^[a-z0-9](?:[a-z0-9._-]*[a-z0-9])?$/.test(localPart);
}

export function formatEmailToHandle(email: string): string {
  const localPart = email.trim().toLowerCase().split("@")[0] ?? "angelite";
  return `@${localPart.replace(/[^a-z0-9._]/g, "")}`;
}

export function normalizeHashtag(raw: string): string | null {
  const stripped = raw.trim().replace(/^#+/, "");
  const cleaned = stripped.replace(/[^a-zA-Z0-9_]/g, "");
  if (cleaned.length < 2) return null;
  return cleaned.slice(0, 30);
}

export function extractPostHashtags(
  post: Pick<FeedPost, "content" | "hashtags" | "moodTag">
): string[] {
  const seen = new Map<string, string>();

  const pushTag = (raw: string | undefined | null) => {
    if (!raw) return;
    const normalized = normalizeHashtag(raw);
    if (!normalized) return;
    const key = normalized.toLowerCase();
    if (!seen.has(key)) {
      seen.set(key, normalized);
    }
  };

  if (Array.isArray(post.hashtags)) {
    post.hashtags.forEach((tag) => pushTag(tag));
  }

  const inlineRegex = /(?:^|[\s(])#([a-zA-Z0-9_]{2,30})/g;
  let match: RegExpExecArray | null = inlineRegex.exec(post.content);
  while (match !== null) {
    pushTag(match[1]);
    match = inlineRegex.exec(post.content);
  }

  return Array.from(seen.values()).slice(0, 8);
}

export type HashtagTextSegment =
  | { type: "text"; value: string }
  | { type: "hashtag"; value: string; tag: string; isTrendingValid: boolean };

export function tokenizeHashtagText(
  text: string,
  includePartial: boolean
): HashtagTextSegment[] {
  const regex = includePartial
    ? /(^|[\s(])(#[a-zA-Z0-9_]{0,30})(?=$|[^#a-zA-Z0-9_])/g
    : /(^|[\s(])(#[a-zA-Z0-9_]{2,30})(?=$|[^#a-zA-Z0-9_])/g;
  const segments: HashtagTextSegment[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null = regex.exec(text);

  while (match !== null) {
    const prefix = match[1];
    const token = match[2];
    const tokenStart = match.index + prefix.length;

    if (tokenStart > lastIndex) {
      segments.push({
        type: "text",
        value: text.slice(lastIndex, tokenStart),
      });
    }

    segments.push({
      type: "hashtag",
      value: token,
      tag: token.slice(1),
      isTrendingValid: token.length >= 3,
    });

    lastIndex = tokenStart + token.length;
    match = regex.exec(text);
  }

  if (lastIndex < text.length) {
    segments.push({
      type: "text",
      value: text.slice(lastIndex),
    });
  }

  return segments;
}

let sharedAudioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioContext) {
      sharedAudioContext = new AudioCtx();
    }
    if (sharedAudioContext.state === "suspended") {
      void sharedAudioContext.resume();
    }
    return sharedAudioContext;
  } catch {
    return null;
  }
}

export type AsmrSfxType =
  | "click"
  | "tap"
  | "type"
  | "select"
  | "swipe"
  | "congrats";

export function playAsmrSfx(type: AsmrSfxType, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;

    if (type === "click" || type === "tap") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      osc.type = type === "tap" ? "sine" : "triangle";
      osc.frequency.setValueAtTime(type === "tap" ? 680 : 520, now);
      osc.frequency.exponentialRampToValueAtTime(type === "tap" ? 260 : 190, now + 0.045);

      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1800, now);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.06, now + 0.005);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.055);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.06);
      return;
    }

    if (type === "type") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(840, now);
      osc.frequency.exponentialRampToValueAtTime(340, now + 0.025);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.028, now + 0.003);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.03);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.035);
      return;
    }

    if (type === "select") {
      const freqs = [523.25, 659.25];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + idx * 0.04;
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.045, start + 0.01);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.14);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.15);
      });
      return;
    }

    if (type === "swipe") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(280, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.09);

      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.035, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.1);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.11);
      return;
    }

    if (type === "congrats") {
      // 1. Confetti popper thump
      const popOsc = ctx.createOscillator();
      const popGain = ctx.createGain();
      popOsc.type = "triangle";
      popOsc.frequency.setValueAtTime(230, now);
      popOsc.frequency.exponentialRampToValueAtTime(62, now + 0.09);
      popGain.gain.setValueAtTime(0.001, now);
      popGain.gain.linearRampToValueAtTime(0.14, now + 0.008);
      popGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
      popOsc.connect(popGain);
      popGain.connect(ctx.destination);
      popOsc.start(now);
      popOsc.stop(now + 0.12);

      // 2. Crisp paper-burst noise
      const noiseLength = Math.floor(ctx.sampleRate * 0.16);
      const noiseBuffer = ctx.createBuffer(1, noiseLength, ctx.sampleRate);
      const channelData = noiseBuffer.getChannelData(0);
      for (let i = 0; i < noiseLength; i++) {
        channelData[i] = Math.random() * 2 - 1;
      }

      const noiseSource = ctx.createBufferSource();
      noiseSource.buffer = noiseBuffer;

      const noiseFilter = ctx.createBiquadFilter();
      noiseFilter.type = "bandpass";
      noiseFilter.frequency.setValueAtTime(1900, now);
      noiseFilter.Q.setValueAtTime(1.1, now);

      const noiseGain = ctx.createGain();
      noiseGain.gain.setValueAtTime(0.001, now);
      noiseGain.gain.linearRampToValueAtTime(0.11, now + 0.006);
      noiseGain.gain.exponentialRampToValueAtTime(0.0008, now + 0.15);

      noiseSource.connect(noiseFilter);
      noiseFilter.connect(noiseGain);
      noiseGain.connect(ctx.destination);
      noiseSource.start(now);
      noiseSource.stop(now + 0.16);

      // 3. Rising celebration fanfare chime
      const chord = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.51];
      chord.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const start = now + 0.055 + idx * 0.06;
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, start);
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.linearRampToValueAtTime(0.085, start + 0.015);
        gain.gain.exponentialRampToValueAtTime(0.0008, start + 0.65);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.68);

        if (idx >= 3) {
          const shimmerOsc = ctx.createOscillator();
          const shimmerGain = ctx.createGain();
          shimmerOsc.type = "sine";
          shimmerOsc.frequency.setValueAtTime(freq * 2, start);
          shimmerGain.gain.setValueAtTime(0.001, start);
          shimmerGain.gain.linearRampToValueAtTime(0.024, start + 0.015);
          shimmerGain.gain.exponentialRampToValueAtTime(0.0006, start + 0.38);
          shimmerOsc.connect(shimmerGain);
          shimmerGain.connect(ctx.destination);
          shimmerOsc.start(start);
          shimmerOsc.stop(start + 0.4);
        }
      });
    }
  } catch {
    // Audio playback is optional and fails safely in restricted environments.
  }
}

const LEGACY_AVATAR_MAP: Record<string, string> = {
  "/images/avatar-1.svg": "/images/accountant.svg",
  "/images/avatar-2.svg": "/images/chinita_naka_glasses.svg",
  "/images/avatar-3.svg": "/images/mabait.svg",
  "/images/avatar-4.svg": "/images/sabog.svg",
  "/images/avatar-5.svg": "/images/stanna.svg",
  "/images/avatar-6.svg": "/images/Stranner.svg",
};

export function getStoredProfile(): UserProfile | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(PROFILE_STORAGE_KEY);
    if (raw === cachedProfileRaw) return cachedProfileParsed;
    cachedProfileRaw = raw;
    if (!raw) {
      cachedProfileParsed = null;
      return null;
    }
    const parsed = JSON.parse(raw) as UserProfile;
    if (parsed.avatarUrl && LEGACY_AVATAR_MAP[parsed.avatarUrl]) {
      parsed.avatarUrl = LEGACY_AVATAR_MAP[parsed.avatarUrl];
    }
    cachedProfileParsed = parsed;
    return cachedProfileParsed;
  } catch {
    return null;
  }
}

export function subscribeStoredProfile(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(PROFILE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(PROFILE_EVENT, handler);
  };
}

export function saveStoredProfile(profile: UserProfile): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(profile);
    cachedProfileRaw = serialized;
    cachedProfileParsed = profile;
    window.localStorage.setItem(PROFILE_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(PROFILE_EVENT));
  } catch {
    // Ignore storage quota errors safely.
  }
}

export function getStoredSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    if (raw === cachedSessionRaw) return cachedSessionParsed;
    cachedSessionRaw = raw;
    cachedSessionParsed = raw ? (JSON.parse(raw) as AuthSession) : null;
    return cachedSessionParsed;
  } catch {
    return null;
  }
}

export function subscribeStoredSession(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(SESSION_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(SESSION_EVENT, handler);
  };
}

export function saveStoredSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    const serialized = JSON.stringify(session);
    cachedSessionRaw = serialized;
    cachedSessionParsed = session;
    window.localStorage.setItem(SESSION_STORAGE_KEY, serialized);
    window.dispatchEvent(new Event(SESSION_EVENT));
  } catch {
    // Ignore storage quota errors safely.
  }
}

export function clearStoredSession(): void {
  if (typeof window === "undefined") return;
  try {
    cachedSessionRaw = null;
    cachedSessionParsed = null;
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
    window.dispatchEvent(new Event(SESSION_EVENT));
  } catch {
    // Ignore storage errors safely.
  }
}

export function buildSessionShareText(card: SessionDetailsCard): string {
  return [
    "HAUmeyt Verified Session Check-In",
    `Time: ${card.time}`,
    `Campus Spot: ${card.campusSpot}`,
    `Verified Partner: ${card.partnerName} (${card.partnerVerified ? "HAU ID Verified" : "Pending"})`,
    `Shared by: ${card.createdBy}`,
  ].join("\n");
}

export function buildEmailShareHref(card: SessionDetailsCard): string {
  const subject = encodeURIComponent(
    `HAUmeyt Session Details: ${card.campusSpot} (${card.time})`
  );
  const body = encodeURIComponent(buildSessionShareText(card));
  return `mailto:?subject=${subject}&body=${body}`;
}

export function buildMessengerShareHref(card: SessionDetailsCard): string {
  const text = encodeURIComponent(buildSessionShareText(card));
  return `https://www.messenger.com/?text=${text}`;
}

// ============================================================================
// Pure Web Crypto Helpers (Safe in Server Route Handlers & Client Bundles)
// ============================================================================

export const SESSION_COOKIE_NAME = "haumeyt_session";

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(base64Url: string): Uint8Array<ArrayBuffer> | null {
  try {
    const padded =
      base64Url.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (base64Url.length % 4)) % 4);
    const binary = atob(padded);
    const buffer = new ArrayBuffer(binary.length);
    const view = new Uint8Array(buffer);
    for (let i = 0; i < binary.length; i++) {
      view[i] = binary.charCodeAt(i);
    }
    return view;
  } catch {
    return null;
  }
}

function utf8ToBytes(input: string): Uint8Array<ArrayBuffer> {
  const encoded = new TextEncoder().encode(input);
  const buffer = new ArrayBuffer(encoded.byteLength);
  const view = new Uint8Array(buffer);
  view.set(encoded);
  return view;
}

export function generateSixDigitOtp(): string {
  const cryptoObj = globalThis.crypto;
  const maxValid = Math.floor(0xffffffff / 1_000_000) * 1_000_000;
  const arr = new Uint32Array(1);
  while (true) {
    cryptoObj.getRandomValues(arr);
    if (arr[0] < maxValid) {
      return String(arr[0] % 1_000_000).padStart(6, "0");
    }
  }
}

export async function sha256Base64Url(input: string): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    utf8ToBytes(input)
  );
  return toBase64Url(new Uint8Array(digest));
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    "raw",
    utf8ToBytes(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export function getAuthSessionSecret(): string {
  const envSecret = process.env.AUTH_SESSION_SECRET?.trim();
  if (envSecret) return envSecret;
  return "haumeyt_local_dev_fallback_secret_7b1113";
}

export async function signSessionToken(
  payload: Record<string, unknown>,
  secret: string
): Promise<string> {
  const payloadBytes = utf8ToBytes(JSON.stringify(payload));
  const payloadB64 = toBase64Url(payloadBytes);
  const key = await importHmacKey(secret);
  const sig = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    utf8ToBytes(payloadB64)
  );
  return `${payloadB64}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifySessionToken<T extends Record<string, unknown>>(
  token: string,
  secret: string
): Promise<T | null> {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sigB64] = parts;
  if (!payloadB64 || !sigB64) return null;

  const sigBytes = fromBase64Url(sigB64);
  if (!sigBytes) return null;

  try {
    const key = await importHmacKey(secret);
    const valid = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes,
      utf8ToBytes(payloadB64)
    );
    if (!valid) return null;

    const payloadBytes = fromBase64Url(payloadB64);
    if (!payloadBytes) return null;
    const parsed = JSON.parse(new TextDecoder().decode(payloadBytes)) as T & {
      exp?: number;
    };

    if (typeof parsed.exp === "number" && Date.now() > parsed.exp) {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

export function formatRelativeTime(isoString: string): string {
  const date = new Date(isoString);
  const ts = date.getTime();
  if (Number.isNaN(ts)) return "Just now";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSeconds < 45) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

function extractCookieValue(
  cookieHeader: string | null,
  cookieName: string
): string | null {
  if (!cookieHeader) return null;
  const segments = cookieHeader.split(";");
  for (const segment of segments) {
    const idx = segment.indexOf("=");
    if (idx === -1) continue;
    const key = segment.slice(0, idx).trim();
    if (key === cookieName) {
      return decodeURIComponent(segment.slice(idx + 1).trim());
    }
  }
  return null;
}

export async function getAuthenticatedEmailFromCookieHeader(
  cookieHeader: string | null
): Promise<string | null> {
  const token = extractCookieValue(cookieHeader, SESSION_COOKIE_NAME);
  if (!token) return null;
  const payload = await verifySessionToken<{ email?: unknown }>(
    token,
    getAuthSessionSecret()
  );
  if (!payload || typeof payload.email !== "string") return null;
  const normalized = payload.email.trim().toLowerCase();
  return isValidHauEmail(normalized) ? normalized : null;
}

export async function getAuthenticatedEmailFromRequest(
  request: Request
): Promise<string | null> {
  return getAuthenticatedEmailFromCookieHeader(request.headers.get("cookie"));
}

export function profileHrefFromHandle(handle?: string | null): string {
  const slug = (handle ?? "").replace(/^@+/, "").trim().toLowerCase();
  return slug ? `/profile/${encodeURIComponent(slug)}` : "/profile";
}
