import { connection, NextResponse } from "next/server";
import {
  createFeedPost,
  isSupabaseConfigured,
  listFeedPosts,
} from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type { FreedomWallCategory, HauCollege, PostKind } from "@/types";

interface CreatePostBody {
  kind?: PostKind;
  category?: FreedomWallCategory;
  isAnonymous?: boolean;
  authorName?: string;
  authorHandle?: string;
  authorCollege?: HauCollege;
  authorAvatar?: string;
  content?: string;
  campusSpot?: string;
  moodTag?: string;
  hashtags?: string[];
  imageGradient?: string;
  imageLabel?: string;
}

export async function GET(request: Request) {
  await connection();
  try {
    const viewerEmail = await getAuthenticatedEmailFromRequest(request);
    const posts = await listFeedPosts(viewerEmail);
    return NextResponse.json({
      ok: true,
      posts,
      source: isSupabaseConfigured() ? "supabase" : "memory",
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to load posts.",
      },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to post." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as CreatePostBody;
    const content = (body.content ?? "").trim();

    if (!content) {
      return NextResponse.json(
        { ok: false, error: "Post content cannot be empty." },
        { status: 400 }
      );
    }

    const nameParts = (body.authorName ?? "").trim().split(/\s+/);
    const firstName = nameParts[0] || undefined;
    const lastName =
      nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined;

    const created = await createFeedPost(email, {
      kind: body.kind,
      category: body.category,
      isAnonymous: body.isAnonymous,
      content,
      campusSpot: body.campusSpot,
      moodTag: body.moodTag,
      hashtags: Array.isArray(body.hashtags) ? body.hashtags : undefined,
      imageGradient: body.imageGradient,
      imageLabel: body.imageLabel,
      authorSnapshot: {
        firstName,
        lastName,
        handle: body.authorHandle,
        college: body.authorCollege,
        avatarUrl: body.authorAvatar,
      },
    });

    return NextResponse.json({ ok: true, post: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to create post.",
      },
      { status: 500 }
    );
  }
}
