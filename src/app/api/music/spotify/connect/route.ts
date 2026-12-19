import { connection, NextRequest, NextResponse } from "next/server";
import {
  createPkcePair,
  getSpotifyConfig,
  SPOTIFY_OAUTH_COOKIE,
  SPOTIFY_SCOPES,
} from "@/lib/spotify";
import {
  getAuthenticatedEmailFromRequest,
  getAuthSessionSecret,
  signSessionToken,
} from "@/lib/utils";

export async function GET(request: NextRequest) {
  await connection();
  const config = getSpotifyConfig(request);
  const email = await getAuthenticatedEmailFromRequest(request);

  if (!email) {
    return NextResponse.redirect(new URL("/login", config.requestOrigin));
  }

  if (!config.configured) {
    return NextResponse.redirect(
      new URL("/music?spotify=not_configured", config.requestOrigin)
    );
  }

  const { state, codeVerifier, codeChallenge } = createPkcePair();
  const oauthToken = await signSessionToken(
    {
      state,
      codeVerifier,
      email,
      exp: Math.floor(Date.now() / 1000) + 600,
    },
    getAuthSessionSecret()
  );

  const authorizeUrl = new URL("https://accounts.spotify.com/authorize");
  authorizeUrl.searchParams.set("response_type", "code");
  authorizeUrl.searchParams.set("client_id", config.clientId);
  authorizeUrl.searchParams.set("scope", SPOTIFY_SCOPES);
  authorizeUrl.searchParams.set("redirect_uri", config.redirectUri);
  authorizeUrl.searchParams.set("state", state);
  authorizeUrl.searchParams.set("code_challenge_method", "S256");
  authorizeUrl.searchParams.set("code_challenge", codeChallenge);
  authorizeUrl.searchParams.set("show_dialog", "true");

  const res = NextResponse.redirect(authorizeUrl);
  res.cookies.set(SPOTIFY_OAUTH_COOKIE, oauthToken, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
