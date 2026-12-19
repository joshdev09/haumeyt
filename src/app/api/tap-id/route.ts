import { connection, NextResponse } from "next/server";
import { findProfileByNfcTag, linkRfidTagToProfile } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function GET(request: Request) {
  await connection();
  const url = new URL(request.url);
  const serial = url.searchParams.get("serial") ?? "";
  const payload = url.searchParams.get("payload") ?? "";
  const viewerEmail = await getAuthenticatedEmailFromRequest(request);

  try {
    const result = await findProfileByNfcTag({
      serial,
      payload,
      viewerEmail,
    });
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to look up HAU ID right now.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  await connection();
  const viewerEmail = await getAuthenticatedEmailFromRequest(request);
  if (!viewerEmail) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to link your ID." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as { serialNumber?: string };
    const result = await linkRfidTagToProfile(
      viewerEmail,
      body.serialNumber ?? ""
    );

    if (!result.ok) {
      return NextResponse.json(
        { ok: false, error: result.error },
        { status: result.status }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        profile: result.profile,
        student: result.student,
      },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to link HAU ID right now.",
      },
      { status: 500 }
    );
  }
}
