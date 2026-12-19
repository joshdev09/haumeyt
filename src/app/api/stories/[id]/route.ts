import { NextResponse } from "next/server";
import { deleteStory, updateStoryVisibility } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import type { PostVisibility } from "@/types";

const ALLOWED_VISIBILITIES = new Set<PostVisibility>([
  "public",
  "friends",
  "only_me",
]);

interface UpdateStoryBody {
  visibility?: PostVisibility;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to update stories." },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as UpdateStoryBody;

    if (!body.visibility || !ALLOWED_VISIBILITIES.has(body.visibility)) {
      return NextResponse.json(
        { ok: false, error: "Invalid story privacy option." },
        { status: 400 }
      );
    }

    const result = await updateStoryVisibility(id, email, body.visibility);

    if (result.status === "not_found") {
      return NextResponse.json(
        { ok: false, error: "Story not found." },
        { status: 404 }
      );
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { ok: false, error: "You can only update your own stories." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true, story: result.story });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to update story.",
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
      { ok: false, error: "Sign in with your HAU email to delete stories." },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const result = await deleteStory(id, email);

    if (result.status === "not_found") {
      return NextResponse.json(
        { ok: false, error: "Story not found." },
        { status: 404 }
      );
    }
    if (result.status === "forbidden") {
      return NextResponse.json(
        { ok: false, error: "You can only delete your own stories." },
        { status: 403 }
      );
    }

    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "Unable to delete story.",
      },
      { status: 500 }
    );
  }
}
