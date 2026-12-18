import { connection, NextResponse } from "next/server";
import { getProfileActivity } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function GET(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized. Sign in with your HAU email first." },
      { status: 401 }
    );
  }

  try {
    const activity = await getProfileActivity(email);
    return NextResponse.json({ ok: true, activity });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to load profile activity.",
      },
      { status: 500 }
    );
  }
}
