import { connection, NextRequest, NextResponse } from "next/server";
import { getProfileByEmail, upsertProfile } from "@/lib/db";
import {
  buildListeningAura,
  getSpotifyConfig,
  SPOTIFY_META_COOKIE,
  SPOTIFY_OAUTH_COOKIE,
  type SpotifyOAuthStatePayload,
} from "@/lib/spotify";
import {
  formatEmailToHandle,
  getAuthenticatedEmailFromRequest,
  getAuthSessionSecret,
  signSessionToken,
  verifySessionToken,
} from "@/lib/utils";
import type { UserProfile } from "@/types";

interface SpotifyTokenResponse {
  access_token?: string;
}

interface SpotifyMeResponse {
  display_name?: string | null;
  id?: string;
}

interface SpotifyArtistItem {
  name?: string;
  genres?: string[];
}

interface SpotifyTrackItem {
  name?: string;
  artists?: Array<{ name?: string }>;
}

interface SpotifyTopTracksResponse {
  items?: SpotifyTrackItem[];
}

interface SpotifyTopArtistsResponse {
  items?: SpotifyArtistItem[];
}

interface SpotifyRecentlyPlayedResponse {
  items?: Array<{ track?: SpotifyTrackItem }>;
}

function clearOAuthCookie(res: NextResponse) {
  res.cookies.set(SPOTIFY_OAUTH_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

function formatUniqueTracks(items: SpotifyTrackItem[]): string[] {
  const unique: string[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    const title = item.name?.trim();
    if (!title) continue;
    const artists = (item.artists ?? [])
      .map((a) => a.name?.trim())
      .filter((name): name is string => Boolean(name))
      .slice(0, 2)
      .join(", ");
    const formatted = artists ? `${title} - ${artists}` : title;
    const key = formatted.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(formatted);
    if (unique.length >= 8) break;
  }

  return unique;
}

export async function GET(request: NextRequest) {
  await connection();
  const config = getSpotifyConfig(request);

  const redirectToMusic = (status: string) => {
    const res = NextResponse.redirect(
      new URL(`/music?spotify=${encodeURIComponent(status)}`, config.requestOrigin)
    );
    clearOAuthCookie(res);
    return res;
  };

  const url = new URL(request.url);
  const errorParam = url.searchParams.get("error");
  if (errorParam) {
    return redirectToMusic(
      errorParam === "access_denied" ? "cancelled" : "error"
    );
  }

  if (!config.configured) {
    return redirectToMusic("not_configured");
  }

  const code = url.searchParams.get("code")?.trim();
  const state = url.searchParams.get("state")?.trim();
  const oauthCookie = request.cookies.get(SPOTIFY_OAUTH_COOKIE)?.value;

  if (!code || !state || !oauthCookie) {
    return redirectToMusic("error");
  }

  const payload = await verifySessionToken<SpotifyOAuthStatePayload>(
    oauthCookie,
    getAuthSessionSecret()
  );

  if (
    !payload ||
    typeof payload.state !== "string" ||
    payload.state !== state ||
    typeof payload.codeVerifier !== "string" ||
    typeof payload.email !== "string" ||
    typeof payload.exp !== "number" ||
    payload.exp < Math.floor(Date.now() / 1000)
  ) {
    return redirectToMusic("error");
  }

  const sessionEmail = await getAuthenticatedEmailFromRequest(request);
  if (!sessionEmail || sessionEmail.toLowerCase() !== payload.email.toLowerCase()) {
    return redirectToMusic("error");
  }

  try {
    const basicAuth = Buffer.from(
      `${config.clientId}:${config.clientSecret}`
    ).toString("base64");

    const tokenRes = await fetch("https://accounts.spotify.com/api/token", {
      method: "POST",
      headers: {
        Authorization: `Basic ${basicAuth}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: config.redirectUri,
        code_verifier: payload.codeVerifier,
      }).toString(),
      cache: "no-store",
    });

    if (!tokenRes.ok) {
      return redirectToMusic("error");
    }

    const tokenData = (await tokenRes.json()) as SpotifyTokenResponse;
    const accessToken = tokenData.access_token;
    if (!accessToken) {
      return redirectToMusic("error");
    }

    const authHeaders = {
      Authorization: `Bearer ${accessToken}`,
    };

    const [meRes, topTracksShortRes, topArtistsRes] = await Promise.all([
      fetch("https://api.spotify.com/v1/me", {
        headers: authHeaders,
        cache: "no-store",
      }),
      fetch(
        "https://api.spotify.com/v1/me/top/tracks?limit=10&time_range=short_term",
        {
          headers: authHeaders,
          cache: "no-store",
        }
      ),
      fetch(
        "https://api.spotify.com/v1/me/top/artists?limit=6&time_range=medium_term",
        {
          headers: authHeaders,
          cache: "no-store",
        }
      ),
    ]);

    const meData = meRes.ok ? ((await meRes.json()) as SpotifyMeResponse) : {};
    const topArtistsData = topArtistsRes.ok
      ? ((await topArtistsRes.json()) as SpotifyTopArtistsResponse)
      : {};
    let trackItems: SpotifyTrackItem[] = topTracksShortRes.ok
      ? ((await topTracksShortRes.json()) as SpotifyTopTracksResponse).items ??
        []
      : [];

    if (trackItems.length === 0) {
      const mediumRes = await fetch(
        "https://api.spotify.com/v1/me/top/tracks?limit=10&time_range=medium_term",
        {
          headers: authHeaders,
          cache: "no-store",
        }
      );
      if (mediumRes.ok) {
        const mediumData = (await mediumRes.json()) as SpotifyTopTracksResponse;
        trackItems = mediumData.items ?? [];
      }
    }

    if (trackItems.length === 0) {
      const recentRes = await fetch(
        "https://api.spotify.com/v1/me/player/recently-played?limit=10",
        {
          headers: authHeaders,
          cache: "no-store",
        }
      );
      if (recentRes.ok) {
        const recentData =
          (await recentRes.json()) as SpotifyRecentlyPlayedResponse;
        trackItems = (recentData.items ?? [])
          .map((entry) => entry.track)
          .filter((track): track is SpotifyTrackItem => Boolean(track));
      }
    }

    const topTracks = formatUniqueTracks(trackItems);
    const artistItems = topArtistsData.items ?? [];
    const topArtists = artistItems
      .map((artist) => artist.name?.trim())
      .filter((name): name is string => Boolean(name))
      .slice(0, 5);
    const genres = artistItems.flatMap((artist) => artist.genres ?? []);
    const listeningAura = buildListeningAura(genres, topArtists);
    const displayName =
      meData.display_name?.trim() || meData.id?.trim() || "Spotify Listener";

    const existing = await getProfileByEmail(sessionEmail);
    const nextProfile: UserProfile = existing
      ? {
          ...existing,
          connectedMusicProviders: ["spotify"],
          topTracks: topTracks.length > 0 ? topTracks : existing.topTracks,
        }
      : {
          id: `user-${sessionEmail.split("@")[0]}`,
          email: sessionEmail,
          firstName: displayName.split(/\s+/)[0] || "Angelite",
          lastName: displayName.split(/\s+/).slice(1).join(" ") || "Student",
          handle: formatEmailToHandle(sessionEmail),
          age: 20,
          course: "BS Computer Science",
          college: "SOC",
          avatarUrl: "/images/accountant.svg",
          bio: "Verified HAU Angelite",
          interests: ["Campus Life"],
          connectedMusicProviders: ["spotify"],
          topTracks,
          verifiedHau: true,
          rfidTagId: "HAU-2026-0418",
          createdAt: new Date().toISOString(),
        };

    await upsertProfile(nextProfile);

    const metaToken = await signSessionToken(
      {
        email: sessionEmail,
        displayName,
        topArtists,
        listeningAura,
        syncedAt: new Date().toISOString(),
        exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30,
      },
      getAuthSessionSecret()
    );

    const res = NextResponse.redirect(
      new URL("/music?spotify=connected", config.requestOrigin)
    );
    clearOAuthCookie(res);
    res.cookies.set(SPOTIFY_META_COOKIE, metaToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return res;
  } catch {
    return redirectToMusic("error");
  }
}
