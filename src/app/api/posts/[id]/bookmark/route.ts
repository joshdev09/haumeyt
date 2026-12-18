import { NextResponse } from "next/server";
import { togglePostBookmark } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to bookmark posts." },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const result = await togglePostBookmark(id, email);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to toggle bookmark.",
      },
      { status: 500 }
    );
  }
}
