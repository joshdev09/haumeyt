import { connection, NextResponse } from "next/server";
import { upsertCampusNote } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type { CampusNoteTheme } from "@/types";

interface CampusNoteBody {
  body?: string;
  theme?: CampusNoteTheme;
}

export async function POST(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to share a note." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = (await request.json()) as CampusNoteBody;
    const result = await upsertCampusNote(
      email,
      payload.body ?? "",
      payload.theme
    );
    return NextResponse.json(
      { ok: true, body: result.body, theme: result.theme },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to update your note.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
