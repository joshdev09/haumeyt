import { NextResponse } from "next/server";
import { toggleReplyLike } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string; replyId: string }> }
) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to like comments." },
      { status: 401 }
    );
  }

  try {
    const { replyId } = await context.params;
    const result = await toggleReplyLike(replyId, email);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to toggle comment like.",
      },
      { status: 500 }
    );
  }
}
