import { connection, NextResponse } from "next/server";
import {
  getMessagingInbox,
  markDirectMessagesRead,
  sendDirectMessage,
} from "@/lib/db";
import { getAuthenticatedEmailFromRequest, isValidHauEmail } from "@/lib/utils";
import type { SendMessageAttachmentInput } from "@/types";

export async function GET(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to view messages." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const { searchParams } = new URL(request.url);
    const toHandle = searchParams.get("to") ?? null;
    const inbox = await getMessagingInbox(email, toHandle);
    return NextResponse.json(
      { ok: true, ...inbox },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to load messages.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}

interface SendMessageBody {
  recipientEmail?: string;
  body?: string;
  attachment?: SendMessageAttachmentInput | null;
  replyToMessageId?: string | null;
}

export async function POST(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to send messages." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = (await request.json()) as SendMessageBody;
    const recipientEmail = (payload.recipientEmail ?? "").trim().toLowerCase();
    const body = (payload.body ?? "").trim();
    const attachment = payload.attachment ?? null;
    const hasAttachment = Boolean(attachment && attachment.url?.trim());

    if (!isValidHauEmail(recipientEmail)) {
      return NextResponse.json(
        { ok: false, error: "A valid HAU Angelite recipient is required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }
    if (!body && !hasAttachment) {
      return NextResponse.json(
        { ok: false, error: "Message text or attachment is required." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    const result = await sendDirectMessage({
      senderEmail: email,
      recipientEmail,
      body,
      attachment,
      replyToMessageId: payload.replyToMessageId ?? null,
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
          err instanceof Error ? err.message : "Unable to send your message.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

interface MarkReadBody {
  participantEmail?: string;
}

export async function PATCH(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const payload = (await request.json()) as MarkReadBody;
    const participantEmail = (payload.participantEmail ?? "")
      .trim()
      .toLowerCase();
    if (!isValidHauEmail(participantEmail)) {
      return NextResponse.json(
        { ok: false, error: "Invalid participant email." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    await markDirectMessagesRead(email, participantEmail);
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to mark messages as read.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
