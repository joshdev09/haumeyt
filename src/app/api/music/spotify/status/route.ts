import { connection, NextRequest, NextResponse } from "next/server";
import { getProfileByEmail, upsertProfile } from "@/lib/db";
import {
  getSpotifyConfig,
  SPOTIFY_META_COOKIE,
  type SpotifyMetaPayload,
} from "@/lib/spotify";
import {
  getAuthenticatedEmailFromRequest,
  getAuthSessionSecret,
  verifySessionToken,
} from "@/lib/utils";

export async function GET(request: NextRequest) {
  await connection();
  const config = getSpotifyConfig(request);
  const email = await getAuthenticatedEmailFromRequest(request);

  if (!email) {
    return NextResponse.json({
      ok: true,
      configured: config.configured,
      connected: false,
      redirectUri: config.redirectUri,
      spotifyDisplayName: null,
      topArtists: [],
      topTracks: [],
      listeningAura: null,
      profile: null,
    });
  }

  let profile = null;
  try {
    profile = await getProfileByEmail(email);
  } catch {
    profile = null;
  }

  const metaToken = request.cookies.get(SPOTIFY_META_COOKIE)?.value;
  let meta: SpotifyMetaPayload | null = null;
  if (metaToken) {
    const verified = await verifySessionToken<SpotifyMetaPayload>(
      metaToken,
      getAuthSessionSecret()
    );
    if (
      verified &&
      typeof verified.email === "string" &&
      verified.email.toLowerCase() === email.toLowerCase()
    ) {
      meta = verified;
    }
  }

  const connected = Boolean(
    profile?.connectedMusicProviders?.includes("spotify")
  );

  return NextResponse.json({
    ok: true,
    configured: config.configured,
    connected,
    redirectUri: config.redirectUri,
    spotifyDisplayName: connected ? meta?.displayName ?? null : null,
    topArtists:
      connected && Array.isArray(meta?.topArtists) ? meta.topArtists : [],
    topTracks: connected ? profile?.topTracks ?? [] : [],
    listeningAura: connected ? meta?.listeningAura ?? null : null,
    profile,
  });
}

export async function DELETE(request: NextRequest) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized. Sign in with your HAU email first." },
      { status: 401 }
    );
  }

  let updatedProfile = null;
  try {
    const existing = await getProfileByEmail(email);
    if (existing) {
      updatedProfile = await upsertProfile({
        ...existing,
        connectedMusicProviders: existing.connectedMusicProviders.filter(
          (provider) => provider !== "spotify"
        ),
      });
    }
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to disconnect Spotify right now.",
      },
      { status: 500 }
    );
  }

  const res = NextResponse.json({
    ok: true,
    connected: false,
    profile: updatedProfile,
  });
  res.cookies.set(SPOTIFY_META_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
  return res;
}
