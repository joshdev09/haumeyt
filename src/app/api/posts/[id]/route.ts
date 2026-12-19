import { connection, NextResponse } from "next/server";
import { deleteFeedPost, getFeedPostById, updateFeedPost } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type { PostMediaType, PostVisibility } from "@/types";

const ALLOWED_VISIBILITIES = new Set<PostVisibility>([
  "public",
  "friends",
  "only_me",
]);

interface UpdatePostBody {
  content?: string;
  campusSpot?: string;
  visibility?: PostVisibility;
  mediaUrl?: string | null;
  mediaType?: PostMediaType | null;
  imageGradient?: string | null;
  imageLabel?: string | null;
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  await connection();
  try {
    const { id } = await context.params;
    const viewerEmail = await getAuthenticatedEmailFromRequest(request);
    const result = await getFeedPostById(id, viewerEmail);

    if (result.status === "not_found") {
      return NextResponse.json(
        { ok: false, error: "Post not found." },
        { status: 404 }
      );
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { ok: false, error: "This post is private." },
        { status: 403 }
      );
    }

    return NextResponse.json(
      { ok: true, post: result.post },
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
        error: err instanceof Error ? err.message : "Unable to load thread.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to edit posts." },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as UpdatePostBody;

    if (
      body.visibility !== undefined &&
      !ALLOWED_VISIBILITIES.has(body.visibility)
    ) {
      return NextResponse.json(
        { ok: false, error: "Invalid post visibility option." },
        { status: 400 }
      );
    }

    const editingContentOrMedia =
      body.content !== undefined || body.mediaUrl !== undefined;

    if (editingContentOrMedia) {
      const nextContent =
        body.content !== undefined ? body.content.trim() : undefined;
      const hasMedia =
        typeof body.mediaUrl === "string" && body.mediaUrl.trim().length > 0;
      if (nextContent !== undefined && !nextContent && !hasMedia) {
        return NextResponse.json(
          { ok: false, error: "Post cannot be empty. Add text, a photo, or a video." },
          { status: 400 }
        );
      }
    }

    const result = await updateFeedPost(id, email, {
      content: body.content !== undefined ? body.content.trim() : undefined,
      campusSpot:
        body.campusSpot !== undefined ? body.campusSpot.trim() : undefined,
      visibility: body.visibility,
      mediaUrl: body.mediaUrl,
      mediaType:
        body.mediaType === "image" || body.mediaType === "video"
          ? body.mediaType
          : body.mediaType === null
            ? null
            : undefined,
      imageGradient: body.imageGradient,
      imageLabel: body.imageLabel,
    });

    if (result.status === "not_found") {
      return NextResponse.json(
        { ok: false, error: "Post not found." },
        { status: 404 }
      );
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { ok: false, error: "You can only update your own posts." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true, post: result.post });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to update post.",
      },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to delete posts." },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const result = await deleteFeedPost(id, email);

    if (result.status === "not_found") {
      return NextResponse.json(
        { ok: false, error: "Post not found." },
        { status: 404 }
      );
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { ok: false, error: "You can only delete your own posts." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to delete post.",
      },
      { status: 500 }
    );
  }
}
