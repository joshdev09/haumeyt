import { connection, NextRequest, NextResponse } from "next/server";
import { getProfileByEmail } from "@/lib/db";
import {
  getAuthSessionSecret,
  isValidHauEmail,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/utils";
import type { AuthMethod } from "@/types";

interface SessionTokenPayload extends Record<string, unknown> {
  email?: string;
  name?: string;
  method?: AuthMethod;
  verifiedAt?: string;
  exp?: number;
}

export async function GET(request: NextRequest) {
  await connection();
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const emailOtpConfigured = Boolean(
    (process.env.BREVO_API_KEY?.trim() && process.env.AUTH_FROM_EMAIL?.trim()) ||
      process.env.RESEND_API_KEY?.trim()
  );

  if (!token) {
    return NextResponse.json({
      ok: true,
      authenticated: false,
      session: null,
      providers: {
        emailOtpConfigured,
      },
    });
  }

  const payload = await verifySessionToken<SessionTokenPayload>(
    token,
    getAuthSessionSecret()
  );

  if (
    !payload ||
    typeof payload.email !== "string" ||
    !isValidHauEmail(payload.email)
  ) {
    const res = NextResponse.json({
      ok: true,
      authenticated: false,
      session: null,
      providers: {
        emailOtpConfigured,
      },
    });
    res.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return res;
  }

  let profile = null;
  try {
    profile = await getProfileByEmail(payload.email);
  } catch {
    profile = null;
  }

  return NextResponse.json({
    ok: true,
    authenticated: true,
    session: {
      email: payload.email,
      name: typeof payload.name === "string" ? payload.name : undefined,
      method: "email-otp" as const,
      verified: true,
      authenticatorCode: "OTP",
      loggedInAt:
        typeof payload.verifiedAt === "string"
          ? payload.verifiedAt
          : new Date().toISOString(),
    },
    profile,
    providers: {
      emailOtpConfigured,
    },
  });
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true, authenticated: false });
  res.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return res;
}
