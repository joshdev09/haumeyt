import { ALBUM_COLOR_PRESETS, sanitizeHttpsUrl } from "@/lib/musicCard";
import type { UserMusicCardTrack } from "@/types";

export interface MusicSearchResult extends UserMusicCardTrack {
  albumName?: string;
}

interface ItunesTrackItem {
  trackId?: number;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  artworkUrl100?: string;
  artworkUrl60?: string;
  previewUrl?: string;
  trackTimeMillis?: number;
  primaryGenreName?: string;
}

interface ItunesSearchResponse {
  results?: ItunesTrackItem[];
}

interface SpotifyOEmbedResponse {
  title?: string;
  thumbnail_url?: string;
  provider_name?: string;
}

const SPOTIFY_TRACK_URL_REGEX =
  /^https?:\/\/open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/([a-zA-Z0-9]+)/i;

export function isSpotifyTrackUrl(input: string): boolean {
  return SPOTIFY_TRACK_URL_REGEX.test(input.trim());
}

function formatDurationMs(ms?: number): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return "3:30";
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function pickGradientForString(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return ALBUM_COLOR_PRESETS[hash % ALBUM_COLOR_PRESETS.length].gradient;
}

function upgradeItunesArtwork(url?: string): string | undefined {
  const safe = sanitizeHttpsUrl(url);
  if (!safe) return undefined;
  return safe.replace(/\/\d+x\d+bb\./i, "/300x300bb.");
}

export async function searchItunesTracks(
  query: string,
  limit = 10
): Promise<MusicSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const clampedLimit = Math.min(20, Math.max(1, limit));
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(trimmed)}&media=music&entity=song&limit=${clampedLimit}&country=PH`;

  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: {
      Accept: "application/json",
    },
  });

  if (!res.ok) {
    return [];
  }

  const data = (await res.json()) as ItunesSearchResponse;
  const items = Array.isArray(data.results) ? data.results : [];
  const results: MusicSearchResult[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const title = item.trackName?.trim().slice(0, 80);
    const artist = item.artistName?.trim().slice(0, 80);
    if (!title || !artist) continue;

    const dedupeKey = `${title.toLowerCase()}::${artist.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const id = item.trackId
      ? `it-${item.trackId}`
      : `it-${results.length + 1}-${title.slice(0, 8).replace(/[^a-z0-9]/gi, "")}`;

    results.push({
      id,
      title,
      artist,
      duration: formatDurationMs(item.trackTimeMillis),
      albumColor: pickGradientForString(`${title}-${artist}`),
      artworkUrl: upgradeItunesArtwork(item.artworkUrl100 ?? item.artworkUrl60),
      previewUrl: sanitizeHttpsUrl(item.previewUrl),
      genre: item.primaryGenreName?.trim().slice(0, 40) || undefined,
      albumName: item.collectionName?.trim().slice(0, 80) || undefined,
    });
  }

  return results;
}

export async function resolveSpotifyTrackLink(
  rawUrl: string
): Promise<MusicSearchResult[]> {
  const match = rawUrl.trim().match(SPOTIFY_TRACK_URL_REGEX);
  if (!match) return [];

  const trackId = match[1];
  const cleanUrl = `https://open.spotify.com/track/${trackId}`;
  const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(cleanUrl)}`;

  const res = await fetch(oembedUrl, {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: { Accept: "application/json" },
  });

  if (!res.ok) {
    return [];
  }

  const data = (await res.json()) as SpotifyOEmbedResponse;
  const oembedTitle = data.title?.trim() ?? "";
  const thumbnailUrl = sanitizeHttpsUrl(data.thumbnail_url);

  if (!oembedTitle) {
    return [];
  }

  const normalizedQuery = oembedTitle.replace(/\s*[-–—·•]\s*/g, " ");
  const matches = await searchItunesTracks(normalizedQuery, 5);

  if (matches.length > 0) {
    return matches.map((item, idx) =>
      idx === 0
        ? {
            ...item,
            artworkUrl: item.artworkUrl ?? thumbnailUrl,
            spotifyUrl: cleanUrl,
          }
        : item
    );
  }

  const parts = oembedTitle.split(/\s+[-–—·•]\s+/);
  const title = (parts[0] ?? oembedTitle).trim().slice(0, 80);
  const artist =
    parts.slice(1).join(" - ").trim().slice(0, 80) || "Spotify Track";

  return [
    {
      id: `sp-${trackId}`,
      title,
      artist,
      duration: "3:30",
      albumColor: pickGradientForString(`${title}-${artist}`),
      artworkUrl: thumbnailUrl,
      spotifyUrl: cleanUrl,
    },
  ];
}
