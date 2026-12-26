import { connection, NextResponse } from "next/server";
import { getProfileByEmail, upsertProfile } from "@/lib/db";
import {
  formatEmailToHandle,
  getAuthenticatedEmailFromRequest,
} from "@/lib/utils";
import type { HauCollege, MusicProvider, UserProfile } from "@/types";

const VALID_COLLEGES = new Set<HauCollege>([
  "SEA",
  "SOC",
  "SNAMS",
  "CCJEF",
  "SHTM",
  "SBA",
  "BED",
]);

interface UpsertProfileBody {
  firstName?: string;
  lastName?: string;
  age?: number;
  course?: string;
  college?: HauCollege;
  avatarUrl?: string;
  bio?: string;
  interests?: string[];
  connectedMusicProviders?: MusicProvider[];
  topTracks?: string[];
  rfidTagId?: string;
}

const PLACEHOLDER_RFID_TAG = "hau-2026-0418";

function cleanRealRfid(value?: string | null): string | undefined {
  if (!value) return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === PLACEHOLDER_RFID_TAG) {
    return undefined;
  }
  return trimmed;
}

export async function GET(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized. Sign in with your HAU email first." },
      { status: 401 }
    );
  }

  try {
    const profile = await getProfileByEmail(email);
    return NextResponse.json({ ok: true, profile });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to load profile.",
      },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized. Sign in with your HAU email first." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as UpsertProfileBody;
    const firstName = (body.firstName ?? "").trim();
    const lastName = (body.lastName ?? "").trim();
    const age = Number(body.age);
    const course = (body.course ?? "").trim();
    const college = body.college;
    const avatarUrl = (body.avatarUrl ?? "").trim();

    if (!firstName || !lastName) {
      return NextResponse.json(
        { ok: false, error: "First name and last name are required." },
        { status: 400 }
      );
    }
    if (!Number.isInteger(age) || age < 15 || age > 99) {
      return NextResponse.json(
        { ok: false, error: "Age must be between 15 and 99." },
        { status: 400 }
      );
    }
    if (!course || !college || !VALID_COLLEGES.has(college)) {
      return NextResponse.json(
        { ok: false, error: "Valid HAU course and college are required." },
        { status: 400 }
      );
    }

    const existing = await getProfileByEmail(email);
    const interests = Array.isArray(body.interests)
      ? body.interests
          .map((item) => String(item).trim())
          .filter(Boolean)
          .slice(0, 20)
      : existing?.interests ?? ["Campus Life"];

    const profileToSave: UserProfile = {
      id: existing?.id ?? `user-${email.split("@")[0]}`,
      email,
      firstName,
      lastName,
      handle: formatEmailToHandle(email),
      age,
      course,
      college,
      avatarUrl: avatarUrl || existing?.avatarUrl || "/images/accountant.svg",
      bio: (body.bio ?? existing?.bio ?? `${college} • ${course} Angelite`).trim(),
      interests,
      connectedMusicProviders: Array.isArray(body.connectedMusicProviders)
        ? body.connectedMusicProviders
        : existing?.connectedMusicProviders ?? [],
      topTracks: Array.isArray(body.topTracks)
        ? body.topTracks
        : existing?.topTracks ?? [],
      musicCard: existing?.musicCard,
      verifiedHau: true,
      rfidTagId: cleanRealRfid(body.rfidTagId) ?? cleanRealRfid(existing?.rfidTagId),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    };

    const saved = await upsertProfile(profileToSave);
    return NextResponse.json({ ok: true, profile: saved });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to save profile.",
      },
      { status: 500 }
    );
  }
}
