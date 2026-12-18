import { NextResponse } from "next/server";
import type { SessionDetailsCard } from "@/types";

interface SessionCardBody {
  time?: string;
  campusSpot?: string;
  partnerName?: string;
  createdBy?: string;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as SessionCardBody;
    const campusSpot = (body.campusSpot ?? "").trim();
    const partnerName = (body.partnerName ?? "").trim();
    const time = (body.time ?? "").trim() || "Right now";

    if (!campusSpot || !partnerName) {
      return NextResponse.json(
        {
          ok: false,
          error: "Campus Spot and Verified Partner Name are required.",
        },
        { status: 400 }
      );
    }

    const card: SessionDetailsCard = {
      id: `session-${Date.now()}`,
      time,
      campusSpot,
      partnerName,
      partnerVerified: true,
      createdBy: body.createdBy?.trim() || "Verified Angelite",
      issuedAt: new Date().toISOString(),
    };

    return NextResponse.json({ ok: true, card }, { status: 201 });
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid session details payload." },
      { status: 400 }
    );
  }
}
