import { NextResponse } from "next/server";
import { isSupabaseConfigured, uploadStoryPhotoToStorage } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

const ALLOWED_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);
const MAX_FILE_BYTES = 8 * 1024 * 1024;

export async function POST(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to upload a story photo." },
      { status: 401 }
    );
  }

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { ok: false, error: "No image file provided." },
        { status: 400 }
      );
    }

    if (!ALLOWED_MIME_TYPES.has(file.type)) {
      return NextResponse.json(
        {
          ok: false,
          error: "Please upload a PNG, JPG, WebP, or GIF image.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_BYTES) {
      return NextResponse.json(
        {
          ok: false,
          error: "Story photo must be 8 MB or smaller.",
        },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        {
          ok: false,
          fallbackAllowed: true,
          error: "Supabase Storage secret key not configured yet.",
        },
        { status: 503 }
      );
    }

    const bytes = new Uint8Array(await file.arrayBuffer());
    const url = await uploadStoryPhotoToStorage(email, bytes, file.type);

    if (!url) {
      return NextResponse.json(
        {
          ok: false,
          fallbackAllowed: true,
          error: "Supabase Storage unavailable.",
        },
        { status: 503 }
      );
    }

    return NextResponse.json({ ok: true, url }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to upload story photo.",
      },
      { status: 500 }
    );
  }
}
