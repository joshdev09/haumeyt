import { NextResponse } from "next/server";
import { createPostMediaSignedUpload, isSupabaseConfigured } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_VIDEO_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

interface UploadSignBody {
  contentType?: string;
  size?: number;
}

export async function POST(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to upload media." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as UploadSignBody;
    const contentType = (body.contentType ?? "").trim().toLowerCase();
    const size = typeof body.size === "number" ? body.size : 0;

    const isImage = ALLOWED_IMAGE_TYPES.has(contentType);
    const isVideo = ALLOWED_VIDEO_TYPES.has(contentType);

    if (!isImage && !isVideo) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Unsupported file type. Upload a PNG, JPG, WebP, GIF photo or MP4, WebM, MOV video.",
        },
        { status: 400 }
      );
    }

    if (isImage && size > MAX_IMAGE_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Photos must be 10 MB or smaller." },
        { status: 400 }
      );
    }

    if (isVideo && size > MAX_VIDEO_BYTES) {
      return NextResponse.json(
        { ok: false, error: "Videos must be 40 MB or smaller." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          fallbackAllowed: true,
          error: "Supabase Storage not configured.",
        },
        { status: 503 }
      );
    }

    const signed = await createPostMediaSignedUpload(email, contentType);
    if (!signed) {
      return NextResponse.json(
        {
          ok: false,
          fallbackAllowed: true,
          error: "Supabase Storage unavailable.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json(
      {
        ok: true,
        signedUrl: signed.signedUrl,
        publicUrl: signed.publicUrl,
        mediaType: signed.mediaType,
      },
      { status: 201 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to prepare media upload.",
      },
      { status: 500 }
    );
  }
}
