"use client";

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  CreditCard,
  GraduationCap,
  Loader2,
  Plus,
  ShieldCheck,
  UserCheck,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from "lucide-react";
import { SearchInputWithDissolve } from "@/components/SearchInputWithDissolve";
import {
  DEFAULT_AVATARS,
  HAU_COLLEGES,
  HAU_COURSES,
  INTEREST_OPTIONS,
  type InterestOption,
} from "@/lib/constants";
import {
  cn,
  formatEmailToHandle,
  getStoredProfile,
  getStoredSession,
  isValidHauEmail,
  playAsmrSfx,
  saveStoredProfile,
  saveStoredSession,
  subscribeStoredProfile,
  subscribeStoredSession,
} from "@/lib/utils";
import { AvatarGallery } from "@/components/AvatarGallery";
import { ConfettiCanvas } from "@/components/ConfettiCanvas";
import type { HauCollege, UserProfile } from "@/types";

type StepNumber = 1 | 2 | 3 | 4 | 5 | 6;

const STEP_LABELS: Array<{ step: StepNumber; title: string }> = [
  { step: 1, title: "Identity" },
  { step: 2, title: "Academic" },
  { step: 3, title: "Avatar" },
  { step: 4, title: "Interests" },
  { step: 5, title: "RFID ID" },
  { step: 6, title: "Congrats" },
];

const PLACEHOLDER_RFID_TAG = "hau-2026-0418";

interface WebNdefRecord {
  recordType: string;
  data?: DataView;
}

interface WebNdefReadingEvent {
  serialNumber: string;
  message: {
    records: WebNdefRecord[];
  };
}

interface WebNdefReader {
  scan: (options?: { signal?: AbortSignal }) => Promise<void>;
  addEventListener: (
    type: "reading" | "readingerror",
    listener: (event: WebNdefReadingEvent) => void
  ) => void;
  removeEventListener?: (
    type: "reading" | "readingerror",
    listener: (event: WebNdefReadingEvent) => void
  ) => void;
}

interface WindowWithNdef extends Window {
  NDEFReader?: new () => WebNdefReader;
}

function readNfcSupported(): boolean {
  if (typeof window === "undefined") return false;
  return "NDEFReader" in window;
}

function subscribeNoop(): () => void {
  return () => {};
}

function decodeNdefTextRecord(records: WebNdefRecord[]): string {
  for (const record of records) {
    if (record.recordType === "text" && record.data) {
      try {
        return new TextDecoder().decode(record.data).trim();
      } catch {
        return "";
      }
    }
  }
  return "";
}

type VibeCategory =
  | "All"
  | "Sports & Gym"
  | "Food & Drinks"
  | "Campus Life"
  | "Culture & Hobbies";

const VIBE_CATEGORIES: VibeCategory[] = [
  "All",
  "Sports & Gym",
  "Food & Drinks",
  "Campus Life",
  "Culture & Hobbies",
];

interface FormOverrides {
  firstName?: string;
  lastName?: string;
  age?: string;
  email?: string;
  course?: string;
  avatarUrl?: string;
  interests?: string[];
  rfidTagId?: string;
}

const stepSlideVariants = {
  enter: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? 28 : -28,
  }),
  center: {
    opacity: 1,
    x: 0,
  },
  exit: (direction: number) => ({
    opacity: 0,
    x: direction >= 0 ? -28 : 28,
  }),
};

