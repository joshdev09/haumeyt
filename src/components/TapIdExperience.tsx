"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Check,
  CreditCard,
  Disc3,
  IdCard,
  MapPin,
  MessageCircle,
  Music2,
  Radio,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  UserPlus,
  Wifi,
} from "lucide-react";
import { HAU_COLLEGES } from "@/lib/constants";
import { DEMO_USER_PROFILE, SEED_TAP_STUDENTS } from "@/lib/db";
import {
  cn,
  getStoredProfile,
  playAsmrSfx,
  subscribeStoredProfile,
} from "@/lib/utils";
import type { TapIdStudent } from "@/types";
import { SessionShareModal } from "@/components/SessionShareModal";

interface WebNdefRecord {
  recordType: string;
  mediaType?: string;
  id?: string;
  data?: DataView;
}

interface WebNdefReadingEvent {
  serialNumber: string;
  message: {
    records: WebNdefRecord[];
  };
}

interface WebNdefReader {
  scan: () => Promise<void>;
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

const subscribeNoop = () => () => {};
const getNfcSupport = () =>
  typeof window !== "undefined" && "NDEFReader" in window;
const getNfcServerSnapshot = () => false;

function decodeNdefText(records: WebNdefRecord[]): string {
  for (const record of records) {
    if (record.recordType === "text" && record.data) {
      try {
        const decoder = new TextDecoder();
        return decoder.decode(record.data).trim();
      } catch {
        return "";
      }
    }
  }
  return "";
}

function matchStudentFromNfc(
  payloadText: string,
  serialNumber: string,
  fallbackIndex: number
): TapIdStudent {
  const normalized = `${payloadText} ${serialNumber}`.toLowerCase();
  const matched = SEED_TAP_STUDENTS.find(
    (student) =>
      normalized.includes(student.rfidCode.toLowerCase()) ||
      normalized.includes(student.firstName.toLowerCase()) ||
      normalized.includes(student.handle.toLowerCase())
  );
  return matched ?? SEED_TAP_STUDENTS[fallbackIndex % SEED_TAP_STUDENTS.length];
}

export function TapIdExperience() {
  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const nfcSupported = useSyncExternalStore(
    subscribeNoop,
    getNfcSupport,
    getNfcServerSnapshot
  );

  const currentUser = storedProfile ?? DEMO_USER_PROFILE;

  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scanState, setScanState] = useState<"idle" | "scanning" | "scanned">("idle");
  const [scanMode, setScanMode] = useState<"simulation" | "nfc">("simulation");
  const [scannedStudent, setScannedStudent] = useState<TapIdStudent | null>(null);
  const [nfcSerialNote, setNfcSerialNote] = useState<string | null>(null);
  const [nfcError, setNfcError] = useState<string | null>(null);
  const [connectedMap, setConnectedMap] = useState<Record<string, boolean>>({});
  const [musicTwinOpen, setMusicTwinOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const scanTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (scanTimerRef.current !== null) {
        window.clearTimeout(scanTimerRef.current);
      }
    };
  }, []);

  const queuedStudent = SEED_TAP_STUDENTS[selectedIndex] ?? SEED_TAP_STUDENTS[0];

  function startSimulatedTap(targetIndex: number) {
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
    }
    const safeIndex = targetIndex % SEED_TAP_STUDENTS.length;
    const target = SEED_TAP_STUDENTS[safeIndex];

    playAsmrSfx("tap");
    setSelectedIndex(safeIndex);
    setScanMode("simulation");
    setNfcError(null);
    setNfcSerialNote(null);
    setMusicTwinOpen(false);
    setScanState("scanning");

    scanTimerRef.current = window.setTimeout(() => {
      playAsmrSfx("congrats");
      setScannedStudent(target);
      setScanState("scanned");
      scanTimerRef.current = null;
    }, 950);
  }

  function handleTapButtonClick() {
    if (scanState === "scanning") return;
    const nextIdx =
      scanState === "scanned"
        ? (selectedIndex + 1) % SEED_TAP_STUDENTS.length
        : selectedIndex;
    startSimulatedTap(nextIdx);
  }

  async function handleRealNfcScan() {
    if (!nfcSupported) return;
    const win = window as WindowWithNdef;
    if (!win.NDEFReader) return;

    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }

    playAsmrSfx("tap");
    setScanMode("nfc");
    setNfcError(null);
    setNfcSerialNote(null);
    setMusicTwinOpen(false);
    setScanState("scanning");

    try {
      const reader = new win.NDEFReader();
      await reader.scan();

      const onReading = (event: WebNdefReadingEvent) => {
        const textPayload = decodeNdefText(event.message?.records ?? []);
        const matched = matchStudentFromNfc(
          textPayload,
          event.serialNumber ?? "",
          selectedIndex
        );
        playAsmrSfx("congrats");
        setNfcSerialNote(
          event.serialNumber ? `NFC Serial ${event.serialNumber}` : "Phone NFC Tag Verified"
        );
        setScannedStudent(matched);
        setScanState("scanned");
        reader.removeEventListener?.("reading", onReading);
      };

      const onReadingError = () => {
        setScanState("idle");
        setNfcError(
          "Could not read that NFC tag cleanly. Hold your phone steady or use Tap HAU Student ID."
        );
      };

      reader.addEventListener("reading", onReading);
      reader.addEventListener("readingerror", onReadingError);
    } catch {
      setScanState("idle");
      setNfcError(
        "NFC permission was cancelled or unavailable. You can use Tap HAU Student ID right below."
      );
    }
  }

  function handleToggleConnect(studentId: string) {
    playAsmrSfx("select");
    setConnectedMap((prev) => ({
      ...prev,
      [studentId]: !prev[studentId],
    }));
  }

  function handleToggleMusicTwin() {
    playAsmrSfx("select");
    setMusicTwinOpen((prev) => !prev);
  }

  function handleResetScanner() {
    playAsmrSfx("click");
    if (scanTimerRef.current !== null) {
      window.clearTimeout(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    setScanState("idle");
    setScannedStudent(null);
    setMusicTwinOpen(false);
    setNfcError(null);
    setNfcSerialNote(null);
  }

  const activeCollegeMeta = scannedStudent
    ? HAU_COLLEGES.find((c) => c.code === scannedStudent.college)
    : undefined;
  const isConnected = scannedStudent ? Boolean(connectedMap[scannedStudent.id]) : false;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-6 sm:px-6 lg:py-8">
      {/* Top Editorial Header */}
      <div className="mb-6 flex flex-col gap-4 border-b border-zinc-200/80 pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Tap ID Connect
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            Tap physical HAU student IDs or phone NFC to verify Angelites, connect, and check Music Twin compatibility.
          </p>
        </div>

        <div className="flex items-center gap-2.5 self-start rounded-2xl border border-zinc-200 bg-white px-3.5 py-2 shadow-2xs sm:self-auto">
          <CreditCard className="h-4 w-4 text-[#7B1113]" strokeWidth={1.5} />
          <div className="text-left">
            <p className="text-[11px] font-medium text-zinc-600">
              Your Active Tag
            </p>
            <p className="font-mono text-xs font-semibold text-zinc-900">
              {currentUser.rfidTagId ?? "HAU-2026-0418"}
            </p>
          </div>
        </div>
      </div>

      {/* Quick Switcher for Seed Students */}
      <div className="mb-6 rounded-3xl border border-zinc-200/90 bg-white p-3.5 shadow-2xs sm:p-4">
        <div className="mb-2.5 flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-semibold text-zinc-700">
            Quick ID Switcher (Instant Tap)
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] text-zinc-500">
            <Smartphone className="h-3.5 w-3.5 text-zinc-400" strokeWidth={1.5} />
            {nfcSupported ? "Web NFC Ready" : "Simulation Ready"}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          {SEED_TAP_STUDENTS.map((student, idx) => {
            const selected =
              scanState === "scanned"
                ? scannedStudent?.id === student.id
                : selectedIndex === idx;
            const college = HAU_COLLEGES.find((c) => c.code === student.college);

            return (
              <motion.button
                key={student.id}
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={() => startSimulatedTap(idx)}
                className={cn(
                  "flex items-center gap-3 rounded-2xl border p-2.5 text-left transition",
                  selected
                    ? "border-[#7B1113] bg-[#7B1113]/[0.04] ring-1 ring-[#7B1113]/20"
                    : "border-zinc-200/80 bg-zinc-50/60 hover:border-zinc-300 hover:bg-white"
                )}
              >
                <Image
                  src={student.avatarUrl}
                  alt={`${student.firstName} ${student.lastName}`}
                  width={40}
                  height={40}
                  unoptimized
                  className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <p className="truncate text-xs font-semibold text-zinc-950">
                      {student.firstName} {student.lastName}
                    </p>
                    {connectedMap[student.id] && (
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-emerald-600 text-white">
                        <Check className="h-2.5 w-2.5" strokeWidth={1.5} />
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-md border px-1.5 py-0.2 text-[10px] font-semibold",
                        college?.badgeBg ?? "bg-zinc-100 text-zinc-700 border-zinc-200"
                      )}
                    >
                      {student.college}
                    </span>
                    <span className="truncate font-mono text-[10px] text-zinc-500">
                      {student.rfidCode}
                    </span>
                  </div>
                </div>
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Main Interactive Scanner / Scanned Result Stage */}
      <AnimatePresence mode="wait">
        {scanState !== "scanned" || !scannedStudent ? (
          <motion.section
            key="scanner-stage"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="editorial-grid-bg relative overflow-hidden rounded-3xl border border-zinc-200 bg-white px-5 py-10 text-center shadow-xs sm:px-10 sm:py-12"
          >
            {/* Radar & Gliding HAU Card Visual */}
            <div className="relative mx-auto mb-7 flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
              {/* Concentric RFID Radar Rings */}
              {[0, 1, 2].map((ring) => (
                <motion.span
                  key={ring}
                  initial={{ scale: 0.55, opacity: 0.45 }}
                  animate={
                    scanState === "scanning"
                      ? {
                          scale: [0.55, 1.35],
                          opacity: [0.6, 0],
                        }
                      : {
                          scale: [0.75 + ring * 0.14, 0.8 + ring * 0.14],
                          opacity: [0.22 - ring * 0.05, 0.22 - ring * 0.05],
                        }
                  }
                  transition={
                    scanState === "scanning"
                      ? {
                          duration: 1.5,
                          repeat: Infinity,
                          delay: ring * 0.42,
                          ease: "easeOut",
                        }
                      : { duration: 0.4 }
                  }
                  className={cn(
                    "pointer-events-none absolute inset-0 rounded-full border",
                    scanState === "scanning"
                      ? "border-[#7B1113]/50"
                      : "border-zinc-300/70"
                  )}
                />
              ))}

              {/* Reader Pad Base */}
              <div className="relative flex h-28 w-28 flex-col items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 shadow-inner">
                <Wifi
                  className={cn(
                    "h-8 w-8 rotate-90 transition-colors",
                    scanState === "scanning" ? "text-[#7B1113]" : "text-zinc-500"
                  )}
                  strokeWidth={1.5}
                />
                <span className="mt-1 font-mono text-[11px] font-medium text-zinc-600">
                  {scanState === "scanning" ? "Scanning" : "RFID Pad"}
                </span>
              </div>

              {/* Gliding HAU Student ID Card */}
              <motion.div
                initial={{ y: -48, rotate: -6, opacity: 0.9 }}
                animate={
                  scanState === "scanning"
                    ? {
                        y: [-48, 8, -4],
                        rotate: [-6, 0, -2],
                        scale: [1, 0.96, 1],
                      }
                    : {
                        y: [-42, -48, -42],
                        rotate: [-5, -3, -5],
                      }
                }
                transition={
                  scanState === "scanning"
                    ? { duration: 0.85, ease: [0.22, 1, 0.36, 1] }
                    : { duration: 3.4, repeat: Infinity, ease: "easeInOut" }
                }
                className="pointer-events-none absolute -top-2 w-40 rounded-2xl border border-[#7B1113]/30 bg-gradient-to-br from-[#7B1113] via-[#650e10] to-zinc-950 p-3 text-left text-white shadow-xl"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-amber-300">
                    HAU ID
                  </span>
                  <IdCard className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.5} />
                </div>
                <div className="mt-2.5 flex items-center gap-2">
                  <Image
                    src={queuedStudent.avatarUrl}
                    alt={queuedStudent.firstName}
                    width={24}
                    height={24}
                    unoptimized
                    className="h-6 w-6 rounded-full border border-white/30 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[10px] font-semibold">
                      {queuedStudent.firstName} {queuedStudent.lastName}
                    </p>
                    <p className="truncate font-mono text-[8px] text-white/70">
                      {queuedStudent.rfidCode}
                    </p>
                  </div>
                </div>
              </motion.div>
            </div>

            <div className="mx-auto max-w-md space-y-2">
              <h2 className="text-lg font-bold text-zinc-950 sm:text-xl">
                {scanState === "scanning"
                  ? scanMode === "nfc"
                    ? "Listening for Phone NFC..."
                    : `Reading ${queuedStudent.firstName}'s HAU ID...`
                  : "Ready to Tap an Angelite"}
              </h2>
              <p className="text-sm text-zinc-600">
                {scanState === "scanning"
                  ? "Verifying HAU student credentials and syncing Music Twin aura."
                  : `Queued: ${queuedStudent.firstName} ${queuedStudent.lastName} (${queuedStudent.college}) at ${queuedStudent.campusSpot}.`}
              </p>
            </div>

            {nfcError && (
              <div className="mx-auto mt-4 max-w-md rounded-2xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
                {nfcError}
              </div>
            )}

            {/* Primary Controls */}
            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <motion.button
                type="button"
                whileHover={{ y: -1 }}
                whileTap={{ scale: 0.96 }}
                disabled={scanState === "scanning"}
                aria-busy={scanState === "scanning"}
                onClick={handleTapButtonClick}
                className="inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-[#7B1113] px-6 py-3.5 text-sm font-semibold text-white shadow-md shadow-[#7B1113]/20 transition hover:bg-[#650e10] disabled:opacity-60 sm:w-auto"
              >
                <Radio className="h-4 w-4" strokeWidth={1.5} />
                <span>
                  {scanState === "scanning" ? "Scanning HAU ID..." : "Tap HAU Student ID"}
                </span>
              </motion.button>

              {nfcSupported && (
                <motion.button
                  type="button"
                  whileHover={{ y: -1 }}
                  whileTap={{ scale: 0.96 }}
                  disabled={scanState === "scanning"}
                  aria-busy={scanState === "scanning"}
                  onClick={() => void handleRealNfcScan()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-5 py-3.5 text-sm font-semibold text-zinc-900 transition hover:border-zinc-950 disabled:opacity-60 sm:w-auto"
                >
                  <IdCard className="h-4 w-4 text-[#7B1113]" strokeWidth={1.5} />
                  <span>Scan Real Phone NFC</span>
                </motion.button>
              )}
            </div>

            {!nfcSupported && (
              <p className="mt-4 text-xs text-zinc-500">
                Web NFC hardware scanning auto-activates on supported Android Chrome phones; instant simulation works everywhere.
              </p>
            )}
          </motion.section>
        ) : (
          /* EXACT SCANNED RESULT UI */
          <motion.section
            key={`scanned-${scannedStudent.id}`}
            initial={{ opacity: 0, scale: 0.97, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -10 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-lg overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-sm"
          >
            {/* Top Verification Strip */}
            <div className="flex items-center justify-between border-b border-zinc-100 bg-zinc-50/70 px-5 py-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                <span className="font-mono text-[11px] font-semibold text-zinc-700">
                  {scannedStudent.rfidCode}
                </span>
                {nfcSerialNote && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                    {nfcSerialNote}
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleResetScanner}
                className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-950"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Tap Another</span>
              </button>
            </div>

            <div className="px-5 py-7 text-center sm:px-8">
              {/* ABOVE: Large Circular PFP (112px+) with Verified HAU Badge */}
              <motion.div
                initial={{ scale: 0.86, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ type: "spring", stiffness: 320, damping: 24 }}
                className="relative mx-auto mb-4 h-32 w-32"
              >
                <Image
                  src={scannedStudent.avatarUrl}
                  alt={`${scannedStudent.firstName} ${scannedStudent.lastName}`}
                  width={128}
                  height={128}
                  unoptimized
                  className="h-32 w-32 rounded-full border-4 border-white object-cover shadow-lg ring-2 ring-[#7B1113]/20"
                />
                {scannedStudent.verifiedHau && (
                  <span
                    title="Verified HAU Student"
                    className="absolute right-0.5 bottom-0.5 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#7B1113] text-white shadow-md"
                  >
                    <BadgeCheck className="h-5 w-5" strokeWidth={1.5} />
                  </span>
                )}
              </motion.div>

              {/* Student Identity */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-center gap-2">
                  <h2 className="text-2xl font-bold tracking-tight text-zinc-950">
                    {scannedStudent.firstName} {scannedStudent.lastName}
                  </h2>
                </div>
                <p className="text-xs font-medium text-zinc-500">
                  {scannedStudent.handle} • {scannedStudent.yearLevel}
                </p>

                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold",
                      activeCollegeMeta?.badgeBg ??
                        "border-zinc-200 bg-zinc-100 text-zinc-800"
                    )}
                  >
                    {scannedStudent.college} • {scannedStudent.course}
                  </span>
                </div>

                <div className="inline-flex items-center justify-center gap-1.5 pt-1 text-xs font-medium text-zinc-600">
                  <MapPin className="h-3.5 w-3.5 text-[#7B1113]" strokeWidth={1.5} />
                  <span>{scannedStudent.campusSpot}</span>
                </div>
              </div>

              {/* DIRECTLY BELOW THE PFP: Two Prominent Side-by-Side Buttons (Connect & Music Twin) */}
              <div className="mt-6 grid grid-cols-2 gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  animate={{ scale: isConnected ? [1, 1.04, 1] : 1 }}
                  transition={{ type: "spring", stiffness: 420, damping: 24 }}
                  onClick={() => handleToggleConnect(scannedStudent.id)}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-semibold transition",
                    isConnected
                      ? "border border-emerald-200 bg-emerald-50 text-emerald-800 shadow-2xs"
                      : "bg-[#7B1113] text-white shadow-sm shadow-[#7B1113]/20 hover:bg-[#650e10]"
                  )}
                >
                  {isConnected ? (
                    <>
                      <Check className="h-4 w-4" strokeWidth={1.5} />
                      <span>Connected</span>
                    </>
                  ) : (
                    <>
                      <UserPlus className="h-4 w-4" strokeWidth={1.5} />
                      <span>Connect</span>
                    </>
                  )}
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={handleToggleMusicTwin}
                  className={cn(
                    "inline-flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 text-sm font-semibold transition",
                    musicTwinOpen
                      ? "border-zinc-950 bg-zinc-950 text-white"
                      : "border-zinc-200 bg-white text-zinc-900 hover:border-zinc-400 hover:bg-zinc-50"
                  )}
                >
                  <Music2 className="h-4 w-4" strokeWidth={1.5} />
                  <span>Music Twin</span>
                </motion.button>
              </div>

              {/* Inline Animated Music Twin Compatibility Card */}
              <AnimatePresence>
                {musicTwinOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0, y: -6 }}
                    animate={{ opacity: 1, height: "auto", y: 0 }}
                    exit={{ opacity: 0, height: 0, y: -6 }}
                    transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
                    className="overflow-hidden text-left"
                  >
                    <div className="mt-4 rounded-2xl border border-zinc-200 bg-gradient-to-br from-zinc-950 via-zinc-900 to-[#3d0a0c] p-4 text-white shadow-inner">
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/10">
                            <Music2 className="h-4 w-4 text-amber-300" strokeWidth={1.5} />
                          </span>
                          <div>
                            <p className="text-xs font-medium text-zinc-300">
                              Music Twin Score
                            </p>
                            <p className="text-lg font-bold text-white">
                              {scannedStudent.musicMatchPercent}% Match
                            </p>
                          </div>
                        </div>

                        <span
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold",
                            scannedStudent.musicProvider === "spotify"
                              ? "bg-[#1DB954]/20 text-[#1DB954]"
                              : "bg-[#FA243C]/20 text-[#ff6b7d]"
                          )}
                        >
                          <Disc3 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {scannedStudent.musicProvider === "spotify"
                            ? "Spotify"
                            : "Apple Music"}
                        </span>
                      </div>

                      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                        <motion.div
                          initial={{ width: 0 }}
                          animate={{ width: `${scannedStudent.musicMatchPercent}%` }}
                          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
                          className="h-full rounded-full bg-gradient-to-r from-[#E5A823] to-[#1DB954]"
                        />
                      </div>

                      <div className="mt-3.5 space-y-2.5">
                        <div>
                          <p className="text-[11px] font-medium text-zinc-300">
                            Shared Track on Repeat
                          </p>
                          <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-white">
                            <Music2 className="h-3.5 w-3.5 text-amber-300" strokeWidth={1.5} />
                            {scannedStudent.sharedTrack}
                          </p>
                        </div>

                        <div>
                          <p className="text-[11px] font-medium text-zinc-300">
                            Shared Artists
                          </p>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {scannedStudent.sharedArtists.map((artist) => (
                              <span
                                key={artist}
                                className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-zinc-100"
                              >
                                {artist}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3">
                        <span className="text-[11px] text-zinc-300">
                          Want to explore full shared playlists?
                        </span>
                        <Link
                          href="/music"
                          onClick={() => playAsmrSfx("click")}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-amber-300 transition hover:text-amber-200"
                        >
                          <span>Music Twin</span>
                          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                        </Link>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Bio & Interests */}
              <p className="mt-5 text-sm leading-relaxed text-zinc-600">
                {scannedStudent.bio}
              </p>

              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {scannedStudent.interests.map((interest) => (
                  <span
                    key={interest}
                    className="rounded-full border border-zinc-200 bg-zinc-50 px-2.5 py-1 text-[11px] font-medium text-zinc-700"
                  >
                    {interest}
                  </span>
                ))}
              </div>

              {/* Safety Share Session Details & Quick Chat */}
              <div className="mt-6 flex flex-col gap-2.5 border-t border-zinc-100 pt-5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => {
                    playAsmrSfx("click");
                    setShareOpen(true);
                  }}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-[#7B1113]/25 bg-[#7B1113]/[0.06] px-4 py-2.5 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/10"
                >
                  <ShieldCheck className="h-4 w-4" strokeWidth={1.5} />
                  <span>Share Session Details</span>
                </button>

                <Link
                  href="/messages"
                  onClick={() => playAsmrSfx("click")}
                  className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-white px-4 py-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-50"
                >
                  <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
                  <span>Message {scannedStudent.firstName}</span>
                </Link>
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Pre-filled Session Share Modal */}
      <SessionShareModal
        key={`${scannedStudent?.id ?? "default"}-${shareOpen ? "open" : "closed"}`}
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        defaultPartnerName={
          scannedStudent
            ? `${scannedStudent.firstName} ${scannedStudent.lastName}`
            : undefined
        }
        defaultCampusSpot={scannedStudent?.campusSpot}
      />
    </div>
  );
}
