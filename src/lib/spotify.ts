import crypto from "crypto";

export const SPOTIFY_OAUTH_COOKIE = "haumeyt_spotify_oauth";
export const SPOTIFY_META_COOKIE = "haumeyt_spotify_meta";
export const SPOTIFY_SCOPES =
  "user-read-email user-read-private user-top-read user-read-recently-played";

export interface SpotifyOAuthStatePayload extends Record<string, unknown> {
  state: string;
  codeVerifier: string;
  email: string;
  exp: number;
}

export interface SpotifyMetaPayload extends Record<string, unknown> {
  email: string;
  displayName: string;
  topArtists: string[];
  listeningAura: string;
  syncedAt: string;
  exp: number;
}

export interface SpotifyConfig {
  clientId: string;
  clientSecret: string;
  configured: boolean;
  redirectUri: string;
  requestOrigin: string;
}

export function getSpotifyConfig(request: Request): SpotifyConfig {
  const clientId = process.env.SPOTIFY_CLIENT_ID?.trim() ?? "";
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET?.trim() ?? "";
  const requestOrigin = new URL(request.url).origin;
  const redirectUri =
    process.env.SPOTIFY_REDIRECT_URI?.trim() ||
    `${requestOrigin}/api/music/spotify/callback`;

  return {
    clientId,
    clientSecret,
    configured: Boolean(clientId && clientSecret),
    redirectUri,
    requestOrigin,
  };
}

export function createPkcePair(): {
  state: string;
  codeVerifier: string;
  codeChallenge: string;
} {
  const state = crypto.randomBytes(24).toString("hex");
  const codeVerifier = crypto.randomBytes(48).toString("base64url");
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  return { state, codeVerifier, codeChallenge };
}

function capitalizeGenre(genre: string): string {
  return genre
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => {
      const lower = word.toLowerCase();
      if (lower === "opm" || lower === "r&b" || lower === "edm") {
        return lower.toUpperCase();
      }
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    })
    .join(" ");
}

export function buildListeningAura(
  genres: string[],
  topArtists: string[]
): string {
  const uniqueGenres: string[] = [];
  const seen = new Set<string>();

  for (const genre of genres) {
    const cleaned = genre.trim();
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    uniqueGenres.push(capitalizeGenre(cleaned));
    if (uniqueGenres.length >= 3) break;
  }

  if (uniqueGenres.length >= 2) {
    const last = uniqueGenres[uniqueGenres.length - 1];
    return `${uniqueGenres.slice(0, -1).join(", ")} & ${last}`;
  }
  if (uniqueGenres.length === 1) {
    return `${uniqueGenres[0]} Rotation`;
  }
  if (topArtists.length >= 2) {
    return `On Repeat: ${topArtists.slice(0, 2).join(" & ")}`;
  }
  if (topArtists.length === 1) {
    return `On Repeat: ${topArtists[0]}`;
  }
  return "Live Spotify Rotation";
}