export function OnboardingExperience() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const storedSession = useSyncExternalStore(
    subscribeStoredSession,
    getStoredSession,
    () => null
  );
  const sessionEmail = storedSession?.verified ? storedSession.email : null;

  const [step, setStep] = useState<StepNumber>(1);
  const [direction, setDirection] = useState<number>(1);
  const [sfxEnabled, setSfxEnabled] = useState<boolean>(true);
  const [confettiBurstKey, setConfettiBurstKey] = useState<number>(0);
  const [isSavingProfile, setIsSavingProfile] = useState<boolean>(false);

  const [overrides, setOverrides] = useState<FormOverrides>({});
  const [stepError, setStepError] = useState<string | null>(null);

  // Real server-verified HAU email state for Step 1
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [otpRequestedFor, setOtpRequestedFor] = useState<{
    email: string;
    delivery: "email" | "dev-console";
  } | null>(null);
  const [otpCodeInput, setOtpCodeInput] = useState("");
  const [otpBusy, setOtpBusy] = useState<"idle" | "sending" | "verifying">(
    "idle"
  );
  const [otpFeedback, setOtpFeedback] = useState<string | null>(null);
  const verifyingStepOtpRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    async function syncServerSession() {
      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as {
          ok?: boolean;
          authenticated?: boolean;
          session?: {
            email: string;
            verified: boolean;
            method?: "email-otp";
            authenticatorCode: string;
            loggedInAt: string;
            name?: string;
          } | null;
        };
        if (
          !cancelled &&
          data.ok &&
          data.authenticated &&
          data.session &&
          isValidHauEmail(data.session.email)
        ) {
          saveStoredSession(data.session);
          setVerifiedEmail(data.session.email);
        }
      } catch {
        // Ignore network errors safely.
      }
    }
    void syncServerSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // Step 4 Interests Board state
  const [activeCategory, setActiveCategory] = useState<VibeCategory>("All");
  const [vibeSearch, setVibeSearch] = useState("");
  const [customVibeInput, setCustomVibeInput] = useState("");

  // Step 5 RFID ID Setup state
  const nfcSupported = useSyncExternalStore(
    subscribeNoop,
    readNfcSupported,
    () => false
  );
  const [nfcStatus, setNfcStatus] = useState<"idle" | "scanning" | "linking">(
    "idle"
  );
  const [nfcError, setNfcError] = useState<string | null>(null);
  const [manualRfidInput, setManualRfidInput] = useState("");
  const [showManualInput, setShowManualInput] = useState(false);
  const nfcAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      nfcAbortRef.current?.abort();
      nfcAbortRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!nfcError) return;
    const timer = window.setTimeout(() => setNfcError(null), 4500);
    return () => window.clearTimeout(timer);
  }, [nfcError]);

  // Derived form values (zero hydration mismatch, zero synchronous setState in useEffect)
  const activeVerifiedEmail = (verifiedEmail ?? sessionEmail ?? "").trim().toLowerCase();
  const matchingStoredProfile = useMemo(() => {
    if (!storedProfile) return null;
    if (!activeVerifiedEmail) return storedProfile;
    return storedProfile.email.trim().toLowerCase() === activeVerifiedEmail
      ? storedProfile
      : null;
  }, [storedProfile, activeVerifiedEmail]);

  const firstName = overrides.firstName ?? matchingStoredProfile?.firstName ?? "";
  const lastName = overrides.lastName ?? matchingStoredProfile?.lastName ?? "";
  const age =
    overrides.age ??
    (matchingStoredProfile?.age ? String(matchingStoredProfile.age) : "");
  const email =
    overrides.email ??
    verifiedEmail ??
    sessionEmail ??
    matchingStoredProfile?.email ??
    "";
  const course =
    overrides.course ?? matchingStoredProfile?.course ?? HAU_COURSES[0].label;
  const avatarUrl =
    overrides.avatarUrl ??
    matchingStoredProfile?.avatarUrl ??
    DEFAULT_AVATARS[0].url;
  const interests = useMemo(
    () => overrides.interests ?? matchingStoredProfile?.interests ?? [],
    [overrides.interests, matchingStoredProfile?.interests]
  );
  const rawRfid = overrides.rfidTagId ?? matchingStoredProfile?.rfidTagId ?? "";
  const linkedRfid =
    rawRfid && rawRfid.trim().toLowerCase() !== PLACEHOLDER_RFID_TAG
      ? rawRfid.trim()
      : "";

  const resolvedCourseOption = useMemo(
    () => HAU_COURSES.find((c) => c.label === course) ?? HAU_COURSES[0],
    [course]
  );
  const resolvedCollege: HauCollege = resolvedCourseOption.college;
  const collegeMeta = useMemo(
    () =>
      HAU_COLLEGES.find((col) => col.code === resolvedCollege) ??
      HAU_COLLEGES[0],
    [resolvedCollege]
  );

  const customInterests = useMemo(
    () =>
      interests.filter(
        (label) =>
          !INTEREST_OPTIONS.some(
            (opt) => opt.label.toLowerCase() === label.toLowerCase()
          )
      ),
    [interests]
  );

  const boardInterests = useMemo(() => {
    const query = vibeSearch.trim().toLowerCase();

    const baseItems: Array<Pick<InterestOption, "id" | "label" | "size">> =
      INTEREST_OPTIONS.filter((opt) => {
        const categoryMatch =
          activeCategory === "All" || opt.category === activeCategory;
        const queryMatch =
          !query ||
          opt.label.toLowerCase().includes(query) ||
          opt.category.toLowerCase().includes(query);
        return categoryMatch && queryMatch;
      }).map((opt) => ({
        id: opt.id,
        label: opt.label,
        size: opt.size,
      }));

    const customItems: Array<Pick<InterestOption, "id" | "label" | "size">> =
      customInterests
        .filter((label) => {
          if (activeCategory !== "All") return false;
          if (!query) return true;
          return label.toLowerCase().includes(query);
        })
        .map((label) => ({
          id: `custom-${label.toLowerCase().replace(/\s+/g, "-")}`,
          label,
          size: "md" as const,
        }));

    return [...baseItems, ...customItems];
  }, [activeCategory, vibeSearch, customInterests]);

  const generatedEmail = useMemo(() => {
    const trimmed = email.trim().toLowerCase();
    if (trimmed) return trimmed;
    const cleanFirst = firstName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const cleanLast = lastName
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const local =
      cleanFirst && cleanLast
        ? `${cleanFirst[0]}${cleanLast}`
        : cleanFirst || "angelite";
    return `${local}@student.hau.edu.ph`;
  }, [email, firstName, lastName]);

  const generatedHandle = useMemo(
    () => formatEmailToHandle(generatedEmail),
    [generatedEmail]
  );

  function validateStep(targetStep: StepNumber): boolean {
    if (targetStep === 1) {
      if (!firstName.trim() || !lastName.trim()) {
        setStepError("Please enter both your first name and last name.");
        return false;
      }
      const parsedAge = Number(age);
      if (!Number.isInteger(parsedAge) || parsedAge < 15 || parsedAge > 99) {
        setStepError("Please enter a valid student age between 15 and 99.");
        return false;
      }
      if (!isValidHauEmail(email.trim())) {
        setStepError(
          "Please enter your verified @student.hau.edu.ph email."
        );
        return false;
      }
      const normalizedEmail = email.trim().toLowerCase();
      if (!verifiedEmail || verifiedEmail.toLowerCase() !== normalizedEmail) {
        setStepError(
          "Verify your @student.hau.edu.ph email with the code from Outlook before continuing."
        );
        return false;
      }
    }

    if (targetStep === 4 && interests.length === 0) {
      setStepError("Pick at least one interest to continue.");
      return false;
    }

    setStepError(null);
    return true;
  }

  function triggerCongratsCelebration() {
    setConfettiBurstKey((prev) => prev + 1);
    playAsmrSfx("congrats", sfxEnabled);
  }

  function cancelOnboardingNfcScan() {
    nfcAbortRef.current?.abort();
    nfcAbortRef.current = null;
    setNfcStatus((prev) => (prev === "scanning" ? "idle" : prev));
  }

  function goToStep(nextStep: StepNumber, viaPill = false) {
    if (nextStep > step && !validateStep(step)) {
      playAsmrSfx("tap", sfxEnabled);
      return;
    }

    if (step === 5 && nextStep !== 5) {
      cancelOnboardingNfcScan();
    }

    setDirection(nextStep >= step ? 1 : -1);
    setStepError(null);
    setNfcError(null);

    if (nextStep === 6) {
      triggerCongratsCelebration();
    } else {
      playAsmrSfx(viaPill ? "tap" : "swipe", sfxEnabled);
    }

    setStep(nextStep);
  }

  function handleNext() {
    if (step >= 6) return;
    if (step < 5) {
      playAsmrSfx("click", sfxEnabled);
    }
    goToStep((step + 1) as StepNumber);
  }

  function handleSkipRfid() {
    cancelOnboardingNfcScan();
    setNfcError(null);
    playAsmrSfx("click", sfxEnabled);
    goToStep(6);
  }

  async function linkRfidSerial(rawSerial: string): Promise<boolean> {
    const cleaned = rawSerial.trim();
    if (cleaned.length < 4) {
      setNfcError("Enter or tap a valid HAU RFID serial number.");
      return false;
    }

    setNfcError(null);
    setNfcStatus("linking");

    try {
      const res = await fetch("/api/tap-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serialNumber: cleaned }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        profile?: UserProfile;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.profile) {
        setNfcError(data.error ?? "Unable to link that HAU RFID card.");
        setNfcStatus("idle");
        return false;
      }

      const confirmedTag = data.profile.rfidTagId ?? cleaned;
      setOverrides((prev) => ({ ...prev, rfidTagId: confirmedTag }));
      if (matchingStoredProfile) {
        saveStoredProfile(data.profile);
      }
      setManualRfidInput("");
      setShowManualInput(false);
      setNfcStatus("idle");
      playAsmrSfx("congrats", sfxEnabled);
      return true;
    } catch {
      setNfcError("Network error while linking your HAU RFID card.");
      setNfcStatus("idle");
      return false;
    }
  }

  async function startOnboardingNfcScan() {
    const win = window as WindowWithNdef;
    if (!nfcSupported || !win.NDEFReader) {
      setShowManualInput(true);
      setNfcError(
        "Web NFC is not supported on this browser. You can enter your RFID serial or tap with an NFC-enabled Android phone later."
      );
      return;
    }

    cancelOnboardingNfcScan();
    const controller = new AbortController();
    nfcAbortRef.current = controller;
    setNfcError(null);
    setNfcStatus("scanning");
    playAsmrSfx("tap", sfxEnabled);

    try {
      const reader = new win.NDEFReader();

      const cleanupListeners = () => {
        reader.removeEventListener?.("reading", onReading);
        reader.removeEventListener?.("readingerror", onReadingError);
      };

      const onReading = (event: WebNdefReadingEvent) => {
        if (nfcAbortRef.current !== controller) return;
        cleanupListeners();
        nfcAbortRef.current = null;
        controller.abort();

        const serial =
          event.serialNumber?.trim() ||
          decodeNdefTextRecord(event.message?.records ?? []);
        if (!serial) {
          setNfcStatus("idle");
          setNfcError(
            "Could not read a serial number from that card. Try holding it steady against your phone."
          );
          return;
        }
        void linkRfidSerial(serial);
      };

      const onReadingError = () => {
        if (nfcAbortRef.current !== controller) return;
        cleanupListeners();
        nfcAbortRef.current = null;
        setNfcStatus("idle");
        setNfcError(
          "Could not read that NFC card. Hold your HAU ID steady and try again."
        );
      };

      controller.signal.addEventListener("abort", cleanupListeners, {
        once: true,
      });

      reader.addEventListener("reading", onReading);
      reader.addEventListener("readingerror", onReadingError);

      await reader.scan({ signal: controller.signal });
    } catch (err) {
      if (nfcAbortRef.current !== controller) return;
      nfcAbortRef.current = null;
      if (err instanceof DOMException && err.name === "AbortError") {
        setNfcStatus("idle");
        return;
      }
      setNfcStatus("idle");
      setNfcError(
        err instanceof DOMException && err.name === "NotAllowedError"
          ? "NFC permission was denied. Allow NFC access or tap Set up later."
          : "Unable to start NFC scan on this device. You can link it later in Tap ID."
      );
    }
  }

  function handleBack() {
    if (step <= 1) return;
    playAsmrSfx("click", sfxEnabled);
    goToStep((step - 1) as StepNumber);
  }

  function toggleInterest(label: string) {
    playAsmrSfx("select", sfxEnabled);
    setStepError(null);

    const exists = interests.includes(label);
    const nextInterests = exists
      ? interests.filter((item) => item !== label)
      : [...interests, label];

    setOverrides((prev) => ({ ...prev, interests: nextInterests }));
  }

  function handleAddCustomVibe(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleaned = customVibeInput.trim().slice(0, 24);
    if (!cleaned) return;

    const alreadyExists = interests.some(
      (item) => item.toLowerCase() === cleaned.toLowerCase()
    );
    if (!alreadyExists) {
      playAsmrSfx("select", sfxEnabled);
      setOverrides((prev) => ({
        ...prev,
        interests: [...interests, cleaned],
      }));
    } else {
      playAsmrSfx("tap", sfxEnabled);
    }

    setStepError(null);
    setCustomVibeInput("");
  }

  async function handleSendStepOtp() {
    const normalized = email.trim().toLowerCase();
    if (!isValidHauEmail(normalized)) {
      playAsmrSfx("tap", sfxEnabled);
      setStepError("Enter a valid @student.hau.edu.ph email first.");
      return;
    }

    setStepError(null);
    setOtpFeedback(null);
    setOtpBusy("sending");
    playAsmrSfx("click", sfxEnabled);

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "send-otp", email: normalized }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        delivery?: "email" | "dev-console";
        message?: string;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        setStepError(data.error ?? "Unable to send verification code.");
        return;
      }
      playAsmrSfx("swipe", sfxEnabled);
      setOtpRequestedFor({
        email: normalized,
        delivery: data.delivery ?? "dev-console",
      });
      setOtpCodeInput("");
      setOtpFeedback(
        data.delivery === "email"
          ? `Verification code sent to ${normalized}.`
          : "Dev mode: check your Next.js server terminal for the code."
      );
    } catch {
      setStepError("Network error while sending verification code.");
    } finally {
      setOtpBusy("idle");
    }
  }

  async function handleVerifyStepOtp(codeOverride?: string) {
    if (verifyingStepOtpRef.current || otpBusy === "verifying") return;

    const normalized = email.trim().toLowerCase();
    const cleanedCode = (
      typeof codeOverride === "string" ? codeOverride : otpCodeInput
    ).trim();
    if (!/^\d{6}$/.test(cleanedCode)) {
      playAsmrSfx("tap", sfxEnabled);
      setStepError("Enter the 6 digit verification code.");
      return;
    }

    verifyingStepOtpRef.current = true;
    setStepError(null);
    setOtpBusy("verifying");
    playAsmrSfx("click", sfxEnabled);

    try {
      const res = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify-otp",
          email: normalized,
          code: cleanedCode,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        verified?: boolean;
        email?: string;
        verifiedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.verified) {
        setStepError(data.error ?? "Incorrect or expired verification code.");
        return;
      }

      const confirmedEmail = data.email ?? normalized;
      saveStoredSession({
        email: confirmedEmail,
        verified: true,
        method: "email-otp",
        authenticatorCode: "OTP",
        loggedInAt: data.verifiedAt ?? new Date().toISOString(),
      });
      setVerifiedEmail(confirmedEmail);
      setOtpRequestedFor(null);
      setOtpFeedback("Email verified.");
      playAsmrSfx("select", sfxEnabled);
    } catch {
      setStepError("Network error while verifying code.");
    } finally {
      verifyingStepOtpRef.current = false;
      setOtpBusy("idle");
    }
  }

  async function handleCompleteOnboarding() {
    if (isSavingProfile) return;
    playAsmrSfx("click", sfxEnabled);
    setIsSavingProfile(true);

    const cleanFirst = firstName.trim() || "Angelite";
    const cleanLast = lastName.trim() || "Student";
    const numericAge = Number(age) || 19;

    const finalProfile: UserProfile = {
      id:
        matchingStoredProfile?.id ??
        `user-${generatedHandle.replace("@", "") || "angelite"}`,
      email: generatedEmail,
      firstName: cleanFirst,
      lastName: cleanLast,
      handle: generatedHandle,
      age: numericAge,
      course: resolvedCourseOption.label,
      college: resolvedCollege,
      avatarUrl,
      bio:
        matchingStoredProfile?.bio ??
        `${resolvedCollege} • ${resolvedCourseOption.label} Angelite`,
      interests: interests.length > 0 ? interests : ["Outdoors", "Matcha"],
      connectedMusicProviders:
        matchingStoredProfile?.connectedMusicProviders ?? [],
      topTracks: matchingStoredProfile?.topTracks ?? [],
      verifiedHau: Boolean(verifiedEmail),
      rfidTagId: linkedRfid || undefined,
      createdAt: matchingStoredProfile?.createdAt ?? new Date().toISOString(),
    };

    let savedProfile = finalProfile;
    try {
      const response = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(finalProfile),
      });
      if (response.ok) {
        const data = (await response.json()) as {
          ok?: boolean;
          profile?: UserProfile;
        };
        if (data.ok && data.profile) {
          savedProfile = data.profile;
        }
      }
    } catch {
      // Keep local profile cleanly if network is unavailable.
    }

    saveStoredProfile(savedProfile);
    playAsmrSfx("swipe", sfxEnabled);
    router.push("/");
  }

  return (
    <div className="relative flex min-h-dvh flex-col bg-[#F7F6F3] editorial-grid-bg text-[#0F0F13]">
      <ConfettiCanvas
        active={step === 6 && !prefersReducedMotion}
        burstKey={confettiBurstKey}
      />

      {/* Spacious 2-Column Editorial Top Header */}
      <header className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-4 sm:gap-4 sm:px-10 sm:py-8">
        <Link
          href={sessionEmail ? "/" : "/login"}
          onClick={() => playAsmrSfx("tap", sfxEnabled)}
          className="inline-flex min-h-[44px] items-center gap-2.5 rounded-2xl pr-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:gap-3"
        >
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
            <p className="text-base font-bold tracking-tight text-[#0F0F13]">
              HAUmeyt
            </p>
            <p className="text-xs text-zinc-600">
              Holy Angel University
            </p>
          </div>
        </Link>

        {/* ASMR Audio Mute / Unmute Toggle (WCAG 2.2 AA >= 44px target & contrast) */}
        <button
          type="button"
          aria-pressed={sfxEnabled}
          aria-label={sfxEnabled ? "Mute ASMR Audio" : "Unmute ASMR Audio"}
          onClick={() => {
            const next = !sfxEnabled;
            setSfxEnabled(next);
            if (next) {
              playAsmrSfx("tap", true);
            }
          }}
          className={cn(
            "inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border px-3 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-4 sm:py-2.5",
            sfxEnabled
              ? "border-zinc-900 bg-white text-[#0F0F13] shadow-2xs hover:bg-zinc-50"
              : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
          )}
        >
          {sfxEnabled ? (
            <Volume2 className="h-4 w-4 text-[#7B1113]" strokeWidth={1.5} />
          ) : (
            <VolumeX className="h-4 w-4 text-zinc-700" strokeWidth={1.5} />
          )}
          <span>ASMR {sfxEnabled ? "On" : "Muted"}</span>
        </button>
      </header>

      {/* Main Content Stage */}
      <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 pt-1 pb-10 sm:px-8 sm:pt-2 sm:pb-16">
        {/* Open, Breathing Stepper Above the Card (Zero Cramped Pills) */}
        <nav aria-label="Onboarding progress" className="mb-5 w-full sm:mb-8">
          <div className="flex items-center justify-between gap-4">
            <span className="text-xs font-semibold tracking-wide text-zinc-700 tabular-nums">
              Step {step} of 6
            </span>
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={`header-step-title-${step}`}
                initial={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }
                }
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }
                }
                transition={{
                  duration: prefersReducedMotion ? 0.12 : 0.2,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="text-xs font-semibold text-[#0F0F13]"
              >
                {STEP_LABELS.find((item) => item.step === step)?.title}
              </motion.span>
            </AnimatePresence>
          </div>

          <div
            role="progressbar"
            aria-label="Onboarding completion"
            aria-valuenow={step}
            aria-valuemin={1}
            aria-valuemax={6}
            className="mt-3 mb-5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-200"
          >
            <motion.div
              className="h-full rounded-full bg-[#7B1113]"
              initial={false}
              animate={{ width: `${(step / 6) * 100}%` }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            />
          </div>

          <ol className="flex items-center justify-between gap-1 sm:gap-2">
            {STEP_LABELS.map((item) => {
              const active = step === item.step;
              const completed = step > item.step;
              const interactive = item.step <= step;

              return (
                <motion.li
                  key={item.step}
                  layout={!prefersReducedMotion}
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="shrink-0"
                >
                  <button
                    type="button"
                    aria-current={active ? "step" : undefined}
                    aria-label={`Step ${item.step}: ${item.title}`}
                    title={item.title}
                    disabled={!interactive}
                    onClick={() => {
                      if (interactive) {
                        goToStep(item.step, true);
                      }
                    }}
                    className={cn(
                      "relative inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-xl px-1 py-1.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:min-w-[44px]",
                      interactive
                        ? "cursor-pointer"
                        : "disabled:cursor-not-allowed"
                    )}
                  >
                    <motion.span
                      animate={
                        prefersReducedMotion
                          ? undefined
                          : { scale: active ? 1.05 : 1 }
                      }
                      transition={{
                        type: "spring",
                        stiffness: 460,
                        damping: 26,
                      }}
                      className={cn(
                        "relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border text-xs font-semibold transition-colors",
                        active
                          ? "border-[#0F0F13] bg-[#0F0F13] text-white"
                          : completed
                            ? "border-[#7B1113] bg-[#7B1113] text-white"
                            : "border-zinc-400 bg-white text-zinc-700"
                      )}
                    >
                      {completed ? (
                        <Check
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                          strokeWidth={2}
                        />
                      ) : (
                        item.step
                      )}
                    </motion.span>
                    <AnimatePresence initial={false}>
                      {active && (
                        <motion.span
                          key={`step-label-${item.step}`}
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, width: 0, x: -6 }
                          }
                          animate={
                            prefersReducedMotion
                              ? { opacity: 1 }
                              : { opacity: 1, width: "auto", x: 0 }
                          }
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, width: 0, x: -4 }
                          }
                          transition={{
                            duration: prefersReducedMotion ? 0.14 : 0.28,
                            ease: [0.22, 1, 0.36, 1],
                          }}
                          className="relative z-10 overflow-hidden whitespace-nowrap"
                        >
                          <span className="inline-block pr-1 pl-2 text-xs font-semibold text-[#0F0F13] sm:text-[13px]">
                            {item.title}
                          </span>
                        </motion.span>
                      )}
                    </AnimatePresence>
                  </button>
                </motion.li>
              );
            })}
          </ol>
        </nav>

        <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white p-5 shadow-sm sm:rounded-3xl sm:p-10">
          <AnimatePresence mode="wait" custom={direction}>
            {step === 1 && (
              <motion.section
                key="step-1"
                custom={direction}
                variants={stepSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-7"
              >
                <div className="space-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-[#0F0F13] sm:text-[26px]">
                    Tell campus who you are.
                  </h1>
                  <p className="text-sm leading-relaxed text-zinc-600">
                    Just the basics to get your profile set up.
                  </p>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:gap-6">
                  <div className="space-y-2">
                    <label
                      htmlFor="onb-first-name"
                      className="block text-sm font-medium text-zinc-800"
                    >
                      First Name
                    </label>
                    <input
                      id="onb-first-name"
                      type="text"
                      value={firstName}
                      onChange={(e) => {
                        playAsmrSfx("type", sfxEnabled);
                        setStepError(null);
                        setOverrides((prev) => ({
                          ...prev,
                          firstName: e.target.value,
                        }));
                      }}
                      placeholder="Joshua"
                      className="min-h-[48px] w-full rounded-2xl border border-zinc-300 bg-[#FAFAFB] px-4 py-3 text-base text-[#0F0F13] outline-none transition placeholder:text-zinc-500 focus:border-zinc-950 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:py-3.5 sm:text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <label
                      htmlFor="onb-last-name"
                      className="block text-sm font-medium text-zinc-800"
                    >
                      Last Name
                    </label>
                    <input
                      id="onb-last-name"
                      type="text"
                      value={lastName}
                      onChange={(e) => {
                        playAsmrSfx("type", sfxEnabled);
                        setStepError(null);
                        setOverrides((prev) => ({
                          ...prev,
                          lastName: e.target.value,
                        }));
                      }}
                      placeholder="Halili"
                      className="min-h-[48px] w-full rounded-2xl border border-zinc-300 bg-[#FAFAFB] px-4 py-3 text-base text-[#0F0F13] outline-none transition placeholder:text-zinc-500 focus:border-zinc-950 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:py-3.5 sm:text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-5 sm:grid-cols-3 sm:gap-6">
                  <div className="space-y-2">
                    <label
                      htmlFor="onb-age"
                      className="block text-sm font-medium text-zinc-800"
                    >
                      Age
                    </label>
                    <input
                      id="onb-age"
                      type="number"
                      min={15}
                      max={99}
                      value={age}
                      onChange={(e) => {
                        playAsmrSfx("type", sfxEnabled);
                        setStepError(null);
                        setOverrides((prev) => ({
                          ...prev,
                          age: e.target.value,
                        }));
                      }}
                      placeholder="20"
                      className="min-h-[48px] w-full rounded-2xl border border-zinc-300 bg-[#FAFAFB] px-4 py-3 text-base text-[#0F0F13] outline-none transition placeholder:text-zinc-500 focus:border-zinc-950 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:py-3.5 sm:text-sm"
                    />
                  </div>

                  <div className="space-y-2 sm:col-span-2">
                    <label
                      htmlFor="onb-email"
                      className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-zinc-800"
                    >
                      <span>HAU Student Email</span>
                      <span
                        className={cn(
                          "text-xs font-medium",
                          verifiedEmail &&
                            verifiedEmail.toLowerCase() ===
                              email.trim().toLowerCase()
                            ? "text-emerald-800"
                            : "text-zinc-600"
                        )}
                      >
                        {verifiedEmail &&
                        verifiedEmail.toLowerCase() ===
                          email.trim().toLowerCase()
                          ? "Verified"
                          : "Verification required"}
                      </span>
                    </label>
                    <div className="flex flex-col gap-2.5 sm:flex-row">
                      <input
                        id="onb-email"
                        type="email"
                        value={email}
                        onChange={(e) => {
                          playAsmrSfx("type", sfxEnabled);
                          setStepError(null);
                          setOtpFeedback(null);
                          setOverrides((prev) => ({
                            ...prev,
                            email: e.target.value,
                          }));
                        }}
                        placeholder="hauemail@student.hau.edu.ph"
                        className="min-h-[48px] w-full rounded-2xl border border-zinc-300 bg-[#FAFAFB] px-4 py-3 text-base text-[#0F0F13] outline-none transition placeholder:text-zinc-500 focus:border-zinc-950 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:py-3.5 sm:text-sm"
                      />
                      {(!verifiedEmail ||
                        verifiedEmail.toLowerCase() !==
                          email.trim().toLowerCase()) && (
                        <button
                          type="button"
                          disabled={otpBusy !== "idle"}
                          aria-busy={otpBusy === "sending"}
                          onClick={handleSendStepOtp}
                          className="min-h-[48px] shrink-0 rounded-2xl bg-[#0F0F13] px-5 py-3 text-xs font-semibold text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                        >
                          {otpBusy === "sending" ? "Sending..." : "Send Code"}
                        </button>
                      )}
                    </div>

                    {otpRequestedFor &&
                      otpRequestedFor.email === email.trim().toLowerCase() &&
                      (!verifiedEmail ||
                        verifiedEmail.toLowerCase() !==
                          email.trim().toLowerCase()) && (
                        <div className="mt-3 flex flex-col gap-2.5 rounded-2xl border border-zinc-300/80 bg-[#FAFAFB] p-3.5 sm:p-4">
                          <div className="flex flex-col gap-2.5 sm:flex-row">
                            <input
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              aria-label="Verification code"
                              maxLength={6}
                              readOnly={otpBusy === "verifying"}
                              value={otpCodeInput}
                              onPaste={(e) => {
                                if (verifyingStepOtpRef.current || otpBusy === "verifying") {
                                  return;
                                }
                                const pastedDigits = e.clipboardData
                                  .getData("text")
                                  .replace(/\D/g, "")
                                  .slice(0, 6);
                                if (!pastedDigits) return;
                                e.preventDefault();
                                playAsmrSfx("select", sfxEnabled);
                                setStepError(null);
                                setOtpCodeInput(pastedDigits);
                                if (pastedDigits.length === 6) {
                                  void handleVerifyStepOtp(pastedDigits);
                                }
                              }}
                              onChange={(e) => {
                                if (verifyingStepOtpRef.current || otpBusy === "verifying") {
                                  return;
                                }
                                playAsmrSfx("type", sfxEnabled);
                                setStepError(null);
                                const cleaned = e.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 6);
                                setOtpCodeInput(cleaned);
                                if (cleaned.length === 6) {
                                  void handleVerifyStepOtp(cleaned);
                                }
                              }}
                              placeholder="Enter 6 digit code"
                              className="min-h-[48px] min-w-0 flex-1 rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 font-mono text-base tracking-[0.2em] text-[#0F0F13] outline-none placeholder:text-zinc-500 focus:border-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:min-h-[44px] sm:text-sm"
                            />
                            <button
                              type="button"
                              disabled={
                                otpBusy !== "idle" || otpCodeInput.length < 6
                              }
                              aria-busy={otpBusy === "verifying"}
                              onClick={() => void handleVerifyStepOtp()}
                              className="min-h-[44px] w-full shrink-0 rounded-xl bg-[#7B1113] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#650e10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-50 sm:w-auto"
                            >
                              {otpBusy === "verifying"
                                ? "Checking..."
                                : "Verify"}
                            </button>
                          </div>
                          {otpFeedback && (
                            <p className="text-xs text-zinc-600">
                              {otpFeedback}
                            </p>
                          )}
                        </div>
                      )}
                  </div>
                </div>
              </motion.section>
            )}

            {step === 2 && (
              <motion.section
                key="step-2"
                custom={direction}
                variants={stepSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-7"
              >
                <div className="space-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-[#0F0F13] sm:text-[26px]">
                    What course are you taking?
                  </h1>
                  <p className="text-sm leading-relaxed text-zinc-600">
                    We’ll match you with your college right away.
                  </p>
                </div>

                <div className="space-y-2">
                  <label
                    htmlFor="onb-course"
                    className="block text-sm font-medium text-zinc-800"
                  >
                    Course / Program
                  </label>
                  <div className="relative">
                    <GraduationCap
                      className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                      strokeWidth={1.5}
                    />
                    <select
                      id="onb-course"
                      value={course}
                      onChange={(e) => {
                        playAsmrSfx("select", sfxEnabled);
                        setOverrides((prev) => ({
                          ...prev,
                          course: e.target.value,
                        }));
                      }}
                      className="min-h-[48px] w-full appearance-none truncate rounded-2xl border border-zinc-300 bg-[#FAFAFB] py-3 pr-10 pl-11 text-base font-medium text-[#0F0F13] outline-none transition focus:border-zinc-950 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:py-3.5 sm:text-sm"
                    >
                      {HAU_COURSES.map((option) => (
                        <option key={option.label} value={option.label}>
                          {option.label} ({option.college})
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-600"
                      strokeWidth={1.5}
                    />
                  </div>
                </div>

                {/* Automatically Resolved HAU College Badge */}
                <AnimatePresence mode="wait">
                  <motion.div
                    key={collegeMeta.code}
                    initial={{ opacity: 0, y: 8, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6 }}
                    transition={{ duration: 0.22 }}
                    className="rounded-2xl border border-zinc-200/90 bg-[#F7F6F3] p-4 sm:p-6"
                  >
                    <div className="space-y-1.5">
                      <span className="text-xs font-medium text-zinc-600">
                        HAU College • {collegeMeta.code}
                      </span>
                      <h2 className="text-base font-semibold text-[#0F0F13]">
                        {collegeMeta.name}
                      </h2>
                      <p className="text-xs text-zinc-600">
                        {collegeMeta.tagline}
                      </p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </motion.section>
            )}

            {step === 3 && (
              <motion.section
                key="step-3"
                custom={direction}
                variants={stepSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-7"
              >
                <div className="space-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-[#0F0F13] sm:text-[26px]">
                    Pick your profile picture.
                  </h1>
                  <p className="text-sm leading-relaxed text-zinc-600">
                    Choose one of our avatars or upload your own photo.
                  </p>
                </div>

                <AvatarGallery
                  selectedAvatar={avatarUrl}
                  onSelect={(nextUrl) =>
                    setOverrides((prev) => ({ ...prev, avatarUrl: nextUrl }))
                  }
                  sfxEnabled={sfxEnabled}
                />
              </motion.section>
            )}

            {step === 4 && (
              <motion.section
                key="step-4"
                custom={direction}
                variants={stepSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6"
              >
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="space-y-1.5">
                    <h1 className="text-2xl font-semibold tracking-tight text-[#0F0F13] sm:text-[26px]">
                      Pick your interests.
                    </h1>
                    <p className="text-sm leading-relaxed text-zinc-600">
                      Pick what you’re into around campus, or add your own.
                    </p>
                  </div>
                  <span className="text-sm font-semibold text-zinc-800 tabular-nums">
                    {interests.length} selected
                  </span>
                </div>

                {/* Category Filter Tabs (WCAG 2.2 AA) */}
                <div
                  role="group"
                  aria-label="Filter interests by category"
                  className="no-scrollbar -mx-1 flex flex-nowrap items-center gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:flex-wrap sm:gap-2.5 sm:overflow-visible sm:px-0 sm:pb-0"
                >
                  {VIBE_CATEGORIES.map((category) => {
                    const active = activeCategory === category;
                    return (
                      <button
                        key={category}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playAsmrSfx("tap", sfxEnabled);
                          setActiveCategory(category);
                        }}
                        className={cn(
                          "min-h-[44px] shrink-0 whitespace-nowrap rounded-full border px-4 py-2 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                          active
                            ? "border-[#0F0F13] bg-[#0F0F13] text-white shadow-2xs"
                            : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-900 hover:text-[#0F0F13]"
                        )}
                      >
                        {category}
                      </button>
                    );
                  })}
                </div>

                {/* Search + Custom Interest Inputs */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <SearchInputWithDissolve
                    aria-label="Filter interests"
                    value={vibeSearch}
                    playTypeSfx={sfxEnabled}
                    onValueChange={setVibeSearch}
                    placeholder="Filter interests (e.g. Matcha, Gym)..."
                    clearLabel="Clear interest filter"
                    iconClassName="text-zinc-600"
                    inputClassName="min-h-[48px] w-full rounded-2xl border border-zinc-300 bg-[#FAFAFB] pr-10 pl-10 text-base text-[#0F0F13] placeholder:text-zinc-500 focus:border-zinc-950 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:text-sm"
                    overlayClassName="text-base sm:text-sm"
                  />

                  <form
                    onSubmit={handleAddCustomVibe}
                    className="flex items-center gap-2.5"
                  >
                    <input
                      type="text"
                      aria-label="Add a custom interest"
                      value={customVibeInput}
                      maxLength={24}
                      onChange={(e) => {
                        playAsmrSfx("type", sfxEnabled);
                        setCustomVibeInput(e.target.value);
                      }}
                      placeholder="Add your own interest..."
                      className="min-h-[48px] min-w-0 flex-1 rounded-2xl border border-zinc-300 bg-[#FAFAFB] px-4 py-3 text-base text-[#0F0F13] outline-none transition placeholder:text-zinc-500 focus:border-zinc-950 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:text-sm"
                    />
                    <button
                      type="submit"
                      className="inline-flex min-h-[48px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#0F0F13] px-4 py-3 text-sm font-semibold text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] active:scale-95 sm:px-5"
                    >
                      <Plus className="h-4 w-4" strokeWidth={1.5} />
                      <span>Add</span>
                    </button>
                  </form>
                </div>

                {/* Spacious Editorial Staggered Interest Board */}
                <div className="rounded-2xl border border-zinc-200/90 bg-[#FAF9F6] p-4 sm:rounded-3xl sm:p-8">
                  {boardInterests.length === 0 ? (
                    <div className="py-10 text-center">
                      <p className="text-sm font-medium text-zinc-700">
                        Nothing matched. Add your own above!
                      </p>
                    </div>
                  ) : (
                    <div
                      role="group"
                      aria-label="Interest options"
                      className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-4"
                    >
                      <AnimatePresence initial={false}>
                        {boardInterests.map((item, idx) => {
                          const selected = interests.includes(item.label);
                          const tilt = idx % 3 === 0 ? -1 : idx % 3 === 1 ? 1 : 0;

                          return (
                            <motion.button
                              key={item.id}
                              layout
                              type="button"
                              aria-pressed={selected}
                              initial={{ opacity: 0, scale: 0.92 }}
                              animate={{
                                opacity: 1,
                                scale: 1,
                                rotate: selected ? 0 : tilt,
                              }}
                              exit={{ opacity: 0, scale: 0.92 }}
                              whileHover={{ scale: 1.04, rotate: 0 }}
                              whileTap={{ scale: 0.96 }}
                              transition={{
                                type: "spring",
                                stiffness: 360,
                                damping: 24,
                              }}
                              onClick={() => toggleInterest(item.label)}
                              className={cn(
                                "inline-flex min-h-[44px] items-center gap-2 rounded-2xl border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                                item.size === "lg"
                                  ? "px-4 py-2.5 text-sm font-semibold sm:px-6 sm:py-3.5 sm:text-base"
                                  : item.size === "md"
                                    ? "px-3.5 py-2.5 text-sm font-medium sm:px-5 sm:py-3 sm:text-[15px]"
                                    : "px-3.5 py-2 text-xs font-medium sm:px-4 sm:py-2.5 sm:text-sm",
                                selected
                                  ? "border-[#7B1113] bg-[#7B1113] text-white shadow-sm"
                                  : "border-zinc-300 bg-white text-[#0F0F13] shadow-2xs hover:border-zinc-950"
                              )}
                            >
                              <span>{item.label}</span>
                              {selected && (
                                <Check
                                  className="h-4 w-4 shrink-0"
                                  strokeWidth={1.5}
                                />
                              )}
                            </motion.button>
                          );
                        })}
                      </AnimatePresence>
                    </div>
                  )}
                </div>

                {/* Selected Interests Summary */}
                {interests.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2.5 pt-1">
                    {interests.map((tag) => (
                      <button
                        key={`selected-${tag}`}
                        type="button"
                        aria-label={`Remove ${tag}`}
                        onClick={() => toggleInterest(tag)}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-zinc-300 bg-white px-3.5 py-1.5 text-sm font-medium text-zinc-800 transition hover:border-zinc-950 hover:text-[#0F0F13] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                      >
                        <span>{tag}</span>
                        <X className="h-3.5 w-3.5 text-zinc-600" strokeWidth={1.5} />
                      </button>
                    ))}
                  </div>
                )}
              </motion.section>
            )}

            {step === 5 && (
              <motion.section
                key="step-5-rfid"
                custom={direction}
                variants={stepSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-6"
              >
                <div className="space-y-2">
                  <h1 className="text-2xl font-semibold tracking-tight text-[#0F0F13] sm:text-[26px]">
                    Link your HAU RFID Card.
                  </h1>
                  <p className="text-sm leading-relaxed text-zinc-600">
                    Tap your student ID now so Tap ID recognizes your profile right away, or set it up later anytime.
                  </p>
                </div>

                {linkedRfid ? (
                  <div className="rounded-2xl border border-emerald-300 bg-emerald-50/70 p-5 sm:p-6">
                    <div className="flex items-start gap-3.5">
                      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white">
                        <ShieldCheck aria-hidden="true" className="h-5 w-5" strokeWidth={1.75} />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <h2 className="text-base font-semibold text-emerald-950">
                          HAU RFID Card Linked
                        </h2>
                        <p className="text-sm font-semibold break-all text-emerald-900 tabular-nums">
                          {linkedRfid}
                        </p>
                        <p className="text-xs text-emerald-800">
                          Ready for Tap ID. Anyone who taps your student ID can view your profile right away.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          playAsmrSfx("click", sfxEnabled);
                          setOverrides((prev) => ({ ...prev, rfidTagId: "" }));
                          setNfcError(null);
                        }}
                        className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-full border border-emerald-700/40 bg-white px-4 text-xs font-semibold text-emerald-950 transition hover:bg-emerald-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                      >
                        <CreditCard aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                        <span>Scan a different ID</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-4 rounded-2xl border border-zinc-200/90 bg-[#FAF9F6] p-5 sm:p-7">
                    {nfcSupported ? (
                      nfcStatus === "scanning" ? (
                        <div className="flex flex-col items-center py-4 text-center">
                          <div className="relative flex h-20 w-20 items-center justify-center">
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 animate-ping rounded-full bg-[#7B1113]/20"
                            />
                            <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-[#7B1113] text-white shadow-md">
                              <Wifi aria-hidden="true" className="h-7 w-7" strokeWidth={1.75} />
                            </span>
                          </div>
                          <p className="mt-4 text-sm font-semibold text-[#0F0F13]">
                            Hold your HAU ID steady against the back of your phone
                          </p>
                          <p className="mt-1 text-xs text-zinc-600">
                            Keep it centered near your phone&apos;s NFC antenna until it vibrates.
                          </p>
                          <button
                            type="button"
                            onClick={cancelOnboardingNfcScan}
                            className="mt-5 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full border border-zinc-400 bg-white px-5 text-xs font-semibold text-zinc-900 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                          >
                            Cancel scan
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center py-2 text-center">
                          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#7B1113]/10 text-[#7B1113]">
                            <CreditCard aria-hidden="true" className="h-7 w-7" strokeWidth={1.5} />
                          </span>
                          <p className="mt-3 text-sm font-semibold text-[#0F0F13]">
                            Ready to register your student ID
                          </p>
                          <p className="mt-1 max-w-sm text-xs leading-relaxed text-zinc-600">
                            Tap the button below and place your Holy Angel University RFID card against the back of your phone.
                          </p>
                          <button
                            type="button"
                            disabled={nfcStatus === "linking"}
                            onClick={() => void startOnboardingNfcScan()}
                            className="mt-5 inline-flex min-h-[48px] w-full max-w-xs cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-6 text-sm font-semibold text-white shadow-xs transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60"
                          >
                            {nfcStatus === "linking" ? (
                              <>
                                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                                <span>Linking ID...</span>
                              </>
                            ) : (
                              <>
                                <Wifi aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                                <span>Tap HAU RFID Card</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setShowManualInput((prev) => !prev)}
                            className="mt-3 min-h-[40px] cursor-pointer text-xs font-medium text-zinc-700 underline underline-offset-4 hover:text-[#0F0F13] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                          >
                            {showManualInput
                              ? "Hide manual serial entry"
                              : "Enter RFID serial manually"}
                          </button>
                        </div>
                      )
                    ) : (
                      <div className="space-y-3">
                        <div className="flex items-start gap-3">
                          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-zinc-200/80 text-zinc-800">
                            <CreditCard aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                          </span>
                          <div className="space-y-1">
                            <p className="text-sm font-semibold text-[#0F0F13]">
                              Phone tap works on NFC-enabled Android Chrome
                            </p>
                            <p className="text-xs leading-relaxed text-zinc-600">
                              Have a USB RFID reader or know your card serial? Enter or tap it below. Otherwise click Set up later and link it from Tap ID on your phone anytime.
                            </p>
                          </div>
                        </div>
                      </div>
                    )}

                    {(!nfcSupported || showManualInput) &&
                      nfcStatus !== "scanning" && (
                        <form
                          onSubmit={(event) => {
                            event.preventDefault();
                            void linkRfidSerial(manualRfidInput);
                          }}
                          className="flex flex-col gap-2.5 pt-2 sm:flex-row"
                        >
                          <label htmlFor="onb-rfid-serial" className="sr-only">
                            HAU RFID card serial number
                          </label>
                          <input
                            id="onb-rfid-serial"
                            type="text"
                            maxLength={64}
                            value={manualRfidInput}
                            onChange={(e) => {
                              playAsmrSfx("type", sfxEnabled);
                              setNfcError(null);
                              setManualRfidInput(e.target.value);
                            }}
                            placeholder="Tap USB RFID reader or enter ID serial"
                            className="min-h-[48px] min-w-0 flex-1 rounded-2xl border border-zinc-300 bg-white px-4 py-3 text-base text-[#0F0F13] outline-none transition placeholder:text-zinc-500 focus:border-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:text-sm"
                          />
                          <button
                            type="submit"
                            disabled={
                              nfcStatus === "linking" ||
                              !manualRfidInput.trim()
                            }
                            className="inline-flex min-h-[48px] shrink-0 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#0F0F13] px-5 py-3 text-xs font-semibold text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-50"
                          >
                            {nfcStatus === "linking" ? (
                              <>
                                <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" strokeWidth={1.75} />
                                <span>Linking...</span>
                              </>
                            ) : (
                              <span>Link ID</span>
                            )}
                          </button>
                        </form>
                      )}

                    <AnimatePresence initial={false}>
                      {nfcError && (
                        <motion.p
                          key={nfcError}
                          role="alert"
                          initial={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: 6 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          exit={
                            prefersReducedMotion
                              ? { opacity: 0 }
                              : { opacity: 0, y: -4 }
                          }
                          transition={{
                            duration: prefersReducedMotion ? 0.15 : 0.25,
                          }}
                          className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900"
                        >
                          {nfcError}
                        </motion.p>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </motion.section>
            )}

            {step === 6 && (
              <motion.section
                key="step-6"
                custom={direction}
                variants={stepSlideVariants}
                initial="enter"
                animate="center"
                exit="exit"
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="relative space-y-6"
              >
                <motion.div
                  initial={
                    prefersReducedMotion
                      ? { opacity: 0 }
                      : { opacity: 0, y: 12, scale: 0.97 }
                  }
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{
                    type: "spring",
                    stiffness: 280,
                    damping: 22,
                    delay: 0.04,
                  }}
                  className="space-y-1.5 text-center"
                >
                  <h1 className="break-words text-xl font-semibold tracking-tight text-[#0F0F13] sm:text-3xl">
                    Welcome to HAUmeyt, {firstName.trim() || "Angelite"}!
                  </h1>
                  <p className="text-sm text-zinc-600">
                    Your HAUmeyt profile is ready to go. Tap your card to replay confetti.
                  </p>
                </motion.div>

                {/* Celebratory HAUmeyt Student Card */}
                <div className="perspective-[1000px]">
                  <motion.div
                    role="button"
                    tabIndex={0}
                    aria-label="Replay confetti and sound effect"
                    onClick={triggerCongratsCelebration}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        triggerCongratsCelebration();
                      }
                    }}
                    initial={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 26, scale: 0.92, rotateX: 10 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1, rotateX: 0 }}
                    whileHover={
                      prefersReducedMotion ? undefined : { y: -4, scale: 1.01 }
                    }
                    whileTap={{ scale: 0.985 }}
                    transition={{
                      type: "spring",
                      stiffness: 260,
                      damping: 22,
                      delay: 0.08,
                    }}
                    className="relative cursor-pointer overflow-hidden rounded-3xl border border-zinc-900 bg-[#0F0F13] p-4 text-white shadow-xl select-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#7B1113] sm:p-6"
                  >
                    {!prefersReducedMotion && (
                      <motion.div
                        key={`sheen-${confettiBurstKey}`}
                        aria-hidden="true"
                        initial={{ x: "-120%" }}
                        animate={{ x: "460%" }}
                        transition={{
                          duration: 1.1,
                          delay: 0.22,
                          ease: [0.22, 1, 0.36, 1],
                        }}
                        className="pointer-events-none absolute inset-y-0 -left-1/3 z-10 w-1/3 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent"
                      />
                    )}
                    <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-[#7B1113]/50 blur-2xl" />
                    <div className="pointer-events-none absolute -bottom-14 -left-10 h-36 w-36 rounded-full bg-[#E5A823]/20 blur-2xl" />

                    <div className="relative space-y-4 sm:space-y-5">
                      <div className="flex items-start justify-between gap-2.5 sm:gap-3">
                        <div className="flex min-w-0 flex-1 items-center gap-3 sm:gap-3.5">
                          <motion.div
                            initial={
                              prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, scale: 0.8 }
                            }
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{
                              type: "spring",
                              stiffness: 320,
                              damping: 20,
                              delay: 0.16,
                            }}
                            className="shrink-0"
                          >
                            <Image
                              src={avatarUrl}
                              alt={`${firstName} avatar`}
                              width={64}
                              height={64}
                              unoptimized
                              className="h-14 w-14 rounded-2xl border-2 border-white/20 bg-zinc-800 object-cover sm:h-16 sm:w-16"
                            />
                          </motion.div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <h2 className="truncate text-base font-semibold tracking-tight text-white sm:text-lg">
                                {firstName.trim()} {lastName.trim()}
                              </h2>
                              <UserCheck
                                className="h-4 w-4 shrink-0 text-[#E5A823]"
                                strokeWidth={1.5}
                              />
                            </div>
                            <p className="truncate text-xs text-zinc-300">
                              {generatedHandle} • Age {age || "19"}
                            </p>
                            <p className="mt-1 break-words text-xs font-medium text-zinc-200">
                              {resolvedCourseOption.label}
                            </p>
                          </div>
                        </div>

                        <span className="shrink-0 font-mono text-xs font-semibold text-zinc-300">
                          {collegeMeta.code}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {(interests.length > 0
                          ? interests
                          : ["Matcha", "Outdoors"]
                        ).map((tag, idx) => (
                          <motion.span
                            key={`card-${tag}`}
                            initial={
                              prefersReducedMotion
                                ? { opacity: 0 }
                                : { opacity: 0, scale: 0.85, y: 6 }
                            }
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            transition={{
                              type: "spring",
                              stiffness: 300,
                              damping: 22,
                              delay: 0.18 + Math.min(idx, 6) * 0.04,
                            }}
                            className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-medium text-zinc-100"
                          >
                            {tag}
                          </motion.span>
                        ))}
                      </div>

                      <div className="flex flex-col gap-2 border-t border-white/10 pt-3.5 text-xs text-zinc-300 sm:flex-row sm:items-center sm:justify-between sm:pt-4">
                        <span className="inline-flex min-w-0 items-center gap-1.5">
                          <ShieldCheck
                            className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                            strokeWidth={1.5}
                          />
                          <span className="break-all sm:truncate">
                            {generatedEmail}
                          </span>
                        </span>
                        <span className="shrink-0 font-mono text-zinc-200 tabular-nums">
                          {linkedRfid
                            ? `RFID ${linkedRfid}`
                            : `${collegeMeta.code} ANGELITE`}
                        </span>
                      </div>
                    </div>
                  </motion.div>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row-reverse sm:items-center sm:gap-3">
                  <motion.button
                    type="button"
                    disabled={isSavingProfile}
                    aria-busy={isSavingProfile}
                    whileTap={{ scale: 0.985 }}
                    onClick={handleCompleteOnboarding}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#7B1113] px-6 py-4 text-sm font-semibold text-white shadow-sm transition hover:bg-[#650e10] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-70 sm:flex-1"
                  >
                    <span>{isSavingProfile ? "Saving profile..." : "Go to Feed"}</span>
                    <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                  </motion.button>

                  <button
                    type="button"
                    onClick={handleBack}
                    className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-zinc-300 bg-white px-5 py-3 text-sm font-medium text-zinc-800 transition hover:border-zinc-900 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] active:scale-95 sm:w-auto sm:shrink-0"
                  >
                    <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
                    <span>Back</span>
                  </button>
                </div>
              </motion.section>
            )}
          </AnimatePresence>

          {/* Inline Step Validation Error */}
          <AnimatePresence>
            {stepError && (
              <motion.p
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                role="alert"
                className="mt-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800"
              >
                {stepError}
              </motion.p>
            )}
          </AnimatePresence>

          {/* Step Footer Navigation */}
          {step < 6 && (
            <div className="mt-7 flex items-center justify-between gap-2.5 border-t border-zinc-200/80 pt-5 sm:mt-9 sm:gap-4 sm:pt-6">
              {step > 1 ? (
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-zinc-300 bg-white px-4 py-3 text-sm font-medium text-zinc-800 transition hover:border-zinc-900 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] active:scale-95 sm:px-5"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
                  <span>Back</span>
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => playAsmrSfx("tap", sfxEnabled)}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-zinc-300 bg-white px-4 py-3 text-sm font-medium text-zinc-700 transition hover:border-zinc-900 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-5"
                >
                  <ArrowLeft className="h-4 w-4" strokeWidth={1.5} />
                  <span>Sign In</span>
                </Link>
              )}

              {step === 5 && !linkedRfid ? (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleSkipRfid}
                  className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-zinc-400 bg-white px-4 py-3 text-xs font-semibold text-zinc-900 shadow-2xs transition hover:border-zinc-950 hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-6 sm:text-sm"
                >
                  <span>Set up later</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </motion.button>
              ) : (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  onClick={handleNext}
                  className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[#0F0F13] px-4 py-3 text-xs font-semibold text-white shadow-xs transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-6 sm:text-sm"
                >
                  <span>{step === 5 ? "Preview Student Card" : "Continue"}</span>
                  <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
                </motion.button>
              )}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
