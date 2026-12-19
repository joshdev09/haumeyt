import { connection, NextResponse } from "next/server";
import { ensureProfileExists, getProfileByEmail, upsertProfile } from "@/lib/db";
import {
  buildDefaultMusicCard,
  formatMusicCardTrackStrings,
  sanitizeLastfmUsername,
} from "@/lib/musicCard";
import { searchItunesTracks } from "@/lib/musicSearch";
import { buildListeningAura } from "@/lib/spotify";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type { UserMusicCard, UserMusicCardTrack } from "@/types";

interface LastfmTopTracksResponse {
  error?: number;
  message?: string;
  toptracks?: {
    track?: Array<{
      name?: string;
      artist?: { name?: string };
      duration?: string;
    }>;
  };
}

interface LastfmTopArtistsResponse {
  error?: number;
  message?: string;
  topartists?: {
    artist?: Array<{
      name?: string;
    }>;
  };
}

function formatSecondsDuration(rawSeconds?: string): string {
  const sec = Number.parseInt(rawSeconds ?? "", 10);
  if (!Number.isFinite(sec) || sec <= 0) return "3:30";
  const minutes = Math.floor(sec / 60);
  const seconds = sec % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

async function fetchLastfmJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(7000),
    headers: { Accept: "application/json" },
  });
  return (await res.json()) as T;
}

export async function GET() {
  await connection();
  const configured = Boolean(process.env.LASTFM_API_KEY?.trim());
  return NextResponse.json({
    ok: true,
    configured,
  });
}

