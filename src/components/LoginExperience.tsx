"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Mail,
  RotateCw,
} from "lucide-react";
import { LoginFluidCanvas } from "@/components/LoginFluidCanvas";
import {
  cn,
  getStoredProfile,
  isValidHauEmail,
  playAsmrSfx,
  saveStoredProfile,
  saveStoredSession,
} from "@/lib/utils";
import type { UserProfile } from "@/types";

interface SendOtpResponse {
  ok: boolean;
  delivery?: "email" | "dev-console";
  email?: string;
  expiresInSeconds?: number;
  message?: string;
  error?: string;
}

interface VerifyOtpResponse {
  ok: boolean;
  verified?: boolean;
  email?: string;
  method?: "email-otp";
  authenticatorCode?: string;
  verifiedAt?: string;
  error?: string;
}

export function LoginExperience() {
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [emailError, setEmailError] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  const [otpChallenge, setOtpChallenge] = useState<{
    email: string;
    delivery: "email" | "dev-console";
    message: string;
  } | null>(null);

  const [otpDigits, setOtpDigits] = useState<string[]>(["", "", "", "", "", ""]);
  const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

  async function requestOtpForEmail(targetEmail: string) {
    setEmailError(null);
    setAuthError(null);
    setIsSendingOtp(true);

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send-otp",
          email: targetEmail,
        }),
      });

      const data = (await response.json()) as SendOtpResponse;

      if (!response.ok || !data.ok) {
        setAuthError(data.error ?? "Unable to send verification code right now.");
        return;
      }

      playAsmrSfx("swipe");
      setOtpDigits(["", "", "", "", "", ""]);
      setOtpChallenge({
        email: data.email ?? targetEmail,
        delivery: data.delivery ?? "dev-console",
        message:
          data.message ??
          "Check your HAU Outlook inbox for your 6-digit verification code.",
      });
      window.setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 120);
    } catch {
      setAuthError("Network error while requesting verification code.");
    } finally {
      setIsSendingOtp(false);
    }
  }

  async function handleSendOtpSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalized = email.trim().toLowerCase();

    if (!isValidHauEmail(normalized)) {
      playAsmrSfx("tap");
      setEmailError(
        "Please enter a valid @student.hau.edu.ph email (e.g. hauemail@student.hau.edu.ph)."
      );
      return;
    }

    playAsmrSfx("click");
    await requestOtpForEmail(normalized);
  }

  async function handleResendOtp() {
    if (!otpChallenge || isSendingOtp || isVerifyingOtp) return;
    playAsmrSfx("tap");
    await requestOtpForEmail(otpChallenge.email);
  }

  async function verifySixDigitCode(codeToVerify: string) {
    if (!otpChallenge || isVerifyingOtp) return;

    if (!/^\d{6}$/.test(codeToVerify)) {
      playAsmrSfx("tap");
      setAuthError("Enter all 6 digits from your verification code.");
      return;
    }

    setIsVerifyingOtp(true);
    setAuthError(null);
    playAsmrSfx("click");

    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify-otp",
          email: otpChallenge.email,
          code: codeToVerify,
        }),
      });

      const data = (await response.json()) as VerifyOtpResponse;

      if (!response.ok || !data.ok || !data.verified) {
        setAuthError(data.error ?? "Invalid or expired verification code.");
        setIsVerifyingOtp(false);
        return;
      }

      const confirmedEmail = (data.email ?? otpChallenge.email).trim().toLowerCase();

      saveStoredSession({
        email: confirmedEmail,
        verified: true,
        method: "email-otp",
        authenticatorCode: data.authenticatorCode ?? "OTP",
        loggedInAt: data.verifiedAt ?? new Date().toISOString(),
      });

      playAsmrSfx("congrats");

      let hasRemoteProfile = false;
      try {
        const profileRes = await fetch("/api/profile", { cache: "no-store" });
        if (profileRes.ok) {
          const profileData = (await profileRes.json()) as {
            ok?: boolean;
            profile?: UserProfile | null;
          };
          if (profileData.ok && profileData.profile) {
            saveStoredProfile(profileData.profile);
            hasRemoteProfile = true;
          }
        }
      } catch {
        // Fall back to local profile check cleanly.
      }

      const existingProfile = getStoredProfile();
      const hasMatchingProfile =
        hasRemoteProfile ||
        (existingProfile !== null &&
          existingProfile.email.trim().toLowerCase() === confirmedEmail);

      router.push(hasMatchingProfile ? "/" : "/onboarding");
    } catch {
      setAuthError("Network error while verifying your 6-digit code.");
      setIsVerifyingOtp(false);
    }
  }

  function handleDigitChange(index: number, rawValue: string) {
    const cleaned = rawValue.replace(/\D/g, "");
    if (!cleaned) {
      const next = [...otpDigits];
      next[index] = "";
      setOtpDigits(next);
      return;
    }

    playAsmrSfx("type");
    setAuthError(null);

    if (cleaned.length > 1) {
      const pasted = cleaned.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      pasted.forEach((char, idx) => {
        next[idx] = char;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(5, pasted.length);
      otpInputRefs.current[focusIdx]?.focus();
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);

    if (index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitKeyDown(
    index: number,
    event: React.KeyboardEvent<HTMLInputElement>
  ) {
    if (event.key === "Backspace" && !otpDigits[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (event.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  }

  function handleDigitPaste(event: React.ClipboardEvent<HTMLInputElement>) {
    const pastedDigits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, 6);
    if (!pastedDigits) return;
    event.preventDefault();
    playAsmrSfx("select");
    setAuthError(null);

    const next = ["", "", "", "", "", ""];
    pastedDigits.split("").forEach((char, idx) => {
      next[idx] = char;
    });
    setOtpDigits(next);

    const focusIdx = Math.min(5, pastedDigits.length);
    otpInputRefs.current[focusIdx]?.focus();
  }

  const combinedOtp = otpDigits.join("");
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-[#FAFAFB] text-[#0F0F13]">
      <LoginFluidCanvas />

      {/* Clean Top Bar (No H Badge) */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-8">
        <div>
          <span className="block text-xl font-bold tracking-tight text-[#0F0F13]">
            HAUmeyt
          </span>
          <span className="block text-xs font-medium text-zinc-600">
            Holy Angel University
          </span>
        </div>
      </header>

      {/* Main Centered Login Canvas */}
      <main className="relative z-10 mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 pb-12 pt-4 sm:px-6">
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6"
        >
          {/* Editorial Headline */}
          <div className="space-y-2 text-center">
            <h1 className="text-3xl font-bold tracking-tight text-[#0F0F13] sm:text-4xl">
              Welcome to HAUmeyt.
            </h1>
            <p className="text-sm leading-relaxed text-zinc-700">
              Use your{" "}
              <span className="font-semibold text-zinc-950">
                @student.hau.edu.ph
              </span>{" "}
              email to get a verification code in Outlook.
            </p>
          </div>

          {/* Auth Card */}
          <div className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-white/94 p-5 text-[#0F0F13] shadow-xl shadow-zinc-950/8 backdrop-blur-md sm:p-7">
            <AnimatePresence mode="wait">
              {!otpChallenge ? (
                <motion.form
                  key="email-step"
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{ duration: 0.22 }}
                  onSubmit={handleSendOtpSubmit}
                  noValidate
                  className="space-y-4"
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="hau-email"
                      className="block text-sm font-medium text-zinc-800"
                    >
                      HAU Student Email
                    </label>
                    <div className="relative">
                      <Mail
                        aria-hidden="true"
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                        strokeWidth={1.5}
                      />
                      <input
                        id="hau-email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => {
                          const next = e.target.value;
                          setEmail(next);
                          playAsmrSfx("type");
                          if (emailError && isValidHauEmail(next)) {
                            setEmailError(null);
                          }
                          if (authError) setAuthError(null);
                        }}
                        placeholder="hauemail@student.hau.edu.ph"
                        className={cn(
                          "min-h-[48px] w-full rounded-2xl border bg-[#FAFAFB] py-3 pr-4 pl-10 text-base text-[#0F0F13] outline-none transition placeholder:text-zinc-500 sm:text-sm",
                          emailError
                            ? "border-red-500 focus:border-red-600 focus:ring-2 focus:ring-red-500/15"
                            : "border-zinc-300 focus:border-zinc-950 focus:bg-white focus:ring-2 focus:ring-zinc-950/10"
                        )}
                      />
                    </div>

                    <AnimatePresence>
                      {emailError && (
                        <motion.p
                          initial={{ opacity: 0, y: -4 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          role="alert"
                          className="text-xs font-medium text-red-600"
                        >
                          {emailError}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>

                  {authError && (
                    <p
                      role="alert"
                      className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                    >
                      {authError}
                    </p>
                  )}

                  <motion.button
                    type="submit"
                    disabled={isSendingOtp}
                    aria-busy={isSendingOtp}
                    whileTap={{ scale: 0.985 }}
                    className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#7B1113] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#5E0C0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span>
                      {isSendingOtp
                        ? "Sending code..."
                        : "Send code"}
                    </span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </motion.button>
                </motion.form>
              ) : (
                <motion.div
                  key="otp-step"
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 16 }}
                  transition={{ duration: 0.24 }}
                  className="space-y-6"
                >
                  {/* Minimal Top Bar */}
                  <div className="flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        playAsmrSfx("tap");
                        setOtpChallenge(null);
                        setAuthError(null);
                      }}
                      className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-1.5 text-xs font-semibold text-zinc-700 transition hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Back</span>
                    </button>

                    <div className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-700">
                      <Mail className="h-4 w-4" strokeWidth={1.5} />
                      <span>Outlook Code</span>
                    </div>
                  </div>

                  {/* Focused Verification Copy */}
                  <div className="space-y-1.5 text-center">
                    <h2 className="text-lg font-semibold tracking-tight text-[#0F0F13]">
                      Check your Outlook inbox
                    </h2>
                    <p className="text-xs leading-relaxed text-zinc-700">
                      Enter the code sent to{" "}
                      <span className="break-all font-semibold text-zinc-950">
                        {otpChallenge.email}
                      </span>
                    </p>
                  </div>

                  {/* 6-Digit Real OTP Input Grid */}
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void verifySixDigitCode(combinedOtp);
                    }}
                    className="space-y-5"
                  >
                    <div className="grid grid-cols-6 gap-1.5 sm:gap-2">
                      {otpDigits.map((digit, index) => (
                        <input
                          key={index}
                          ref={(el) => {
                            otpInputRefs.current[index] = el;
                          }}
                          type="text"
                          inputMode="numeric"
                          autoComplete={index === 0 ? "one-time-code" : "off"}
                          maxLength={6}
                          aria-label={`Verification digit ${index + 1}`}
                          value={digit}
                          onChange={(e) =>
                            handleDigitChange(index, e.target.value)
                          }
                          onKeyDown={(e) => handleDigitKeyDown(index, e)}
                          onPaste={handleDigitPaste}
                          className="h-12 w-full rounded-xl border border-zinc-300 bg-[#FAFAFB] text-center text-xl font-bold tabular-nums text-[#0F0F13] outline-none transition focus:border-[#7B1113] focus:bg-white focus:ring-2 focus:ring-[#7B1113]/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:h-14 sm:rounded-2xl sm:text-2xl"
                        />
                      ))}
                    </div>

                    <p className="text-center text-xs leading-relaxed text-zinc-700">
                      {otpChallenge.delivery === "email"
                        ? "Check your HAU Outlook inbox (and Junk folder) for your code."
                        : "Dev mode: add BREVO_API_KEY in .env.local to email Outlook directly. Copy the code from your Next.js server terminal for now."}
                    </p>

                    {authError && (
                      <p
                        role="alert"
                        className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700"
                      >
                        {authError}
                      </p>
                    )}

                    <div className="space-y-3">
                      <motion.button
                        type="submit"
                        disabled={isVerifyingOtp || combinedOtp.length < 6}
                        aria-busy={isVerifyingOtp}
                        whileTap={{ scale: 0.985 }}
                        className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#7B1113] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#5E0C0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <KeyRound className="h-4 w-4" strokeWidth={1.5} />
                        <span>
                          {isVerifyingOtp
                            ? "Verifying..."
                            : "Verify and sign in"}
                        </span>
                      </motion.button>

                      <div className="flex justify-center">
                        <button
                          type="button"
                          disabled={isSendingOtp || isVerifyingOtp}
                          aria-busy={isSendingOtp}
                          onClick={handleResendOtp}
                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-zinc-700 transition hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                        >
                          <RotateCw
                            className={cn(
                              "h-3.5 w-3.5",
                              isSendingOtp && "animate-spin"
                            )}
                            strokeWidth={1.5}
                          />
                          <span>
                            {isSendingOtp
                              ? "Sending new code..."
                              : "Resend code"}
                          </span>
                        </button>
                      </div>
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <p className="text-center text-xs font-medium text-zinc-700">
            For verified Holy Angel University students only
          </p>
        </motion.div>
      </main>
    </div>
  );
}
