import { connection, NextResponse } from "next/server";
import { ensureProfileExists, getProfileByEmail, upsertProfile } from "@/lib/db";
import {
  formatMusicCardTrackStrings,
  sanitizeMusicCardInput,
} from "@/lib/musicCard";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function GET(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to load your Music Card." },
      { status: 401 }
    );
  }

  try {
    const profile = await getProfileByEmail(email);
    return NextResponse.json({
      ok: true,
      profile,
      musicCard: profile?.musicCard ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to load Music Card.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to save your Music Card." },
      { status: 401 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = sanitizeMusicCardInput(body);
  if (!parsed.ok) {
    return NextResponse.json(
      { ok: false, error: parsed.error },
      { status: 400 }
    );
  }

  try {
    const existing = await ensureProfileExists(email);
    const updatedCard = {
      ...parsed.card,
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
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to save Music Card.",
      },
      { status: 500 }
    );
  }
}
