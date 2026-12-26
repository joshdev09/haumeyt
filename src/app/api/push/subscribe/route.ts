import { connection, NextResponse } from "next/server";
import { deletePushSubscription, savePushSubscription } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";
import { isWebPushConfigured } from "@/lib/webPush";

export async function GET() {
  await connection();
  const configured = isWebPushConfigured();
  return NextResponse.json(
    {
      ok: true,
      configured,
      publicKey: configured
        ? process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ?? null
        : null,
    },
    { headers: { "Cache-Control": "no-store" } }
  );
}

interface SubscribeBody {
  endpoint?: string;
  keys?: {
    p256dh?: string;
    auth?: string;
  };
}

export async function POST(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Sign in with your HAU email to enable notifications." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const body = (await request.json()) as SubscribeBody;
    const endpoint = (body.endpoint ?? "").trim();
    const p256dh = (body.keys?.p256dh ?? "").trim();
    const auth = (body.keys?.auth ?? "").trim();

    if (!endpoint.startsWith("https://") || !p256dh || !auth) {
      return NextResponse.json(
        { ok: false, error: "Invalid push subscription payload." },
        { status: 400, headers: { "Cache-Control": "no-store" } }
      );
    }

    await savePushSubscription({
      userEmail: email,
      endpoint,
      p256dh,
      auth,
      userAgent: request.headers.get("user-agent"),
    });

    return NextResponse.json(
      { ok: true },
      { status: 201, headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to save push subscription.",
      },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }
}

interface UnsubscribeBody {
  endpoint?: string;
}

export async function DELETE(request: Request) {
  await connection();
  const email = await getAuthenticatedEmailFromRequest(request);
  if (!email) {
    return NextResponse.json(
      { ok: false, error: "Unauthorized." },
      { status: 401, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    let endpoint: string | undefined;
    try {
      const body = (await request.json()) as UnsubscribeBody;
      endpoint = body.endpoint?.trim() || undefined;
    } catch {
      endpoint = undefined;
    }

    await deletePushSubscription(email, endpoint);
    return NextResponse.json(
      { ok: true },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to remove push subscription.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
