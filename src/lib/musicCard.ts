import type {
  MusicCardAccentTheme,
  UserMusicCard,
  UserMusicCardTrack,
  UserProfile,
} from "@/types";

export interface AlbumColorPreset {
  id: string;
  label: string;
  gradient: string;
}

export interface AccentThemePreset {
  id: MusicCardAccentTheme;
  label: string;
  swatchHex: string;
  rgb: { r: number; g: number; b: number } | null;
}

export const ALBUM_COLOR_PRESETS: AlbumColorPreset[] = [
  { id: "maroon", label: "HAU Maroon", gradient: "from-rose-700 to-red-900" },
  {
    id: "emerald",
    label: "Matcha Emerald",
    gradient: "from-emerald-600 to-teal-700",
  },
  {
    id: "violet",
    label: "Midnight Violet",
    gradient: "from-indigo-600 to-violet-600",
  },
  {
    id: "amber",
    label: "Sunset Amber",
    gradient: "from-amber-500 to-orange-600",
  },
  { id: "sky", label: "Sky Pulse", gradient: "from-sky-500 to-blue-700" },
  { id: "obsidian", label: "Obsidian", gradient: "from-zinc-700 to-zinc-900" },
];

export const ACCENT_THEME_PRESETS: AccentThemePreset[] = [
  { id: "auto", label: "Auto (Photo)", swatchHex: "#7B1113", rgb: null },
  {
    id: "crimson",
    label: "Crimson",
    swatchHex: "#9B1C24",
    rgb: { r: 155, g: 28, b: 36 },
  },
  {
    id: "emerald",
    label: "Emerald",
    swatchHex: "#168A54",
    rgb: { r: 22, g: 138, b: 84 },
  },
  {
    id: "violet",
    label: "Violet",
    swatchHex: "#6D44C4",
    rgb: { r: 109, g: 68, b: 196 },
  },
  {
    id: "amber",
    label: "Amber",
    swatchHex: "#C26C22",
    rgb: { r: 194, g: 108, b: 34 },
  },
  {
    id: "sky",
    label: "Sky",
    swatchHex: "#227ABA",
    rgb: { r: 34, g: 122, b: 186 },
  },
];

export const SUGGESTED_VIBE_TAGS: string[] = [
  "OPM Indie",
  "Late Night Study",
  "Dream Pop",
  "R&B",
  "Lo-Fi",
  "Acoustic",
  "K-Indie",
  "Workout",
  "Hip-Hop",
  "Coffee Shop",
  "Coding Beats",
  "Acoustic OPM",
];

const VALID_GRADIENTS = new Set(ALBUM_COLOR_PRESETS.map((p) => p.gradient));
const VALID_THEMES = new Set<MusicCardAccentTheme>(
  ACCENT_THEME_PRESETS.map((p) => p.id)
);
const LASTFM_USERNAME_REGEX = /^[a-zA-Z0-9_-]{2,40}$/;