export async function POST(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to sync Last.fm." },
      { status: 401 }
    );
  }

  let body: { username?: unknown };
  try {
    body = (await request.json()) as { username?: unknown };
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid request body." },
      { status: 400 }
    );
  }

  const username = sanitizeLastfmUsername(body.username);
  if (!username) {
    return NextResponse.json(
      {
        ok: false,
        error:
          "Enter a valid Last.fm username (2–40 letters, numbers, hyphens, or underscores).",
      },
      { status: 400 }
    );
  }

  const apiKey = process.env.LASTFM_API_KEY?.trim();
  if (!apiKey) {
    return NextResponse.json(
      {
        ok: false,
        setupRequired: true,
        error:
          "Add LASTFM_API_KEY (free at last.fm/api/account/create) to your .env.local file to enable Last.fm auto-sync.",
      },
      { status: 503 }
    );
  }

  try {
    const buildUrl = (method: string, period: string) =>
      `https://ws.audioscrobbler.com/2.0/?method=${encodeURIComponent(method)}&user=${encodeURIComponent(username)}&period=${encodeURIComponent(period)}&limit=6&api_key=${encodeURIComponent(apiKey)}&format=json`;

    let [tracksData, artistsData] = await Promise.all([
      fetchLastfmJson<LastfmTopTracksResponse>(
        buildUrl("user.gettoptracks", "1month")
      ),
      fetchLastfmJson<LastfmTopArtistsResponse>(
        buildUrl("user.gettopartists", "1month")
      ),
    ]);

    if (tracksData.error === 6 || artistsData.error === 6) {
      return NextResponse.json(
        {
          ok: false,
          error: `Last.fm user "${username}" was not found. Double-check your username and try again.`,
        },
        { status: 404 }
      );
    }

    if (tracksData.error && !tracksData.toptracks) {
      return NextResponse.json(
        {
          ok: false,
          error: tracksData.message ?? "Could not fetch Last.fm top tracks.",
        },
        { status: 502 }
      );
    }

    const shortTracks = tracksData.toptracks?.track ?? [];
    const shortArtists = artistsData.topartists?.artist ?? [];

    if (shortTracks.length === 0 || shortArtists.length === 0) {
      const [overallTracks, overallArtists] = await Promise.all([
        shortTracks.length === 0
          ? fetchLastfmJson<LastfmTopTracksResponse>(
              buildUrl("user.gettoptracks", "overall")
            )
          : Promise.resolve(tracksData),
        shortArtists.length === 0
          ? fetchLastfmJson<LastfmTopArtistsResponse>(
              buildUrl("user.gettopartists", "overall")
            )
          : Promise.resolve(artistsData),
      ]);
      tracksData = overallTracks;
      artistsData = overallArtists;
    }

    const rawTracks = (tracksData.toptracks?.track ?? [])
      .filter((item) => item.name?.trim() && item.artist?.name?.trim())
      .slice(0, 5);

    const topArtists = (artistsData.topartists?.artist ?? [])
      .map((item) => item.name?.trim() ?? "")
      .filter(Boolean)
      .slice(0, 5);

    if (rawTracks.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error: `No scrobbles found yet for "${username}". Listen to a few tracks on Spotify with Last.fm connected, or search and add songs manually.`,
        },
        { status: 404 }
      );
    }

    // Enrich top 5 Last.fm tracks with real artwork, duration, genre, and 30s previews via iTunes.
    const enrichedTracks: UserMusicCardTrack[] = await Promise.all(
      rawTracks.map(async (item, index) => {
        const title = item.name!.trim().slice(0, 80);
        const artist = item.artist!.name!.trim().slice(0, 80);
        try {
          const matches = await searchItunesTracks(`${title} ${artist}`, 1);
          const best = matches[0];
          if (best) {
            return {
              ...best,
              id: index === 0 ? "top-track" : `track-${index}`,
              title: best.title || title,
              artist: best.artist || artist,
            };
          }
        } catch {
          // Fall back to Last.fm metadata cleanly.
        }
        return {
          id: index === 0 ? "top-track" : `track-${index}`,
          title,
          artist,
          duration: formatSecondsDuration(item.duration),
          albumColor: "from-rose-700 to-red-900",
        };
      })
    );

    const genres = enrichedTracks
      .map((track) => track.genre ?? "")
      .filter(Boolean);
    const listeningAura = buildListeningAura(genres, topArtists);

    const existing = await ensureProfileExists(email);
    const existingCard = buildDefaultMusicCard(existing);

    const mergedTags: string[] = [];
    const seenTags = new Set<string>();
    for (const tag of [...existingCard.vibeTags, ...genres]) {
      const cleaned = tag.replace(/^#+/, "").trim().slice(0, 28);
      if (!cleaned) continue;
      const key = cleaned.toLowerCase();
      if (seenTags.has(key)) continue;
      seenTags.add(key);
      mergedTags.push(cleaned);
      if (mergedTags.length >= 6) break;
    }

    const updatedCard: UserMusicCard = {
      listeningAura: listeningAura.slice(0, 60),
      topTrack: enrichedTracks[0],
      favoriteTracks: enrichedTracks.slice(1, 5),
      vibeTags: mergedTags,
      accentTheme: existingCard.accentTheme,
      lastfmUsername: username,
      topArtists,
      updatedAt: new Date().toISOString(),
    };

    const saved = await upsertProfile({
      ...existing,
      musicCard: updatedCard,
      topTracks: formatMusicCardTrackStrings(updatedCard),
    });

    return NextResponse.json({
      ok: true,
      profile: saved,
      musicCard: saved.musicCard ?? updatedCard,
    });
  } catch {
    return NextResponse.json(
      {
        ok: false,
        error: "Unable to reach Last.fm right now. Please try again shortly.",
      },
      { status: 502 }
    );
  }
}

export async function DELETE(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to unlink Last.fm." },
      { status: 401 }
    );
  }

  try {
    const existing = await getProfileByEmail(email);
    if (!existing) {
      return NextResponse.json({ ok: true, profile: null });
    }

    const nextCard = existing.musicCard
      ? {
          ...existing.musicCard,
          lastfmUsername: undefined,
          updatedAt: new Date().toISOString(),
        }
      : undefined;

    const saved = await upsertProfile({
      ...existing,
      musicCard: nextCard ?? null,
    });

    return NextResponse.json({
      ok: true,
      profile: saved,
      musicCard: saved.musicCard ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to unlink Last.fm.",
      },
      { status: 500 }
    );
  }
}
