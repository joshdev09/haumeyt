import { NextResponse } from "next/server";
import { createPostReply } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type { HauCollege } from "@/types";

interface CreateReplyBody {
  text?: string;
  parentReplyId?: string;
  replyToHandle?: string;
  authorName?: string;
  authorHandle?: string;
  authorCollege?: HauCollege;
  authorAvatar?: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to comment." },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as CreateReplyBody;
    const text = (body.text ?? "").trim();

    if (!text) {
      return NextResponse.json(
        { ok: false, error: "Reply cannot be empty." },
        { status: 400 }
      );
    }

    const nameParts = (body.authorName ?? "").trim().split(/\s+/);
    const firstName = nameParts[0] || undefined;
    const lastName =
      nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined;

    const reply = await createPostReply(id, email, text, {
      parentReplyId: body.parentReplyId?.trim() || undefined,
      replyToHandle: body.replyToHandle?.trim() || undefined,
      authorSnapshot: {
        firstName,
        lastName,
        handle: body.authorHandle,
        college: body.authorCollege,
        avatarUrl: body.authorAvatar,
      },
    });

    return NextResponse.json({ ok: true, reply }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to post reply.",
      },
      { status: 500 }
    );
  }
}