export function sanitizeHttpsUrl(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return undefined;
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export function sanitizeLastfmUsername(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return LASTFM_USERNAME_REGEX.test(trimmed) ? trimmed : undefined;
}

function sanitizeGenre(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim().slice(0, 40);
  return trimmed || undefined;
}

function sanitizeTopArtists(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const result: string[] = [];
  const seen = new Set<string>();
  for (const item of value) {
    if (typeof item !== "string") continue;
    const cleaned = item.trim().slice(0, 60);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
    if (result.length >= 6) break;
  }
  return result.length > 0 ? result : undefined;
}

function normalizeGradient(value: unknown, fallbackIndex = 0): string {
  if (typeof value === "string" && VALID_GRADIENTS.has(value.trim())) {
    return value.trim();
  }
  return ALBUM_COLOR_PRESETS[fallbackIndex % ALBUM_COLOR_PRESETS.length].gradient;
}

function normalizeTheme(value: unknown): MusicCardAccentTheme {
  if (
    typeof value === "string" &&
    VALID_THEMES.has(value.trim() as MusicCardAccentTheme)
  ) {
    return value.trim() as MusicCardAccentTheme;
  }
  return "auto";
}

function normalizeDuration(value: unknown): string {
  if (typeof value !== "string") return "3:30";
  const trimmed = value.trim().slice(0, 12);
  return trimmed || "3:30";
}

function sanitizeClipStartSec(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const clamped = Math.min(25, Math.max(0, value));
  return Math.round(clamped * 10) / 10;
}

function sanitizeClipDurationSec(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  if (rounded < 5 || rounded > 30) return undefined;
  return rounded;
}

function normalizeClipWindow(
  rawStart: unknown,
  rawDuration: unknown
): { clipStartSec?: number; clipDurationSec?: number } {
  const clipDurationSec = sanitizeClipDurationSec(rawDuration);
  const parsedStart = sanitizeClipStartSec(rawStart);
  if (clipDurationSec === undefined && parsedStart === undefined) {
    return {};
  }
  const effectiveDuration = clipDurationSec ?? 15;
  const maxStart = Math.max(0, 30 - effectiveDuration);
  const clipStartSec = Math.min(maxStart, parsedStart ?? 0);
  return {
    clipStartSec: Math.round(clipStartSec * 10) / 10,
    ...(clipDurationSec !== undefined ? { clipDurationSec } : {}),
  };
}

function normalizeTrackFields(
  track: Partial<UserMusicCardTrack>,
  fallbackId: string,
  fallbackIndex: number
): UserMusicCardTrack {
  const clip = normalizeClipWindow(track.clipStartSec, track.clipDurationSec);
  return {
    id: track.id?.trim() || fallbackId,
    title: track.title?.trim() || "Untitled Track",
    artist: track.artist?.trim() || "Various Artists",
    duration: normalizeDuration(track.duration),
    albumColor: normalizeGradient(track.albumColor, fallbackIndex),
    artworkUrl: sanitizeHttpsUrl(track.artworkUrl),
    previewUrl: sanitizeHttpsUrl(track.previewUrl),
    genre: sanitizeGenre(track.genre),
    spotifyUrl: sanitizeHttpsUrl(track.spotifyUrl),
    ...(clip.clipStartSec !== undefined
      ? { clipStartSec: clip.clipStartSec }
      : {}),
    ...(clip.clipDurationSec !== undefined
      ? { clipDurationSec: clip.clipDurationSec }
      : {}),
  };
}

export function isMusicCardSetupComplete(profile: UserProfile | null): boolean {
  if (!profile?.musicCard) return false;
  const hasTopTrack = Boolean(profile.musicCard.topTrack?.title?.trim());
  const favoriteCount = Array.isArray(profile.musicCard.favoriteTracks)
    ? profile.musicCard.favoriteTracks.filter((t) => t?.title?.trim()).length
    : 0;
  return hasTopTrack && favoriteCount >= 2;
}

export function parseTrackString(
  raw: string,
  index: number
): UserMusicCardTrack {
  const cleaned = raw.trim();
  const separatorMatch = cleaned.split(/\s+[-–—·•]\s+/);
  const title = (separatorMatch[0] ?? "").trim().slice(0, 80) || "Untitled Track";
  const artist =
    (separatorMatch.slice(1).join(" - ") ?? "").trim().slice(0, 80) ||
    "Various Artists";
  return {
    id: `track-${index + 1}`,
    title,
    artist,
    duration: "3:30",
    albumColor:
      ALBUM_COLOR_PRESETS[index % ALBUM_COLOR_PRESETS.length].gradient,
  };
}

export function buildDefaultMusicCard(
  profile: UserProfile,
  extraAura?: string | null,
  extraTracks?: string[]
): UserMusicCard {
  const existing = profile.musicCard;
  if (existing && typeof existing === "object" && existing.topTrack?.title) {
    return {
      listeningAura: existing.listeningAura?.trim() || "Campus Rotation",
      topTrack: normalizeTrackFields(existing.topTrack, "top-track", 0),
      favoriteTracks: Array.isArray(existing.favoriteTracks)
        ? existing.favoriteTracks
            .filter((t) => t && typeof t.title === "string" && t.title.trim())
            .slice(0, 4)
            .map((t, idx) => normalizeTrackFields(t, `track-${idx + 1}`, idx + 1))
        : [],
      vibeTags: Array.isArray(existing.vibeTags)
        ? existing.vibeTags
            .map((tag) => String(tag).replace(/^#+/, "").trim())
            .filter(Boolean)
            .slice(0, 6)
        : [],
      accentTheme: normalizeTheme(existing.accentTheme),
      lastfmUsername: sanitizeLastfmUsername(existing.lastfmUsername),
      topArtists: sanitizeTopArtists(existing.topArtists),
      updatedAt: existing.updatedAt,
    };
  }

  const sourceTracks =
    extraTracks && extraTracks.length > 0
      ? extraTracks
      : Array.isArray(profile.topTracks) && profile.topTracks.length > 0
        ? profile.topTracks
        : [
            "Palagi - TJ Monterde",
            "Uhaw - Dilaw",
            "Seasons - wave to earth",
          ];

  const parsed = sourceTracks
    .map((entry) => entry.trim())
    .filter(Boolean)
    .slice(0, 5)
    .map((entry, idx) => parseTrackString(entry, idx));

  const topTrack = parsed[0] ?? parseTrackString("Palagi - TJ Monterde", 0);
  const favoriteTracks = parsed.slice(1, 5);

  const vibeTags =
    Array.isArray(profile.interests) && profile.interests.length > 0
      ? profile.interests
          .map((tag) => tag.replace(/^#+/, "").trim())
          .filter(Boolean)
          .slice(0, 4)
      : ["OPM Indie", "Campus Life"];

  return {
    listeningAura: extraAura?.trim() || "Campus Rotation",
    topTrack,
    favoriteTracks,
    vibeTags,
    accentTheme: "auto",
  };
}

export function formatMusicCardTrackStrings(card: UserMusicCard): string[] {
  const all = [card.topTrack, ...card.favoriteTracks];
  return all
    .map((track) => `${track.title.trim()} - ${track.artist.trim()}`)
    .filter(Boolean)
    .slice(0, 8);
}

export function sanitizeMusicCardInput(
  input: unknown
): { ok: true; card: UserMusicCard } | { ok: false; error: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Invalid Music Card payload." };
  }

  const raw = input as Record<string, unknown>;
  const listeningAura =
    typeof raw.listeningAura === "string" ? raw.listeningAura.trim() : "";

  if (!listeningAura) {
    return { ok: false, error: "Listening aura is required." };
  }
  if (listeningAura.length > 60) {
    return {
      ok: false,
      error: "Listening aura must be 60 characters or fewer.",
    };
  }

  const rawTop = raw.topTrack;
  if (!rawTop || typeof rawTop !== "object") {
    return { ok: false, error: "Top track is required." };
  }
  const topObj = rawTop as Record<string, unknown>;
  const topTitle = typeof topObj.title === "string" ? topObj.title.trim() : "";
  const topArtist =
    typeof topObj.artist === "string" ? topObj.artist.trim() : "";

  if (!topTitle || topTitle.length > 80) {
    return {
      ok: false,
      error: "Top track title is required (1–80 characters).",
    };
  }
  if (!topArtist || topArtist.length > 80) {
    return {
      ok: false,
      error: "Top track artist is required (1–80 characters).",
    };
  }

  const topClip = normalizeClipWindow(
    topObj.clipStartSec,
    topObj.clipDurationSec
  );
  const topTrack: UserMusicCardTrack = {
    id: "top-track",
    title: topTitle,
    artist: topArtist,
    duration: normalizeDuration(topObj.duration),
    albumColor: normalizeGradient(topObj.albumColor, 0),
    artworkUrl: sanitizeHttpsUrl(topObj.artworkUrl),
    previewUrl: sanitizeHttpsUrl(topObj.previewUrl),
    genre: sanitizeGenre(topObj.genre),
    spotifyUrl: sanitizeHttpsUrl(topObj.spotifyUrl),
    ...(topClip.clipStartSec !== undefined
      ? { clipStartSec: topClip.clipStartSec }
      : {}),
    ...(topClip.clipDurationSec !== undefined
      ? { clipDurationSec: topClip.clipDurationSec }
      : {}),
  };

  const favoriteTracks: UserMusicCardTrack[] = [];
  if (raw.favoriteTracks !== undefined) {
    if (!Array.isArray(raw.favoriteTracks)) {
      return { ok: false, error: "Favorite tracks must be a list." };
    }
    if (raw.favoriteTracks.length > 4) {
      return {
        ok: false,
        error: "You can add up to 4 tracks in On Repeat.",
      };
    }

    for (let i = 0; i < raw.favoriteTracks.length; i += 1) {
      const item = raw.favoriteTracks[i];
      if (!item || typeof item !== "object") {
        return { ok: false, error: "Each track must be a valid entry." };
      }
      const row = item as Record<string, unknown>;
      const title = typeof row.title === "string" ? row.title.trim() : "";
      const artist = typeof row.artist === "string" ? row.artist.trim() : "";

      if (!title && !artist) {
        continue;
      }
      if (!title || title.length > 80 || !artist || artist.length > 80) {
        return {
          ok: false,
          error: `Track ${i + 1} needs both a title and artist (up to 80 characters each).`,
        };
      }

      const rawId = typeof row.id === "string" ? row.id.trim() : "";
      const rowClip = normalizeClipWindow(
        row.clipStartSec,
        row.clipDurationSec
      );
      favoriteTracks.push({
        id: rawId && rawId.length <= 40 ? rawId : `track-${i + 1}`,
        title,
        artist,
        duration: normalizeDuration(row.duration),
        albumColor: normalizeGradient(row.albumColor, i + 1),
        artworkUrl: sanitizeHttpsUrl(row.artworkUrl),
        previewUrl: sanitizeHttpsUrl(row.previewUrl),
        genre: sanitizeGenre(row.genre),
        spotifyUrl: sanitizeHttpsUrl(row.spotifyUrl),
        ...(rowClip.clipStartSec !== undefined
          ? { clipStartSec: rowClip.clipStartSec }
          : {}),
        ...(rowClip.clipDurationSec !== undefined
          ? { clipDurationSec: rowClip.clipDurationSec }
          : {}),
      });
    }
  }

  const vibeTags: string[] = [];
  const seenTags = new Set<string>();
  if (Array.isArray(raw.vibeTags)) {
    for (const entry of raw.vibeTags) {
      if (typeof entry !== "string") continue;
      const cleaned = entry.replace(/^#+/, "").trim().slice(0, 28);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seenTags.has(key)) continue;
      seenTags.add(key);
      vibeTags.push(cleaned);
      if (vibeTags.length >= 6) break;
    }
  }

  const accentTheme = normalizeTheme(raw.accentTheme);
  const lastfmUsername = sanitizeLastfmUsername(raw.lastfmUsername);
  const topArtists = sanitizeTopArtists(raw.topArtists);

  return {
    ok: true,
    card: {
      listeningAura,
      topTrack,
      favoriteTracks,
      vibeTags,
      accentTheme,
      ...(lastfmUsername ? { lastfmUsername } : {}),
      ...(topArtists ? { topArtists } : {}),
    },
  };
}

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function splitArtistNames(raw: string): string[] {
  return raw
    .split(/\s*(?:,|&|\band\b|\bfeat\.?\b|\bft\.?\b|x)\s*/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 2);
}

export function computeMusicTwinCompatibility(
  viewer: UserProfile,
  viewerCard: UserMusicCard,
  candidate: UserProfile,
  candidateCard: UserMusicCard
): {
  matchPercent: number;
  sharedArtists: string[];
  sharedVibes: string[];
  sharedTrackTitles: string[];
} {
  const viewerTrackMap = new Map<string, string>();
  for (const track of [viewerCard.topTrack, ...viewerCard.favoriteTracks]) {
    const key = normalizeToken(track.title);
    if (key.length >= 2) {
      viewerTrackMap.set(key, track.title);
    }
  }

  const sharedTrackTitles: string[] = [];
  const seenSharedTracks = new Set<string>();
  for (const track of [candidateCard.topTrack, ...candidateCard.favoriteTracks]) {
    const key = normalizeToken(track.title);
    if (key.length >= 2 && viewerTrackMap.has(key) && !seenSharedTracks.has(key)) {
      seenSharedTracks.add(key);
      sharedTrackTitles.push(track.title);
    }
  }

  const viewerArtistMap = new Map<string, string>();
  const viewerArtistSources = [
    viewerCard.topTrack.artist,
    ...viewerCard.favoriteTracks.map((t) => t.artist),
    ...(viewerCard.topArtists ?? []),
  ];
  for (const raw of viewerArtistSources) {
    for (const artist of splitArtistNames(raw)) {
      const key = normalizeToken(artist);
      if (key.length >= 2 && !viewerArtistMap.has(key)) {
        viewerArtistMap.set(key, artist);
      }
    }
  }

  const sharedArtists: string[] = [];
  const seenSharedArtists = new Set<string>();
  const candidateArtistSources = [
    candidateCard.topTrack.artist,
    ...candidateCard.favoriteTracks.map((t) => t.artist),
    ...(candidateCard.topArtists ?? []),
  ];
  for (const raw of candidateArtistSources) {
    for (const artist of splitArtistNames(raw)) {
      const key = normalizeToken(artist);
      if (
        key.length >= 2 &&
        viewerArtistMap.has(key) &&
        !seenSharedArtists.has(key)
      ) {
        seenSharedArtists.add(key);
        sharedArtists.push(artist);
      }
    }
  }

  const viewerVibeMap = new Map<string, string>();
  const viewerVibeSources = [
    ...viewerCard.vibeTags,
    ...(viewer.interests ?? []),
    viewerCard.topTrack.genre ?? "",
    ...viewerCard.favoriteTracks.map((t) => t.genre ?? ""),
  ];
  for (const raw of viewerVibeSources) {
    const cleaned = raw.replace(/^#+/, "").trim();
    const key = normalizeToken(cleaned);
    if (key.length >= 2 && !viewerVibeMap.has(key)) {
      viewerVibeMap.set(key, cleaned);
    }
  }

  const sharedVibes: string[] = [];
  const seenSharedVibes = new Set<string>();
  const candidateVibeSources = [
    ...candidateCard.vibeTags,
    ...(candidate.interests ?? []),
    candidateCard.topTrack.genre ?? "",
    ...candidateCard.favoriteTracks.map((t) => t.genre ?? ""),
  ];
  for (const raw of candidateVibeSources) {
    const cleaned = raw.replace(/^#+/, "").trim();
    const key = normalizeToken(cleaned);
    if (
      key.length >= 2 &&
      viewerVibeMap.has(key) &&
      !seenSharedVibes.has(key)
    ) {
      seenSharedVibes.add(key);
      sharedVibes.push(cleaned);
    }
  }

  const trackPoints = Math.min(35, sharedTrackTitles.length * 14);
  const artistPoints = Math.min(28, sharedArtists.length * 9);
  const vibePoints = Math.min(22, sharedVibes.length * 6);
  const collegePoints = viewer.college === candidate.college ? 5 : 0;

  const rawScore = 48 + trackPoints + artistPoints + vibePoints + collegePoints;
  const matchPercent = Math.min(99, Math.max(52, Math.round(rawScore)));

  return {
    matchPercent,
    sharedArtists: sharedArtists.slice(0, 5),
    sharedVibes: sharedVibes.slice(0, 5),
    sharedTrackTitles: sharedTrackTitles.slice(0, 5),
  };
}
