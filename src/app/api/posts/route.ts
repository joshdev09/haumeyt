import { connection, NextResponse } from "next/server";
import {
  createFeedPost,
  isSupabaseConfigured,
  listFeedPostsPage,
} from "@/lib/db";
import { rankRandomizedFeedPosts } from "@/lib/feedAlgorithm";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type {
  FreedomWallCategory,
  HauCollege,
  PostKind,
  PostMediaType,
  PostVisibility,
} from "@/types";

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
  mediaUrl?: string;
  mediaType?: PostMediaType;
  imageGradient?: string;
  imageLabel?: string;
  visibility?: PostVisibility;
}

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const rawLimit = Number.parseInt(searchParams.get("limit") ?? "20", 10);
    const limit = Number.isFinite(rawLimit)
      ? Math.max(1, Math.min(50, rawLimit))
      : 20;
    const before = searchParams.get("before")?.trim() || null;

    const viewerEmail = await getAuthenticatedEmailFromRequest(request);
    const page = await listFeedPostsPage(viewerEmail, { limit, before });
    const orderedPosts = before
      ? page.posts
      : rankRandomizedFeedPosts(page.posts);

    return NextResponse.json(
      {
        ok: true,
        posts: orderedPosts,
        nextCursor: page.nextCursor,
        hasMore: page.hasMore,
        source: isSupabaseConfigured() ? "supabase" : "memory",
      },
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
    const mediaUrl =
      typeof body.mediaUrl === "string" && body.mediaUrl.trim()
        ? body.mediaUrl.trim()
        : undefined;
    const mediaType: PostMediaType | undefined =
      mediaUrl && (body.mediaType === "video" || body.mediaType === "image")
        ? body.mediaType
        : mediaUrl
          ? "image"
          : undefined;

    if (!content && !mediaUrl) {
      return NextResponse.json(
        { ok: false, error: "Add text, a photo, or a video before posting." },
        { status: 400 }
      );
    }

    const nameParts = (body.authorName ?? "").trim().split(/\s+/);
    const firstName = nameParts[0] || undefined;
    const lastName =
      nameParts.length > 1 ? nameParts.slice(1).join(" ") : undefined;

    const visibility: PostVisibility =
      body.visibility === "friends" || body.visibility === "only_me"
        ? body.visibility
        : "public";
    const campusSpot =
      typeof body.campusSpot === "string" && body.campusSpot.trim()
        ? body.campusSpot.trim()
        : undefined;

    const created = await createFeedPost(email, {
      kind: body.kind,
      category: body.category,
      isAnonymous: body.isAnonymous,
      content,
      campusSpot,
      moodTag: body.moodTag,
      hashtags: Array.isArray(body.hashtags) ? body.hashtags : undefined,
      mediaUrl,
      mediaType,
      imageGradient: body.imageGradient,
      imageLabel: body.imageLabel,
      visibility,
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
