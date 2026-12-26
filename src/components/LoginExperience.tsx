"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Download,
  Globe,
  KeyRound,
  Mail,
  RotateCw,
  Share,
  X,
} from "lucide-react";
import { LoginFluidCanvas } from "@/components/LoginFluidCanvas";
import {
  getPwaInstallSnapshot,
  getServerPwaInstallSnapshot,
  initPwaInstallCapture,
  promptNativePwaInstall,
  subscribePwaInstall,
} from "@/lib/pwaInstall";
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
  const verifyingOtpRef = useRef(false);

  const pwaState = useSyncExternalStore(
    subscribePwaInstall,
    getPwaInstallSnapshot,
    getServerPwaInstallSnapshot
  );
  const [installModalOpen, setInstallModalOpen] = useState(false);
  const [pendingEmailForAuth, setPendingEmailForAuth] = useState<string | null>(
    null
  );
  const [hasContinuedInBrowser, setHasContinuedInBrowser] = useState(false);
  const [isInstallingPwa, setIsInstallingPwa] = useState(false);
  const [showManualInstallGuide, setShowManualInstallGuide] = useState(false);

  useEffect(() => {
    initPwaInstallCapture();
  }, []);

  useEffect(() => {
    if (!installModalOpen) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        setInstallModalOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [installModalOpen]);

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

    if (!pwaState.installed && !hasContinuedInBrowser) {
      setPendingEmailForAuth(normalized);
      setShowManualInstallGuide(false);
      setInstallModalOpen(true);
      return;
    }

    await requestOtpForEmail(normalized);
  }

  async function handleInstallChoice() {
    if (isInstallingPwa) return;
    playAsmrSfx("click");
    const targetEmail = (pendingEmailForAuth ?? email).trim().toLowerCase();

    if (!pwaState.canNativeInstall) {
      setShowManualInstallGuide(true);
      return;
    }

    setIsInstallingPwa(true);
    try {
      const outcome = await promptNativePwaInstall();
      if (outcome === "accepted") {
        setInstallModalOpen(false);
        setShowManualInstallGuide(false);
        if (isValidHauEmail(targetEmail)) {
          await requestOtpForEmail(targetEmail);
        }
      } else if (outcome === "unavailable") {
        setShowManualInstallGuide(true);
      }
    } finally {
      setIsInstallingPwa(false);
    }
  }

  async function handleContinueInBrowser() {
    playAsmrSfx("tap");
    const targetEmail = (pendingEmailForAuth ?? email).trim().toLowerCase();
    setHasContinuedInBrowser(true);
    setInstallModalOpen(false);
    setShowManualInstallGuide(false);
    if (isValidHauEmail(targetEmail)) {
      await requestOtpForEmail(targetEmail);
    }
  }

  async function handleResendOtp() {
    if (!otpChallenge || isSendingOtp || isVerifyingOtp) return;
    playAsmrSfx("tap");
    await requestOtpForEmail(otpChallenge.email);
  }

  async function verifySixDigitCode(codeToVerify: string) {
    if (!otpChallenge || isVerifyingOtp || verifyingOtpRef.current) return;

    if (!/^\d{6}$/.test(codeToVerify)) {
      playAsmrSfx("tap");
      setAuthError("Enter all 6 digits from your verification code.");
      return;
    }

    verifyingOtpRef.current = true;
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
        verifyingOtpRef.current = false;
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
      verifyingOtpRef.current = false;
      setIsVerifyingOtp(false);
    }
  }

  function handleDigitChange(index: number, rawValue: string) {
    if (isVerifyingOtp || verifyingOtpRef.current) return;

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
      const focusIdx = Math.min(5, Math.max(0, pasted.length - 1));
      otpInputRefs.current[focusIdx]?.focus();
      if (pasted.length === 6) {
        void verifySixDigitCode(next.join(""));
      }
      return;
    }

    const next = [...otpDigits];
    next[index] = cleaned;
    setOtpDigits(next);

    const nextCode = next.join("");
    if (/^\d{6}$/.test(nextCode)) {
      void verifySixDigitCode(nextCode);
      return;
    }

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
    if (isVerifyingOtp || verifyingOtpRef.current) return;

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

    const focusIdx = Math.min(5, pastedDigits.length - 1);
    otpInputRefs.current[focusIdx]?.focus();

    if (pastedDigits.length === 6) {
      void verifySixDigitCode(pastedDigits);
    }
  }

  const combinedOtp = otpDigits.join("");
  const prefersReducedMotion = useReducedMotion();

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-white text-[#0F0F13]">
      <LoginFluidCanvas />

      {/* Clean Top Bar with Campus Logo */}
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5 sm:px-8">
        <div className="flex items-center gap-3">
          <Image
            src="/logo/holyangel_logo.svg"
            alt="Holy Angel University"
            width={44}
            height={44}
            priority
            unoptimized
            className="h-11 w-11 shrink-0 object-contain"
          />
          <div>
            <span className="block text-sm font-bold tracking-tight text-[#0F0F13]">
              HAUmeyt
            </span>
            <span className="block text-xs text-zinc-600">
              Holy Angel University
            </span>
          </div>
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
          <div className="space-y-2 text-center sm:text-left">
            <h1 className="text-2xl font-semibold tracking-tight text-[#0F0F13] sm:text-3xl">
              Welcome to HAUmeyt.
            </h1>
            <p className="text-sm leading-relaxed text-zinc-600">
              Use your{" "}
              <span className="font-medium text-zinc-900">
                @student.hau.edu.ph
              </span>{" "}
              email to get a verification code in Outlook.
            </p>
          </div>

          {/* Auth Card */}
          <div className="overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-sm sm:p-7">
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
                    className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#0F0F13] px-5 py-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-60"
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
                          readOnly={isVerifyingOtp}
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
                        className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#0F0F13] px-5 py-3.5 text-sm font-medium text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-50"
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

          <p className="text-center text-xs text-zinc-600">
            For verified Holy Angel University students only
          </p>
        </motion.div>
      </main>

      {/* Install HAUmeyt / Continue in Browser Modal */}
      <AnimatePresence>
        {installModalOpen && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setInstallModalOpen(false)}
            className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="install-haumeyt-modal-title"
              initial={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 0, scale: 0.96, y: 14 }
              }
              animate={
                prefersReducedMotion
                  ? { opacity: 1 }
                  : { opacity: 1, scale: 1, y: 0 }
              }
              exit={
                prefersReducedMotion
                  ? { opacity: 0 }
                  : { opacity: 0, scale: 0.96, y: 10 }
              }
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(event) => event.stopPropagation()}
              className="relative w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xl"
            >
              <button
                type="button"
                onClick={() => setInstallModalOpen(false)}
                aria-label="Close install prompt"
                className="absolute top-3.5 right-3.5 flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
              >
                <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
              </button>

              <Image
                src="/logo/holyangel_logo.svg"
                alt="Holy Angel University"
                width={56}
                height={56}
                unoptimized
                className="mx-auto h-14 w-14 object-contain"
              />

              <h2
                id="install-haumeyt-modal-title"
                className="mt-4 text-lg font-bold tracking-tight text-[#0F0F13]"
              >
                Install HAUmeyt
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">
                Add HAUmeyt to your home screen for faster campus access, or
                continue right here in your browser.
              </p>

              {showManualInstallGuide && (
                <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-left text-xs leading-relaxed text-zinc-800">
                  {pwaState.isIos ? (
                    <ol className="space-y-1.5">
                      <li className="flex items-center gap-1.5">
                        <span className="font-semibold text-zinc-950">1.</span>
                        <span>Tap the</span>
                        <Share
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0 text-[#7B1113]"
                          strokeWidth={1.5}
                        />
                        <span className="font-semibold text-zinc-950">
                          Share
                        </span>
                        <span>button in Safari.</span>
                      </li>
                      <li>
                        <span className="font-semibold text-zinc-950">2.</span>{" "}
                        Choose{" "}
                        <span className="font-semibold text-zinc-950">
                          Add to Home Screen
                        </span>
                        .
                      </li>
                    </ol>
                  ) : (
                    <p>
                      Open your browser menu and select{" "}
                      <span className="font-semibold text-zinc-950">
                        Install app
                      </span>{" "}
                      or{" "}
                      <span className="font-semibold text-zinc-950">
                        Add to Home Screen
                      </span>
                      .
                    </p>
                  )}
                </div>
              )}

              <div className="mt-5 space-y-2.5">
                <button
                  type="button"
                  disabled={isInstallingPwa}
                  aria-busy={isInstallingPwa}
                  onClick={() => {
                    void handleInstallChoice();
                  }}
                  className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#7B1113] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#610d0f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <Download
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={1.5}
                  />
                  <span>
                    {isInstallingPwa ? "Opening installer..." : "Install HAUmeyt"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    void handleContinueInBrowser();
                  }}
                  className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl border border-zinc-300 bg-white px-5 py-3 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <Globe
                    aria-hidden="true"
                    className="h-4 w-4 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <span>Continue in browser</span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
