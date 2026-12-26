import { connection, NextResponse } from "next/server";
import { createMessageMediaSignedUpload, isSupabaseConfigured } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/x-m4v",
  "video/webm",
  "video/quicktime",
]);

const ALLOWED_AUDIO_TYPES = new Set([
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/mpeg",
  "audio/ogg",
  "audio/wav",
  "audio/aac",
]);

const ALLOWED_DOCUMENT_TYPES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain",
]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_DOCUMENT_BYTES = 15 * 1024 * 1024;

interface MessageUploadSignBody {
  contentType?: string;
  size?: number;
}

export async function POST(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to send media." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await request.json()) as MessageUploadSignBody;
    const contentType = (body.contentType ?? "")
      .split(";")[0]
      ?.trim()
      .toLowerCase() ?? "";
    const size = typeof body.size === "number" ? body.size : 0;

    const isImage = ALLOWED_IMAGE_TYPES.has(contentType);
    const isVideo = ALLOWED_VIDEO_TYPES.has(contentType);
    const isAudio = ALLOWED_AUDIO_TYPES.has(contentType);
    const isDocument = ALLOWED_DOCUMENT_TYPES.has(contentType);

    if (!isImage && !isVideo && !isAudio && !isDocument) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Unsupported file type. Upload a photo, video, voice note, PDF, DOC/DOCX, PPTX, XLSX, or TXT file.",
        },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isImage && size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Photos must be 10 MB or smaller." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isVideo && size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Videos must be 25 MB or smaller." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isAudio && size > MAX_AUDIO_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Voice messages must be 10 MB or smaller." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (isDocument && size > MAX_DOCUMENT_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Documents must be 15 MB or smaller." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          fallbackAllowed: true,
          error: "Supabase Storage not configured.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    const signed = await createMessageMediaSignedUpload(email, contentType);
    if (!signed) {
      return NextResponse.json(
        {
          ok: false,
          fallbackAllowed: true,
          error: "Supabase Storage unavailable.",
        },
        { status: 503, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        signedUrl: signed.signedUrl,
        publicUrl: signed.publicUrl,
        attachmentType: signed.attachmentType,
      },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to prepare message media upload.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
