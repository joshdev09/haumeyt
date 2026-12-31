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

interface DeezerTrackItem {
  id?: number;
  title?: string;
  duration?: number;
  preview?: string;
  artist?: {
    name?: string;
  };
  album?: {
    title?: string;
    cover_medium?: string;
    cover_big?: string;
  };
}

interface DeezerSearchResponse {
  data?: DeezerTrackItem[];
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

function decodeHtmlEntities(raw: string): string {
  return raw
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      const code = Number.parseInt(hex, 16);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      const code = Number.parseInt(dec, 10);
      return Number.isFinite(code) ? String.fromCharCode(code) : "";
    })
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&");
}

function formatDurationMs(ms?: number): string {
  if (!ms || !Number.isFinite(ms) || ms <= 0) return "3:30";
  const totalSeconds = Math.round(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatDurationSec(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "3:30";
  const totalSeconds = Math.round(sec);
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

function normalizeMatchText(value: string): string {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function extractMetaContent(
  html: string,
  attrName: "property" | "name",
  attrValue: string
): string | undefined {
  const escaped = attrValue.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const patterns = [
    new RegExp(
      `<meta[^>]+${attrName}=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${escaped}["']`,
      "i"
    ),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) {
      return decodeHtmlEntities(match[1].trim());
    }
  }
  return undefined;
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
    headers: { Accept: "application/json" },
  });

  if (!res.ok) return [];

  const data = (await res.json()) as ItunesSearchResponse;
  const items = Array.isArray(data.results) ? data.results : [];
  const results: MusicSearchResult[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const title = item.trackName?.trim().slice(0, 80);
    const artist = item.artistName?.trim().slice(0, 80);
    if (!title || !artist) continue;

    const dedupeKey = `${normalizeMatchText(title)}::${normalizeMatchText(artist)}`;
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

export async function searchDeezerTracks(
  query: string,
  limit = 10
): Promise<MusicSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const clampedLimit = Math.min(20, Math.max(1, limit));
  const url = `https://api.deezer.com/search?q=${encodeURIComponent(trimmed)}&limit=${clampedLimit}`;

  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(6000),
    headers: { Accept: "application/json" },
  });

  if (!res.ok) return [];

  const data = (await res.json()) as DeezerSearchResponse;
  const items = Array.isArray(data.data) ? data.data : [];
  const results: MusicSearchResult[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const title = item.title?.trim().slice(0, 80);
    const artist = item.artist?.name?.trim().slice(0, 80);
    if (!title || !artist) continue;

    const dedupeKey = `${normalizeMatchText(title)}::${normalizeMatchText(artist)}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    const id = item.id
      ? `dz-${item.id}`
      : `dz-${results.length + 1}-${title.slice(0, 8).replace(/[^a-z0-9]/gi, "")}`;

    results.push({
      id,
      title,
      artist,
      duration: formatDurationSec(item.duration),
      albumColor: pickGradientForString(`${title}-${artist}`),
      artworkUrl: sanitizeHttpsUrl(
        item.album?.cover_medium ?? item.album?.cover_big
      ),
      previewUrl: sanitizeHttpsUrl(item.preview),
      albumName: item.album?.title?.trim().slice(0, 80) || undefined,
    });
  }

  return results;
}

function isExpiringPreviewUrl(url?: string): boolean {
  if (!url) return false;
  return /dzcdn\.net|[?&]hdnea=exp=|([?&])exp=\d+/i.test(url);
}

export async function searchTracksCatalog(
  query: string,
  limit = 12
): Promise<MusicSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const [itunesRes, deezerRes] = await Promise.allSettled([
    searchItunesTracks(trimmed, 10),
    searchDeezerTracks(trimmed, 10),
  ]);

  const itunesList = itunesRes.status === "fulfilled" ? itunesRes.value : [];
  const deezerList = deezerRes.status === "fulfilled" ? deezerRes.value : [];

  const merged: MusicSearchResult[] = [];
  const indexByKey = new Map<string, number>();

  const pushOrUpgrade = (item: MusicSearchResult) => {
    const key = `${normalizeMatchText(item.title)}::${normalizeMatchText(item.artist)}`;
    const existingIdx = indexByKey.get(key);
    if (existingIdx !== undefined) {
      const existing = merged[existingIdx];
      const preferItemPreview =
        Boolean(item.previewUrl) &&
        (!existing.previewUrl ||
          (isExpiringPreviewUrl(existing.previewUrl) &&
            !isExpiringPreviewUrl(item.previewUrl)));
      merged[existingIdx] = {
        ...existing,
        artworkUrl: existing.artworkUrl ?? item.artworkUrl,
        previewUrl: preferItemPreview ? item.previewUrl : existing.previewUrl,
        genre: existing.genre ?? item.genre,
      };
      return;
    }
    indexByKey.set(key, merged.length);
    merged.push(item);
  };

  // Interleave iTunes (great OPM) and Deezer (huge indie/underground/global catalog).
  const maxLen = Math.max(itunesList.length, deezerList.length);
  for (let i = 0; i < maxLen; i += 1) {
    if (itunesList[i]) pushOrUpgrade(itunesList[i]);
    if (deezerList[i]) pushOrUpgrade(deezerList[i]);
  }

  return merged.slice(0, limit);
}

export async function resolveSpotifyTrackLink(
  rawUrl: string
): Promise<MusicSearchResult[]> {
  const match = rawUrl.trim().match(SPOTIFY_TRACK_URL_REGEX);
  if (!match) return [];

  const trackId = match[1];
  const cleanUrl = `https://open.spotify.com/track/${trackId}`;
  const oembedUrl = `https://open.spotify.com/oembed?url=${encodeURIComponent(cleanUrl)}`;

  const [pageRes, oembedRes] = await Promise.allSettled([
    fetch(cleanUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "Accept-Language": "en-US,en;q=0.9",
      },
    }),
    fetch(oembedUrl, {
      cache: "no-store",
      signal: AbortSignal.timeout(6000),
      headers: { Accept: "application/json" },
    }),
  ]);

  let oembedTitle = "";
  let oembedThumb: string | undefined;
  if (oembedRes.status === "fulfilled" && oembedRes.value.ok) {
    const data = (await oembedRes.value.json()) as SpotifyOEmbedResponse;
    oembedTitle = data.title?.trim() ?? "";
    oembedThumb = sanitizeHttpsUrl(data.thumbnail_url);
  }

  let title = oembedTitle;
  let artist = "";
  let artworkUrl = oembedThumb;
  let previewUrl: string | undefined;
  let duration = "3:30";

  if (pageRes.status === "fulfilled" && pageRes.value.ok) {
    const html = await pageRes.value.text();
    const ogTitle = extractMetaContent(html, "property", "og:title");
    const ogDesc = extractMetaContent(html, "property", "og:description");
    const ogImage = extractMetaContent(html, "property", "og:image");
    const ogAudio = extractMetaContent(html, "property", "og:audio");
    const musicianDesc = extractMetaContent(
      html,
      "name",
      "music:musician_description"
    );
    const musicDuration = extractMetaContent(html, "name", "music:duration");

    if (ogTitle) title = ogTitle;
    if (musicianDesc) {
      artist = musicianDesc;
    } else if (ogDesc) {
      artist = ogDesc.split(/\s+·\s+/)[0]?.trim() ?? "";
    } else {
      const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
      const parsedTitle = titleMatch?.[1]
        ? decodeHtmlEntities(titleMatch[1]).match(/by\s+(.+?)\s*\|\s*Spotify/i)
        : null;
      if (parsedTitle?.[1]) {
        artist = parsedTitle[1].trim();
      }
    }

    if (ogImage) {
      artworkUrl = sanitizeHttpsUrl(ogImage) ?? artworkUrl;
    }
    if (ogAudio) {
      previewUrl = sanitizeHttpsUrl(ogAudio);
    }
    if (musicDuration) {
      const sec = Number.parseInt(musicDuration, 10);
      if (Number.isFinite(sec) && sec > 0) {
        duration = formatDurationSec(sec);
      }
    }
  }

  if (!title) return [];

  const cleanTitle = title.slice(0, 80);
  const cleanArtist = (artist || "Spotify Track").slice(0, 80);

  // Only look up fallback preview/genre when Spotify didn't provide og:audio,
  // and ONLY accept a strict title + artist match so unrelated tracks never leak in.
  let genre: string | undefined;
  if (!previewUrl && artist) {
    const candidates = await searchTracksCatalog(`${cleanTitle} ${cleanArtist}`, 6);
    const targetTitleNorm = normalizeMatchText(cleanTitle);
    const artistTokens = cleanArtist
      .split(/[,&]|(?:\band\b)|(?:\bfeat\.?\b)|(?:\bft\.?\b)/i)
      .map((part) => normalizeMatchText(part))
      .filter((part) => part.length >= 2);

    const exact = candidates.find((cand) => {
      const candTitle = normalizeMatchText(cand.title);
      const candArtist = normalizeMatchText(cand.artist);
      const titleOk =
        candTitle === targetTitleNorm ||
        candTitle.includes(targetTitleNorm) ||
        targetTitleNorm.includes(candTitle);
      const artistOk = artistTokens.some(
        (tok) => candArtist.includes(tok) || tok.includes(candArtist)
      );
      return titleOk && artistOk;
    });

    if (exact) {
      previewUrl = exact.previewUrl;
      genre = exact.genre;
      if (duration === "3:30" && exact.duration) {
        duration = exact.duration;
      }
      if (!artworkUrl && exact.artworkUrl) {
        artworkUrl = exact.artworkUrl;
      }
    }
  }

  return [
    {
      id: `sp-${trackId}`,
      title: cleanTitle,
      artist: cleanArtist,
      duration,
      albumColor: pickGradientForString(`${cleanTitle}-${cleanArtist}`),
      artworkUrl,
      previewUrl,
      genre,
      spotifyUrl: cleanUrl,
    },
  ];
}
