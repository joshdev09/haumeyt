import { NextResponse } from "next/server";
import { addStoryReaction } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

type ReactionType = "heart" | "flame" | "coffee" | "star" | "cheer";

const VALID_REACTIONS = new Set<ReactionType>([
  "heart",
  "flame",
  "coffee",
  "star",
  "cheer",
]);

interface ReactBody {
  reactionType?: string;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to react to stories." },
      { status: 401 }
    );
  }

  try {
    const { id } = await context.params;
    const body = (await request.json()) as ReactBody;
    const rawType = (body.reactionType ?? "heart").trim() as ReactionType;

    if (!VALID_REACTIONS.has(rawType)) {
      return NextResponse.json(
        { ok: false, error: "Invalid story reaction type." },
        { status: 400 }
      );
    }

    const result = await addStoryReaction(id, email, rawType);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "Unable to react to story.",
      },
      { status: 500 }
    );
  }
}
