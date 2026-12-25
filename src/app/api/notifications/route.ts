import { connection, NextResponse } from "next/server";
import { listNotificationsForUser, markNotificationsRead } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function GET(request: Request) {
  await connection();
  const viewerEmail = await getAuthenticatedEmailFromRequest(request);
  if (!viewerEmail) {
    return NextResponse.json(
      { ok: false, error: "Sign in to view notifications." },
      { status: 401 }
    );
  }

  try {
    const data = await listNotificationsForUser(viewerEmail);
    return NextResponse.json(
      { ok: true, ...data },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to load notifications right now.",
      },
      { status: 500 }
    );
  }
}

export async function PATCH(request: Request) {
  await connection();
  const viewerEmail = await getAuthenticatedEmailFromRequest(request);
  if (!viewerEmail) {
    return NextResponse.json(
      { ok: false, error: "Sign in to update notifications." },
      { status: 401 }
    );
  }

  try {
    const body = (await request.json()) as {
      markAll?: boolean;
      notificationIds?: string[];
    };
    const result = await markNotificationsRead(viewerEmail, {
      markAll: Boolean(body.markAll),
      notificationIds: Array.isArray(body.notificationIds)
        ? body.notificationIds
        : undefined,
    });
    return NextResponse.json(
      { ok: true, ...result },
      { headers: { "Cache-Control": "no-store, max-age=0" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to update notifications right now.",
      },
      { status: 500 }
    );
  }
}
