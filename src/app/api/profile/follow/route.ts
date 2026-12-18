import { NextResponse } from "next/server";
import { toggleProfileFollow } from "@/lib/db";
import {
  getAuthenticatedEmailFromRequest,
  isValidHauEmail,
} from "@/lib/utils";

interface FollowBody {
  targetEmail?: string;
}

export async function POST(request: Request) {
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to follow students." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as FollowBody;
    const targetEmail = (body.targetEmail ?? "").trim().toLowerCase();

    if (!isValidHauEmail(targetEmail)) {
      return NextResponse.json(
        { ok: false, error: "A valid HAU student email is required." },
        { status: 400 }
      );
    }

    if (targetEmail === email.trim().toLowerCase()) {
      return NextResponse.json(
        { ok: false, error: "You cannot follow your own account." },
        { status: 400 }
      );
    }

    const result = await toggleProfileFollow(email, targetEmail);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to update follow status.",
      },
      { status: 500 }
    );
  }
}
