import { connection, NextRequest, NextResponse } from "next/server";
import {
  isSpotifyTrackUrl,
  resolveSpotifyTrackLink,
  searchItunesTracks,
} from "@/lib/musicSearch";

export async function GET(request: NextRequest) {
  await connection();

  const rawQuery = request.nextUrl.searchParams.get("q") ?? "";
  const query = rawQuery.trim();

  if (query.length < 2) {
    return NextResponse.json({
      ok: true,
      source: "itunes",
      results: [],
    });
  }

  if (query.length > 200) {
    return NextResponse.json(
      { ok: false, error: "Search query is too long." },
      { status: 400 }
    );
  }

  try {
    const isSpotifyLink = isSpotifyTrackUrl(query);
    const results = isSpotifyLink
      ? await resolveSpotifyTrackLink(query)
      : await searchItunesTracks(query, 10);

    return NextResponse.json(
      {
        ok: true,
        source: isSpotifyLink ? "spotify-oembed" : "itunes",
        results,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Could not search songs right now. Please try again.",
        results: [],
      },
      { status: 502 }
    );
  }
}
