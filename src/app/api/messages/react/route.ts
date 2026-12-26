import { connection, NextResponse } from "next/server";
import { toggleDirectMessageReaction } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

interface ReactMessageBody {
  messageId?: string;
  emoji?: string;
}

export async function POST(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to react to messages." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = (await request.json()) as ReactMessageBody;
    const messageId = (payload.messageId ?? "").trim();
    const emoji = (payload.emoji ?? "").trim();

    if (!messageId || !emoji) {
      return NextResponse.json(
        { ok: false, error: "Message ID and reaction emoji are required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await toggleDirectMessageReaction({
      userEmail: email,
      messageId,
      emoji,
    });

    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to save your reaction.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}
