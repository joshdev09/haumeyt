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
  spotifyAura?: string | null,
  syncedTracks?: string[]
): UserMusicCard {
  const existing = profile.musicCard;
  if (existing && typeof existing === "object" && existing.topTrack?.title) {
    return {
      listeningAura: existing.listeningAura?.trim() || "Campus Rotation",
      topTrack: {
        id: existing.topTrack.id?.trim() || "top-track",
        title: existing.topTrack.title.trim(),
        artist: existing.topTrack.artist?.trim() || "Various Artists",
        duration: normalizeDuration(existing.topTrack.duration),
        albumColor: normalizeGradient(existing.topTrack.albumColor, 0),
      },
      favoriteTracks: Array.isArray(existing.favoriteTracks)
        ? existing.favoriteTracks
            .filter((t) => t && typeof t.title === "string" && t.title.trim())
            .slice(0, 4)
            .map((t, idx) => ({
              id: t.id?.trim() || `track-${idx + 1}`,
              title: t.title.trim(),
              artist: t.artist?.trim() || "Various Artists",
              duration: normalizeDuration(t.duration),
              albumColor: normalizeGradient(t.albumColor, idx + 1),
            }))
        : [],
      vibeTags: Array.isArray(existing.vibeTags)
        ? existing.vibeTags
            .map((tag) => String(tag).replace(/^#+/, "").trim())
            .filter(Boolean)
            .slice(0, 6)
        : [],
      accentTheme: normalizeTheme(existing.accentTheme),
      updatedAt: existing.updatedAt,
    };
  }

  const sourceTracks =
    syncedTracks && syncedTracks.length > 0
      ? syncedTracks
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
    listeningAura: spotifyAura?.trim() || "Campus Rotation",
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

  const topTrack: UserMusicCardTrack = {
    id: "top-track",
    title: topTitle,
    artist: topArtist,
    duration: normalizeDuration(topObj.duration),
    albumColor: normalizeGradient(topObj.albumColor, 0),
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
      favoriteTracks.push({
        id: rawId && rawId.length <= 40 ? rawId : `track-${i + 1}`,
        title,
        artist,
        duration: normalizeDuration(row.duration),
        albumColor: normalizeGradient(row.albumColor, i + 1),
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

  return {
    ok: true,
    card: {
      listeningAura,
      topTrack,
      favoriteTracks,
      vibeTags,
      accentTheme,
    },
  };
}
