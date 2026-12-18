import { NextResponse } from "next/server";
import {
  deleteOtpChallenge,
  getOtpChallenge,
  incrementOtpAttempts,
  storeOtpChallenge,
} from "@/lib/db";
import {
  generateSixDigitOtp,
  getAuthSessionSecret,
  isValidHauEmail,
  SESSION_COOKIE_NAME,
  sha256Base64Url,
  signSessionToken,
} from "@/lib/utils";

interface AuthRequestBody {
  action?: "send-otp" | "verify-otp";
  email?: string;
  code?: string;
}

const RESEND_COOLDOWN_MS = 30 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const SESSION_MAX_AGE_SECONDS = 30 * 24 * 60 * 60;

function buildOtpEmailHtml(email: string, otpCode: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; color: #0f0f13;">
      <p style="font-size: 12px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: #7b1113; margin: 0 0 8px;">HAUmeyt • Holy Angel University</p>
      <h1 style="font-size: 20px; font-weight: 600; margin: 0 0 12px;">Your verification code</h1>
      <p style="font-size: 14px; color: #52525b; line-height: 1.5; margin: 0 0 20px;">
        Enter this 6-digit code to verify your <strong>${email}</strong> student account. This code expires in 5 minutes.
      </p>
      <div style="background: #f7f6f3; border: 1px solid #e4e4e7; border-radius: 14px; padding: 18px; text-align: center; font-family: monospace; font-size: 32px; font-weight: 700; letter-spacing: 0.28em;">
        ${otpCode}
      </div>
      <p style="font-size: 12px; color: #71717a; margin: 18px 0 0;">
        If you did not request this sign-in, you can safely ignore this email.
      </p>
    </div>
  `;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as AuthRequestBody;
    const email = (body.email ?? "").trim().toLowerCase();

    if (!isValidHauEmail(email)) {
      return NextResponse.json(
        {
          ok: false,
          error:
            "Only verified @student.hau.edu.ph emails (e.g. hauemail@student.hau.edu.ph) can access HAUmeyt.",
        },
        { status: 400 }
      );
    }

    if (body.action === "send-otp") {
      const existing = getOtpChallenge(email);
      if (existing && Date.now() - existing.createdAt < RESEND_COOLDOWN_MS) {
        const waitSeconds = Math.ceil(
          (RESEND_COOLDOWN_MS - (Date.now() - existing.createdAt)) / 1000
        );
        return NextResponse.json(
          {
            ok: false,
            error: `Please wait ${waitSeconds}s before requesting another code.`,
          },
          { status: 429 }
        );
      }

      const otpCode = generateSixDigitOtp();
      const codeHash = await sha256Base64Url(`${email}:${otpCode}`);
      storeOtpChallenge(email, codeHash, 5 * 60 * 1000);

      const subject = `${otpCode} is your HAUmeyt verification code`;
      const htmlContent = buildOtpEmailHtml(email, otpCode);

      const brevoApiKey = process.env.BREVO_API_KEY?.trim();
      const fromEmail = process.env.AUTH_FROM_EMAIL?.trim();
      const fromName = process.env.AUTH_FROM_NAME?.trim() || "HAUmeyt";

      if (brevoApiKey) {
        if (!fromEmail) {
          deleteOtpChallenge(email);
          return NextResponse.json(
            {
              ok: false,
              error:
                "AUTH_FROM_EMAIL is required in .env.local when using BREVO_API_KEY.",
            },
            { status: 500 }
          );
        }

        const brevoRes = await fetch("https://api.brevo.com/v3/smtp/email", {
          method: "POST",
          headers: {
            "api-key": brevoApiKey,
            "Content-Type": "application/json",
            Accept: "application/json",
          },
          body: JSON.stringify({
            sender: { name: fromName, email: fromEmail },
            to: [{ email }],
            subject,
            htmlContent,
          }),
        });

        if (!brevoRes.ok) {
          deleteOtpChallenge(email);
          return NextResponse.json(
            {
              ok: false,
              error:
                "Brevo could not deliver the verification email. Check BREVO_API_KEY and verified AUTH_FROM_EMAIL.",
            },
            { status: 502 }
          );
        }

        return NextResponse.json({
          ok: true,
          delivery: "email",
          email,
          expiresInSeconds: 300,
          message: `6-digit verification code sent to ${email}.`,
        });
      }

      const resendApiKey = process.env.RESEND_API_KEY?.trim();
      if (resendApiKey) {
        const resendFrom = fromEmail
          ? `${fromName} <${fromEmail}>`
          : "HAUmeyt <onboarding@resend.dev>";

        const emailResponse = await fetch("https://api.resend.com/emails", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${resendApiKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            from: resendFrom,
            to: [email],
            subject,
            html: htmlContent,
          }),
        });

        if (!emailResponse.ok) {
          deleteOtpChallenge(email);
          return NextResponse.json(
            {
              ok: false,
              error:
                "Could not deliver verification email. Check your RESEND_API_KEY and AUTH_FROM_EMAIL settings.",
            },
            { status: 502 }
          );
        }

        return NextResponse.json({
          ok: true,
          delivery: "email",
          email,
          expiresInSeconds: 300,
          message: `6-digit verification code sent to ${email}.`,
        });
      }

      if (process.env.NODE_ENV === "production") {
        deleteOtpChallenge(email);
        return NextResponse.json(
          {
            ok: false,
            error:
              "Email OTP delivery is not configured on the server (missing BREVO_API_KEY or RESEND_API_KEY).",
          },
          { status: 503 }
        );
      }

      console.info(
        `\n[HAUmeyt OTP] Verification code for ${email}: ${otpCode} (expires in 5 minutes)\n`
      );

      return NextResponse.json({
        ok: true,
        delivery: "dev-console",
        email,
        expiresInSeconds: 300,
        message:
          "Dev mode: add BREVO_API_KEY in .env.local to email Outlook directly. For now, check your Next.js server terminal for the 6-digit code.",
      });
    }

    if (body.action === "verify-otp") {
      const submittedCode = (body.code ?? "").trim();
      if (!/^\d{6}$/.test(submittedCode)) {
        return NextResponse.json(
          {
            ok: false,
            error: "Please enter a valid 6-digit numeric code.",
          },
          { status: 400 }
        );
      }

      const record = getOtpChallenge(email);
      if (!record) {
        return NextResponse.json(
          {
            ok: false,
            error: "No active verification code found. Request a new code.",
          },
          { status: 400 }
        );
      }

      if (Date.now() > record.expiresAt) {
        deleteOtpChallenge(email);
        return NextResponse.json(
          {
            ok: false,
            error: "That verification code expired. Please request a new one.",
          },
          { status: 410 }
        );
      }

      if (record.attempts >= MAX_OTP_ATTEMPTS) {
        deleteOtpChallenge(email);
        return NextResponse.json(
          {
            ok: false,
            error: "Too many incorrect attempts. Please request a new code.",
          },
          { status: 429 }
        );
      }

      const submittedHash = await sha256Base64Url(`${email}:${submittedCode}`);
      if (submittedHash !== record.codeHash) {
        const attempts = incrementOtpAttempts(email);
        const remaining = Math.max(0, MAX_OTP_ATTEMPTS - attempts);
        if (remaining === 0) {
          deleteOtpChallenge(email);
          return NextResponse.json(
            {
              ok: false,
              error: "Too many incorrect attempts. Please request a new code.",
            },
            { status: 429 }
          );
        }
        return NextResponse.json(
          {
            ok: false,
            error: `Incorrect code. ${remaining} attempt${remaining === 1 ? "" : "s"} remaining.`,
          },
          { status: 401 }
        );
      }

      deleteOtpChallenge(email);

      const verifiedAt = new Date().toISOString();
      const sessionToken = await signSessionToken(
        {
          email,
          method: "email-otp",
          verifiedAt,
          exp: Date.now() + SESSION_MAX_AGE_SECONDS * 1000,
        },
        getAuthSessionSecret()
      );

      const response = NextResponse.json({
        ok: true,
        verified: true,
        email,
        method: "email-otp",
        authenticatorCode: "OTP",
        verifiedAt,
      });

      response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
        maxAge: SESSION_MAX_AGE_SECONDS,
      });

      return response;
    }

    return NextResponse.json(
      { ok: false, error: "Unsupported authentication action." },
      { status: 400 }
    );
  } catch {
    return NextResponse.json(
      { ok: false, error: "Invalid authentication payload." },
      { status: 400 }
    );
  }
}
