import { connection, NextResponse } from "next/server";
import { createStory, listActiveStories } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type { HauCollege } from "@/types";

interface CreateStoryBody {
  caption?: string;
  campusSpot?: string;
  mediaGradient?: string;
  mediaUrl?: string;
  authorName?: string;
  authorHandle?: string;
  authorCollege?: HauCollege;
  authorAvatar?: string;
}

export async function GET(request: Request) {
  await connection();
  try {
    const viewerEmail = await getAuthenticatedEmailFromRequest(request);
    const stories = await listActiveStories(viewerEmail);
    return NextResponse.json(
      { ok: true, stories },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to load stories.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to post a story." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as CreateStoryBody;
    const caption = (body.caption ?? "").trim();
    const mediaUrl = body.mediaUrl?.trim() || undefined;

    if (!caption && !mediaUrl) {
      return NextResponse.json(
        { ok: false, error: "Add a photo or caption to post your story." },
        { status: 400 }
      );
    }

    const nameParts = (body.authorName ?? "").trim().split(/\s+/);
    const firstName = nameParts[0] || undefined;
    const lastName =
      nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined;

    const story = await createStory(email, {
      caption,
      campusSpot: body.campusSpot?.trim() || "GGN Ground Floor",
      mediaGradient:
        body.mediaGradient?.trim() ||
        "from-[#7B1113] via-rose-800 to-amber-500",
      mediaUrl,
      authorSnapshot: {
        firstName,
        lastName,
        handle: body.authorHandle,
        college: body.authorCollege,
        avatarUrl: body.authorAvatar,
      },
    });

    return NextResponse.json({ ok: true, story }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to create story.",
      },
      { status: 500 }
    );
  }
}
