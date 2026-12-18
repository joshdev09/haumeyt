import { connection, NextResponse } from "next/server";
import {
  listShareRecipientsAndThreads,
  sharePostToDirectMessage,
} from "@/lib/db";
import {
  getAuthenticatedEmailFromRequest,
  isValidHauEmail,
} from "@/lib/utils";

interface SharePostBody {
  recipientEmail?: string;
  postId?: string;
  note?: string;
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
    const data = await listShareRecipientsAndThreads(email);
    return NextResponse.json({ ok: true, ...data });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to load HAUmeyt classmates.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to share posts." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as SharePostBody;
    const recipientEmail = (body.recipientEmail ?? "").trim().toLowerCase();
    const postId = (body.postId ?? "").trim();
    const note = (body.note ?? "").trim();

    if (!isValidHauEmail(recipientEmail)) {
      return NextResponse.json(
        { ok: false, error: "Select a valid HAU student recipient." },
        { status: 400 }
      );
    }

    if (!postId) {
      return NextResponse.json(
        { ok: false, error: "Missing post ID to share." },
        { status: 400 }
      );
    }

    const result = await sharePostToDirectMessage(email, {
      recipientEmail,
      postId,
      note,
    });

    return NextResponse.json({ ok: true, ...result }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to share post to chat.",
      },
      { status: 500 }
    );
  }
}
