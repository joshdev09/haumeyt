"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ChangeEvent,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Camera,
  Check,
  Copy,
  CreditCard,
  Loader2,
  MapPin,
  MessageCircle,
  MonitorOff,
  Music2,
  RotateCcw,
  ScanLine,
  ShieldCheck,
  Smartphone,
  SwitchCamera,
  Upload,
  UserPlus,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { HAU_COLLEGES } from "@/lib/constants";
import { DEMO_USER_PROFILE, SEED_TAP_STUDENTS } from "@/lib/db";
import {
  verifyHauIdFromFile,
  verifyHauIdFromVideo,
  type HauScanVerificationFailure,
  type HauScanVerificationSuccess,
} from "@/lib/hauIdScanner";
import {
  cn,
  getStoredProfile,
  playAsmrSfx,
  profileHrefFromHandle,
  saveStoredProfile,
  subscribeStoredProfile,
} from "@/lib/utils";
import type { TapIdStudent } from "@/types";
import { RfidReaderCanvas } from "@/components/RfidReaderCanvas";
import { SpotifyIcon } from "@/components/SpotifyIcon";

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

interface TapDeviceEnv {
  hydrated: boolean;
  isMobile: boolean;
  nfcSupported: boolean;
}

interface ScannedRawTag {
  serialNumber: string;
  payloadText: string | null;
}

interface NfcExceptionState {
  title: string;
  message: string;
}

const SERVER_ENV_SNAPSHOT: TapDeviceEnv = {
  hydrated: false,
  isMobile: false,
  nfcSupported: false,
};

let cachedEnv: TapDeviceEnv | null = null;

function readDeviceEnv(): TapDeviceEnv {
  if (typeof window === "undefined") {
    return SERVER_ENV_SNAPSHOT;
  }

  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const mobileUa = /android|iphone|ipad|ipod|mobile/i.test(
    window.navigator.userAgent
  );
  const narrowViewport = window.innerWidth < 768;
  const isMobile = coarsePointer || mobileUa || narrowViewport;
  const nfcSupported = "NDEFReader" in window;

  if (
    cachedEnv &&
    cachedEnv.hydrated &&
    cachedEnv.isMobile === isMobile &&
    cachedEnv.nfcSupported === nfcSupported
  ) {
    return cachedEnv;
  }

  cachedEnv = {
    hydrated: true,
    isMobile,
    nfcSupported,
  };
  return cachedEnv;
}

function subscribeDeviceEnv(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }

  const mediaQuery = window.matchMedia("(pointer: coarse)");
  window.addEventListener("resize", onStoreChange);
  mediaQuery.addEventListener("change", onStoreChange);

  return () => {
    window.removeEventListener("resize", onStoreChange);
    mediaQuery.removeEventListener("change", onStoreChange);
  };
}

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
  serialNumber: string
): TapIdStudent | null {
  const normalized = `${payloadText} ${serialNumber}`.trim().toLowerCase();
  if (!normalized) return null;

  const matched = SEED_TAP_STUDENTS.find(
    (student) =>
      normalized.includes(student.rfidCode.toLowerCase()) ||
      normalized.includes(student.handle.toLowerCase()) ||
      normalized.includes(student.firstName.toLowerCase())
  );
  return matched ?? null;
}

function SadIllustration({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      fill="currentColor"
      aria-hidden="true"
      viewBox="0 0 176 226"
      className={className}
    >
      <path d="M53.7 12.4c-2.7.7-6.2 2.7-8 4.4a21 21 0 0 1-7.5 4.2A19 19 0 0 0 25 38.5c0 1.2-1.2 2.8-3 3.9-3.9 2.2-7.7 8-8.5 12.8-.4 2.1-.1 5.9.6 8.9 1.3 5.1 1.3 5.2-2.1 11.3-5.3 9.5-4.7 16.3 2.4 25.1l2.4 3-2.1 6.8c-1.7 5.7-1.8 7.3-.9 10.6 1.5 4.7 5.4 8.8 9.3 9.6 2.6.6 2.9 1.1 2.9 4.4 0 4.7 2.8 8.5 7.4 10.2l3.4 1.2-4.3 6.3c-5 7.2-8.1 15.9-10.1 28.1a168 168 0 0 0-2 33.9c1.5 3.8 2.6-.7 3.6-14.6 1.7-24.4 4.9-36.9 11.7-46.2a44 44 0 0 1 28-15.8c2 0 2.3.5 2.3 3.5 0 2.6.9 4.5 3.6 7.5 11.2 12.3 36.1 6.6 43.2-9.9l2.1-4.8 4.9.8a48 48 0 0 1 30 14.3c9.9 10.5 13.2 21.8 14.1 48.1.6 19.3 2 23.2 3.5 10.5 1.1-8.8-.5-29.2-3-38.5a50 50 0 0 0-21.7-30.5l-4.8-2.8 3.4-2.1c5.4-3.3 7-6.5 6.5-12.6-.4-4.3-.1-5.5 1.4-6.4 2.6-1.6 5.8-8.5 5.8-12.6 0-4.5-2.2-8.8-7.1-14.2l-3.8-4.1.1-9.4c.2-11.2-.8-13.5-8.8-20.5-5.1-4.5-5.7-5.5-7.1-11.4-2.6-11.7-7.8-17.7-18.1-21.3-2.4-.9-6.1-3.1-8.3-4.9a26 26 0 0 0-25.4-4.3c-4.2 1.3-5.5 1.3-10.4 0-6.5-1.6-6.2-1.6-12.4 0m14.7 33.4c4.2 4.5 9.1 7.4 11.8 7 1.7-.2 3 .7 5 3.3 1.5 2.1 4.8 4.7 7.7 6 4.4 2.1 5.1 3 6.6 7.4q5.2 15.4 12.6 9.1c3.9-3.3 8.2-3.4 11.4-.1 2 1.9 2.5 3.4 2.5 7.6 0 9.8-6.9 17.2-14.4 15.3-2.3-.5-2.6-.3-2.6 1.9 0 1.3-1.4 5.2-3.2 8.6-3.1 6.1-3.2 6.3-1.9 12.4 1.6 7.7 2.6 9.7 5.1 9.7s2.5 1.1.6 4.8c-5.8 11.1-22.6 16.8-33.4 11.3-5.1-2.6-7.2-5.6-7.1-10.1 0-3.1.1-3.2.9-1.3 1.1 2.8 3 3 3 .3q0-1.9 2.8-2.6c4.7-1 7.4-2.4 6.9-3.7-.2-.6-1.1-1-1.8-.8a35.4 35.4 0 0 1-41.6-18.6c-5.1-9.5-6.4-15.5-7-31.5l-.6-14.6 5-5a36 36 0 0 0 6.4-8.1q1.3-3 4.2-3.5c1.9-.4 5.2-3 9.1-7l6.1-6.5 1.4 2.7c.7 1.5 2.7 4.2 4.5 6" />
      <path d="M68.5 63.9c-1.5 2.5 8.1 6.7 13.6 5.9 3.9-.5 2.8-2.2-2-3-2.4-.4-5.4-1.4-6.7-2.3-2.7-1.7-4-1.9-4.9-.6m-20.9 3c-.9 1-3.4 2.6-5.6 3.6q-5.8 2.5-3 4c1.1.7 7.8-2 10.2-4.2 1.8-1.6 2.5-5.3 1-5.3q-1 .1-2.6 1.9m27.6 12.3c-1.9 1.9-1.4 6.3.8 8.3 1.9 1.7 2.1 1.7 4 0 2.4-2.2 2.5-4.3.4-7.3q-2.5-3.7-5.2-1m-30 3c-1.7 1.7-1.5 7.3.4 8.9 3.3 2.7 7.2-2.9 5-7.2-1.3-2.8-3.6-3.5-5.4-1.7M57 90.6c-3.3 7.7-3.5 9.9-1 12.4 2.3 2.3 6.5 2.4 6.5.1q-.1-1.3-1.9-1.7c-3.7-.5-4-2.1-1.7-8 2.8-7.5 1.1-10-1.9-2.8m9.3 22.5c-2.4 1.2-4.3 2.7-4.3 3.5 0 1.8 1.4 1.8 5.2-.2a20 20 0 0 1 11.7-1.2c2.9.7 2-2-1-3.1-4.6-1.6-6.8-1.4-11.6 1M45 179.5c-.5 1.4-1.5 6.5-2.1 11.3-1.3 10.4.5 24.7 3.1 24.7 1.1 0 1.4-.8 1-3.5-.8-5.8-.6-23.1.4-29.3.6-4.1.5-5.7-.3-5.7-.6 0-1.6 1.1-2.1 2.5m83.7 2.2c-.9.8-.9 32.8 0 33.6q.6.5 2-.4c1-.9 1.3-4.4 1.3-13.8 0-16.8-.9-21.9-3.3-19.4" />
    </svg>
  );
}

const focusRingClasses =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]";

const focusRingDarkClasses =
  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E5A823]";

const NFC_CAMERA_FALLBACK_DELAY_MS = 10000;

export function TapIdExperience() {
  const prefersReducedMotion = useReducedMotion();
  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const env = useSyncExternalStore(
    subscribeDeviceEnv,
    readDeviceEnv,
    () => SERVER_ENV_SNAPSHOT
  );

  const currentUser = storedProfile ?? DEMO_USER_PROFILE;

  const [scannerMode, setScannerMode] = useState<"nfc" | "camera">("nfc");
  const [scanState, setScanState] = useState<"idle" | "scanning" | "scanned">(
    "idle"
  );
  const [scannedStudent, setScannedStudent] = useState<TapIdStudent | null>(
    null
  );
  const [scannedRawTag, setScannedRawTag] = useState<ScannedRawTag | null>(
    null
  );
  const [nfcSerialNote, setNfcSerialNote] = useState<string | null>(null);
  const [nfcRuntimeException, setNfcRuntimeException] =
    useState<NfcExceptionState | null>(null);
  const [lookingUpTag, setLookingUpTag] = useState(false);
  const [linkingTag, setLinkingTag] = useState(false);
  const [linkTagError, setLinkTagError] = useState<string | null>(null);
  const [nfcNeedsTap, setNfcNeedsTap] = useState(false);
  const [nfcTimedOut, setNfcTimedOut] = useState(false);
  const [nfcAttemptKey, setNfcAttemptKey] = useState(0);

  // Camera ID scanner state
  const [cameraFacing, setCameraFacing] = useState<"environment" | "user">(
    "environment"
  );
  const [cameraStatus, setCameraStatus] = useState<
    "idle" | "starting" | "live" | "error"
  >("idle");
  const [cameraErrorMessage, setCameraErrorMessage] = useState<string | null>(
    null
  );
  const [cameraVerifying, setCameraVerifying] = useState(false);
  const [cameraProgress, setCameraProgress] = useState<string>("");
  const [cameraRejection, setCameraRejection] =
    useState<HauScanVerificationFailure | null>(null);
  const [cameraVerified, setCameraVerified] =
    useState<HauScanVerificationSuccess | null>(null);
  const [cameraRetryNonce, setCameraRetryNonce] = useState(0);

  const [connectedMap, setConnectedMap] = useState<Record<string, boolean>>({});
  const [musicTwinOpen, setMusicTwinOpen] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [copyAnnouncement, setCopyAnnouncement] = useState("");

  const abortControllerRef = useRef<AbortController | null>(null);
  const copyTimerRef = useRef<number | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const stopCameraStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      stopCameraStream();
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, [stopCameraStream]);

  const activeNfcModal: NfcExceptionState | null = nfcRuntimeException;

  const handleCloseNfcModal = useCallback(() => {
    playAsmrSfx("click");
    setNfcRuntimeException(null);
  }, []);

  const handleSwitchToCamera = useCallback(() => {
    playAsmrSfx("click");
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setScanState("idle");
    setNfcRuntimeException(null);
    setNfcTimedOut(false);
    setNfcNeedsTap(false);
    setCameraRejection(null);
    setCameraVerified(null);
    setCameraErrorMessage(null);
    setCameraStatus("starting");
    setScannerMode("camera");
  }, []);

  // Keyboard Escape handler for the NFC Exception & Camera Rejection Modals
  useEffect(() => {
    if (!activeNfcModal && !cameraRejection) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (cameraRejection) {
          setCameraRejection(null);
          return;
        }
        handleCloseNfcModal();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeNfcModal, cameraRejection, handleCloseNfcModal]);

  // Manage live camera stream when in mobile Camera ID Scan mode
  useEffect(() => {
    const shouldRunCamera =
      env.hydrated &&
      env.isMobile &&
      scannerMode === "camera" &&
      !cameraVerified;

    if (!shouldRunCamera) {
      stopCameraStream();
      return;
    }

    let cancelled = false;

    const startStream = async () => {
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelled) {
          setCameraStatus("error");
          setCameraErrorMessage(
            "Camera access is not available in this browser. You can upload a photo of your HAU Student ID instead."
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: cameraFacing },
            width: { ideal: 1280 },
            height: { ideal: 1700 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play().catch(() => {});
        }
        if (!cancelled) {
          setCameraErrorMessage(null);
          setCameraStatus("live");
        }
      } catch {
        if (!cancelled) {
          setCameraStatus("error");
          setCameraErrorMessage(
            "Camera permission was denied or unavailable. Enable camera access in your browser settings or upload a photo of the HAU Student ID."
          );
        }
      }
    };

    void startStream();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [
    env.hydrated,
    env.isMobile,
    scannerMode,
    cameraFacing,
    cameraVerified,
    cameraRetryNonce,
    stopCameraStream,
  ]);

  async function handleCopyMobileLink() {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    let copied = false;

    try {
      if (window.navigator.clipboard?.writeText) {
        await window.navigator.clipboard.writeText(url);
        copied = true;
      }
    } catch {
      copied = false;
    }

    if (!copied) {
      try {
        const textarea = document.createElement("textarea");
        textarea.value = url;
        textarea.setAttribute("readonly", "");
        textarea.style.position = "fixed";
        textarea.style.opacity = "0";
        document.body.appendChild(textarea);
        textarea.select();
        copied = document.execCommand("copy");
        document.body.removeChild(textarea);
      } catch {
        copied = false;
      }
    }

    if (copied) {
      playAsmrSfx("click");
      setLinkCopied(true);
      setCopyAnnouncement("Page link copied. Open it on your mobile device.");
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => {
        setLinkCopied(false);
        setCopyAnnouncement("");
        copyTimerRef.current = null;
      }, 2500);
    } else {
      setCopyAnnouncement(
        "Could not copy link automatically. Copy the page address from your browser bar."
      );
    }
  }

  const startNfcScan = useCallback(
    async (options?: { silentGestureError?: boolean }) => {
      if (!env.nfcSupported) {
        if (!options?.silentGestureError) {
          playAsmrSfx("click");
          setNfcRuntimeException({
            title: "NFC scanning isn't supported in this browser",
            message:
              "This mobile browser does not expose Web NFC hardware reading. Use your camera to scan an official Holy Angel University Student ID instead.",
          });
        }
        return;
      }

      const win = window as WindowWithNdef;
      if (!win.NDEFReader) {
        if (options?.silentGestureError) {
          setNfcNeedsTap(true);
          return;
        }
        setNfcRuntimeException({
          title: "NFC scanning isn't supported in this browser",
          message:
            "Web NFC is unavailable here. Use your camera to scan an official HAU Student ID instead.",
        });
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      if (!options?.silentGestureError) {
        playAsmrSfx("tap");
      }
      setNfcRuntimeException(null);
      setNfcSerialNote(null);
      setNfcNeedsTap(false);
      setNfcTimedOut(false);
      setNfcAttemptKey((prev) => prev + 1);
      setScannedStudent(null);
      setScannedRawTag(null);
      setCameraVerified(null);
      setMusicTwinOpen(false);

      try {
        const reader = new win.NDEFReader();

        const cleanupListeners = () => {
          reader.removeEventListener?.("reading", onReading);
          reader.removeEventListener?.("readingerror", onReadingError);
        };

        const onReading = async (event: WebNdefReadingEvent) => {
          if (abortControllerRef.current !== controller) return;
          cleanupListeners();
          abortControllerRef.current = null;
          controller.abort();

          const textPayload = decodeNdefText(event.message?.records ?? []);
          const serial = event.serialNumber?.trim() ?? "";
          setLinkTagError(null);
          setNfcTimedOut(false);
          setLookingUpTag(true);

        try {
          const res = await fetch(
            `/api/tap-id?serial=${encodeURIComponent(serial)}&payload=${encodeURIComponent(textPayload)}`,
            { cache: "no-store" }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              ok?: boolean;
              student?: TapIdStudent | null;
              isOwnProfile?: boolean;
              connected?: boolean;
            };
            playAsmrSfx("congrats");
            if (data.ok && data.student) {
              setNfcSerialNote(
                data.isOwnProfile
                  ? "Your Verified HAU ID"
                  : serial
                    ? `NFC Serial ${serial}`
                    : "Phone NFC Tag Verified"
              );
              setScannedStudent(data.student);
              setScannedRawTag(null);
              if (data.connected) {
                const matchedId = data.student.id;
                setConnectedMap((prev) => ({ ...prev, [matchedId]: true }));
              }
            } else {
              setNfcSerialNote(null);
              setScannedStudent(null);
              setScannedRawTag({
                serialNumber: serial || "Unknown serial",
                payloadText: textPayload || null,
              });
            }
          } else {
            const matched = matchStudentFromNfc(textPayload, serial);
            playAsmrSfx("congrats");
            if (matched) {
              setNfcSerialNote(
                serial ? `NFC Serial ${serial}` : "Phone NFC Tag Verified"
              );
              setScannedStudent(matched);
              setScannedRawTag(null);
            } else {
              setNfcSerialNote(null);
              setScannedStudent(null);
              setScannedRawTag({
                serialNumber: serial || "Unknown serial",
                payloadText: textPayload || null,
              });
            }
          }
        } catch {
          const matched = matchStudentFromNfc(textPayload, serial);
          playAsmrSfx("congrats");
          if (matched) {
            setNfcSerialNote(
              serial ? `NFC Serial ${serial}` : "Phone NFC Tag Verified"
            );
            setScannedStudent(matched);
            setScannedRawTag(null);
          } else {
            setNfcSerialNote(null);
            setScannedStudent(null);
            setScannedRawTag({
              serialNumber: serial || "Unknown serial",
              payloadText: textPayload || null,
            });
          }
        } finally {
          setLookingUpTag(false);
          setScanState("scanned");
        }
      };

      const onReadingError = () => {
        if (abortControllerRef.current !== controller) return;
        cleanupListeners();
        abortControllerRef.current = null;
        setScanState("idle");
        setNfcRuntimeException({
          title: "Could not read that NFC tag",
          message:
            "Hold the HAU student ID steady against the back of your phone, or use Camera ID Scan instead.",
        });
      };

      controller.signal.addEventListener("abort", cleanupListeners, {
        once: true,
      });

      // Attach listeners BEFORE scan() resolves so immediate tag reads are never missed
      reader.addEventListener("reading", onReading);
      reader.addEventListener("readingerror", onReadingError);

      await reader.scan({ signal: controller.signal });
      if (
        controller.signal.aborted ||
        abortControllerRef.current !== controller
      ) {
        cleanupListeners();
        return;
      }

      setScanState("scanning");
    } catch (error) {
      if (abortControllerRef.current !== controller) {
        return;
      }
      abortControllerRef.current = null;
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setScanState("idle");
      if (options?.silentGestureError) {
        setNfcNeedsTap(true);
        return;
      }
      setNfcRuntimeException({
        title: "NFC scanning couldn't start",
        message:
          "Make sure NFC is enabled in your phone settings and browser permission is allowed, or switch to Camera ID Scan.",
      });
    }
  },
  [env.nfcSupported]
);

  const handleSwitchToNfc = useCallback(() => {
    playAsmrSfx("click");
    stopCameraStream();
    setCameraStatus("idle");
    setCameraRejection(null);
    setCameraVerified(null);
    setCameraErrorMessage(null);
    setCameraProgress("");
    setNfcTimedOut(false);
    setNfcNeedsTap(false);
    setNfcAttemptKey((prev) => prev + 1);
    setScannerMode("nfc");
    if (env.nfcSupported) {
      void startNfcScan();
    }
  }, [env.nfcSupported, startNfcScan, stopCameraStream]);

  // Auto-start NFC listening silently via microtask to preserve transient user activation
  useEffect(() => {
    const isShowingResult =
      (scannerMode === "nfc" && scanState === "scanned") ||
      Boolean(cameraVerified);
    if (
      !env.hydrated ||
      !env.isMobile ||
      !env.nfcSupported ||
      scannerMode !== "nfc" ||
      scanState !== "idle" ||
      isShowingResult ||
      nfcNeedsTap
    ) {
      return;
    }

    let cancelled = false;
    void Promise.resolve().then(() => {
      if (!cancelled) {
        void startNfcScan({ silentGestureError: true });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [
    env.hydrated,
    env.isMobile,
    env.nfcSupported,
    scannerMode,
    scanState,
    cameraVerified,
    nfcNeedsTap,
    startNfcScan,
  ]);

  // If Chrome blocked silent auto-start (gesture required), activate NFC on the user's very next tap inside the panel
  useEffect(() => {
    const isShowingResult =
      (scannerMode === "nfc" && scanState === "scanned") ||
      Boolean(cameraVerified);
    if (
      !env.hydrated ||
      !env.isMobile ||
      !env.nfcSupported ||
      scannerMode !== "nfc" ||
      scanState !== "idle" ||
      isShowingResult ||
      !nfcNeedsTap
    ) {
      return;
    }

    const handleFirstGesture = (event: MouseEvent) => {
      const target = event.target as Element | null;
      if (!target) return;
      if (
        target.closest("#tab-camera") ||
        target.closest("a[href]") ||
        target.closest('[role="dialog"]') ||
        target.closest("nav")
      ) {
        return;
      }
      const panel = target.closest("#tap-nfc-panel");
      if (!panel) return;
      void startNfcScan();
    };

    document.addEventListener("click", handleFirstGesture, { capture: true });
    return () => {
      document.removeEventListener("click", handleFirstGesture, {
        capture: true,
      });
    };
  }, [
    env.hydrated,
    env.isMobile,
    env.nfcSupported,
    scannerMode,
    scanState,
    cameraVerified,
    nfcNeedsTap,
    startNfcScan,
  ]);

  // If no NFC tag is detected after a long period, prompt to use camera instead
  useEffect(() => {
    const isShowingResult =
      (scannerMode === "nfc" && scanState === "scanned") ||
      Boolean(cameraVerified);
    if (
      !env.hydrated ||
      !env.isMobile ||
      scannerMode !== "nfc" ||
      isShowingResult ||
      lookingUpTag
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      setNfcTimedOut(true);
    }, NFC_CAMERA_FALLBACK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [
    env.hydrated,
    env.isMobile,
    scannerMode,
    scanState,
    cameraVerified,
    lookingUpTag,
    nfcAttemptKey,
  ]);

  async function handleCaptureAndVerify() {
    const video = videoRef.current;
    if (!video || cameraVerifying) return;

    playAsmrSfx("tap");
    setCameraRejection(null);
    setCameraVerifying(true);
    setCameraProgress("Checking HAU ID layout...");

    const result = await verifyHauIdFromVideo(video, (stage) => {
      setCameraProgress(stage);
    });

    setCameraVerifying(false);
    setCameraProgress("");

    if (result.accepted) {
      playAsmrSfx("congrats");
      stopCameraStream();
      setCameraStatus("idle");
      setCameraVerified(result);
      setCameraRejection(null);
    } else {
      setCameraRejection(result);
    }
  }

  async function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file || cameraVerifying) return;

    playAsmrSfx("tap");
    setCameraRejection(null);
    setCameraVerifying(true);
    setCameraProgress("Checking HAU ID layout...");

    const result = await verifyHauIdFromFile(file, (stage) => {
      setCameraProgress(stage);
    });

    setCameraVerifying(false);
    setCameraProgress("");

    if (result.accepted) {
      playAsmrSfx("congrats");
      stopCameraStream();
      setCameraStatus("idle");
      setCameraVerified(result);
      setCameraRejection(null);
    } else {
      setCameraRejection(result);
    }
  }

  function handleFlipCamera() {
    playAsmrSfx("click");
    setCameraStatus("starting");
    setCameraFacing((prev) => (prev === "environment" ? "user" : "environment"));
  }

  function handleRetryCamera() {
    playAsmrSfx("click");
    setCameraErrorMessage(null);
    setCameraStatus("starting");
    setCameraRetryNonce((prev) => prev + 1);
  }

  async function handleLinkCurrentTagToMyProfile() {
    const serial = scannedRawTag?.serialNumber?.trim();
    if (!serial || serial === "Unknown serial" || linkingTag) return;

    playAsmrSfx("tap");
    setLinkingTag(true);
    setLinkTagError(null);

    try {
      const res = await fetch("/api/tap-id", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ serialNumber: serial }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        profile?: typeof currentUser;
        student?: TapIdStudent;
        error?: string;
      };
      if (!res.ok || !data.ok || !data.profile || !data.student) {
        setLinkTagError(
          data.error ?? "Could not link this HAU ID right now."
        );
        return;
      }

      saveStoredProfile(data.profile);
      playAsmrSfx("congrats");
      setNfcSerialNote("Your Verified HAU ID");
      setScannedStudent(data.student);
      setScannedRawTag(null);
      setLinkTagError(null);
    } catch {
      setLinkTagError("Network error while linking your HAU ID. Please try again.");
    } finally {
      setLinkingTag(false);
    }
  }

  const handleResetScanner = useCallback(() => {
    playAsmrSfx("click");
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    setScanState("idle");
    setScannedStudent(null);
    setScannedRawTag(null);
    setCameraVerified(null);
    setCameraRejection(null);
    setCameraProgress("");
    setMusicTwinOpen(false);
    setNfcSerialNote(null);
    setLinkTagError(null);
    setLookingUpTag(false);
    setNfcTimedOut(false);
    setNfcNeedsTap(false);
    setNfcAttemptKey((prev) => prev + 1);
    if (scannerMode === "camera") {
      setCameraStatus("starting");
      setCameraRetryNonce((prev) => prev + 1);
    } else if (env.nfcSupported) {
      void startNfcScan();
    }
  }, [env.nfcSupported, scannerMode, startNfcScan]);

  function handleToggleConnect(targetId: string) {
    playAsmrSfx("select");
    const targetStudent =
      activeStudent && activeStudent.id === targetId ? activeStudent : null;
    const prevConnected = Boolean(connectedMap[targetId]);
    const nextConnected = !prevConnected;

    setConnectedMap((prev) => ({
      ...prev,
      [targetId]: nextConnected,
    }));

    if (targetStudent?.email && !targetStudent.isOwnProfile) {
      void fetch("/api/profile/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetEmail: targetStudent.email }),
      })
        .then(async (res) => {
          if (!res.ok) {
            setConnectedMap((prev) => ({
              ...prev,
              [targetId]: prevConnected,
            }));
          }
        })
        .catch(() => {
          setConnectedMap((prev) => ({
            ...prev,
            [targetId]: prevConnected,
          }));
        });
    }
  }

  function handleToggleMusicTwin() {
    playAsmrSfx("select");
    setMusicTwinOpen((prev) => !prev);
  }

  const matchedCameraStudent = cameraVerified?.matchedSeedId
    ? SEED_TAP_STUDENTS.find((s) => s.id === cameraVerified.matchedSeedId) ??
      null
    : null;

  const activeStudent = scannedStudent ?? matchedCameraStudent;
  const activeCollegeMeta = activeStudent
    ? HAU_COLLEGES.find((c) => c.code === activeStudent.college)
    : cameraVerified?.collegeCode
      ? HAU_COLLEGES.find((c) => c.code === cameraVerified.collegeCode)
      : undefined;

  const activeConnectKey = activeStudent
    ? activeStudent.id
    : cameraVerified
      ? `cam-${cameraVerified.studentNumber ?? cameraVerified.studentName}`
      : "";
  const isConnected = activeConnectKey
    ? Boolean(connectedMap[activeConnectKey])
    : false;
  const userTag = currentUser.rfidTagId || "HAU-2026-0418";
  const isUserTagUnlinked =
    !currentUser.rfidTagId || currentUser.rfidTagId === "HAU-2026-0418";

  const showResultCard =
    (scannerMode === "nfc" && scanState === "scanned") ||
    Boolean(cameraVerified);

  const isFullScreenProfileOpen = Boolean(
    showResultCard && (activeStudent || cameraVerified)
  );

  // Lock background scroll while the full-screen verified profile is open
  useEffect(() => {
    if (!isFullScreenProfileOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isFullScreenProfileOpen]);

  // Allow Escape key to dismiss the full-screen verified profile
  useEffect(() => {
    if (!isFullScreenProfileOpen || activeNfcModal || cameraRejection) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        handleResetScanner();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isFullScreenProfileOpen,
    activeNfcModal,
    cameraRejection,
    handleResetScanner,
  ]);

  const cameraCollegeLabel =
    cameraVerified?.collegeCode && activeCollegeMeta
      ? `${cameraVerified.collegeCode} · ${activeCollegeMeta.name}`
      : cameraVerified?.collegeName ?? "Holy Angel University";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-4xl flex-col overflow-x-clip px-3.5 py-4 sm:px-6 md:min-h-dvh md:py-5">
      {/* Top Editorial Header */}
      <header className="mb-4 flex flex-col gap-3 border-b border-zinc-200 pb-4 sm:flex-row sm:items-end sm:justify-between md:mb-4 md:pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
            Tap ID Connect
          </h1>
          <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-zinc-700 sm:text-base">
            Tap physical HAU student IDs via phone NFC or scan with your camera
            to verify Angelites and connect.
          </p>
        </div>

        <div className="inline-flex max-w-full min-w-0 shrink-0 items-center gap-3 rounded-2xl border border-zinc-200 bg-white px-3.5 py-2.5 shadow-xs sm:px-4 sm:py-3">
          <Image
            src={currentUser.avatarUrl || DEMO_USER_PROFILE.avatarUrl}
            alt={`${currentUser.firstName} ${currentUser.lastName}`}
            width={40}
            height={40}
            unoptimized
            className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
          />
          <div className="min-w-0 leading-tight">
            <p className="text-xs font-medium text-zinc-700">Your Active Tag</p>
            <p className="mt-0.5 truncate text-sm font-semibold text-zinc-950 tabular-nums">
              {isUserTagUnlinked ? "Tap your ID to link" : userTag}
            </p>
          </div>
        </div>
      </header>

      {/* Live announcement for copy link action */}
      <p role="status" aria-live="polite" className="sr-only">
        {copyAnnouncement}
      </p>

      {/* Pre-hydration placeholder matching card footprint */}
      {!env.hydrated && (
        <section
          aria-busy="true"
          aria-label="Checking device compatibility"
          className="rounded-3xl border border-zinc-200 bg-white px-6 py-14 text-center shadow-xs sm:px-10"
        >
          <div className="mx-auto h-16 w-16 animate-pulse rounded-2xl bg-zinc-100" />
          <div className="mx-auto mt-6 h-6 w-64 max-w-full animate-pulse rounded-lg bg-zinc-100" />
          <div className="mx-auto mt-3 h-4 w-80 max-w-full animate-pulse rounded-lg bg-zinc-100" />
        </section>
      )}

      {/* Desktop State — Mobile-Only Enforcement (Open Editorial Layout) */}
      {env.hydrated && !env.isMobile && (
        <section
          aria-labelledby="tap-desktop-heading"
          className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-center justify-center px-2 py-4 text-center"
        >
          <SadIllustration className="mx-auto h-24 w-auto text-zinc-950" />

          <h2
            id="tap-desktop-heading"
            className="mt-4 text-2xl font-bold tracking-tight text-zinc-950"
          >
            Try Tap ID Connect on mobile
          </h2>

          <p className="mt-1.5 inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-[#7B1113]">
            <MonitorOff
              className="h-4 w-4"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <span>Not available on desktop</span>
          </p>

          <p className="mx-auto mt-2.5 max-w-lg text-sm leading-relaxed text-zinc-700">
            Tap ID Connect requires a mobile device with built-in NFC hardware
            or a mobile camera to verify HAU student IDs and is not available on
            desktop. Open HAUmeyt on your phone to scan student IDs in person.
          </p>

          <div className="mx-auto mt-6 grid w-full max-w-2xl grid-cols-1 gap-4 border-y border-zinc-200 py-4 sm:grid-cols-3 sm:gap-0 sm:divide-x sm:divide-zinc-200">
            <div className="flex flex-col items-center px-5 text-center">
              <Smartphone
                className="h-5 w-5 text-[#7B1113]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h3 className="mt-2.5 text-sm font-semibold text-zinc-950">
                NFC-enabled phone
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                Turn on NFC in your phone settings.
              </p>
            </div>

            <div className="flex flex-col items-center px-5 text-center">
              <Wifi
                className="h-5 w-5 text-[#7B1113]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h3 className="mt-2.5 text-sm font-semibold text-zinc-950">
                Android Chrome
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                Or use Camera ID Scan on any phone.
              </p>
            </div>

            <div className="flex flex-col items-center px-5 text-center">
              <BadgeCheck
                className="h-5 w-5 text-[#7B1113]"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h3 className="mt-2.5 text-sm font-semibold text-zinc-950">
                HAU Student ID
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-zinc-700">
                Official gold and maroon HAU IDs only.
              </p>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleCopyMobileLink}
              className={cn(
                "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-6 text-sm font-semibold text-white transition hover:bg-[#5E0D0F]",
                focusRingClasses
              )}
            >
              {linkCopied ? (
                <>
                  <Check
                    className="h-4 w-4"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span>Link copied</span>
                </>
              ) : (
                <>
                  <Copy
                    className="h-4 w-4"
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span>Copy link for mobile</span>
                </>
              )}
            </button>

            <Link
              href="/"
              className={cn(
                "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-400 bg-white px-6 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-50",
                focusRingClasses
              )}
            >
              <ArrowLeft
                className="h-4 w-4"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span>Back to Feed</span>
            </Link>
          </div>
        </section>
      )}

      {/* Mobile State — Unified Hardware & Optical ID Scanner */}
      {env.hydrated && env.isMobile && (
        <div className="space-y-4 pb-6">
          {/* Hidden file input for photo upload fallback */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileSelected}
            className="sr-only"
            aria-label="Upload HAU Student ID photo"
          />

          <AnimatePresence mode="wait">
            {!showResultCard && scannerMode === "nfc" && (
              <motion.section
                key="mobile-nfc-scanner"
                id="tap-nfc-panel"
                aria-labelledby="tap-nfc-scanner-heading"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }
                }
                transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                className="overflow-hidden rounded-3xl border border-zinc-200 bg-white px-4 pt-6 pb-8 text-center shadow-xs"
              >
                {/* 3D Matte-Black Hardware RFID Reader Stage */}
                <button
                  type="button"
                  onClick={() => {
                    if (!env.nfcSupported || scanState !== "scanning" || nfcNeedsTap) {
                      void startNfcScan();
                    }
                  }}
                  aria-label={
                    lookingUpTag
                      ? "Checking HAU profile for tapped ID"
                      : !env.nfcSupported
                        ? "NFC unavailable. Tap for options."
                        : scanState === "scanning"
                          ? "NFC scanner active. Hold your HAU ID near the back of your phone."
                          : "Tap to start NFC scanner"
                  }
                  className={cn(
                    "block w-full cursor-pointer rounded-2xl bg-white transition active:scale-[0.99]",
                    focusRingClasses
                  )}
                >
                  <RfidReaderCanvas
                    scanState={scanState}
                    nfcSupported={env.nfcSupported}
                  />
                </button>

                {/* Minimalist Instructions & Delayed Camera Fallback */}
                <div className="px-2 pt-3 text-center">
                  <div aria-live="polite">
                    <h2
                      id="tap-nfc-scanner-heading"
                      className="text-xl font-bold tracking-tight text-zinc-950"
                    >
                      {lookingUpTag
                        ? "Checking HAU profile..."
                        : scanState === "scanning"
                          ? "Hold HAU ID near your phone"
                          : nfcNeedsTap
                            ? "Tap scanner to activate NFC"
                            : "Tap HAU Student ID"}
                    </h2>
                    <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-zinc-700">
                      {lookingUpTag
                        ? "Looking up the linked Angelite profile for this ID."
                        : scanState === "scanning"
                          ? "Scanner is active. Hold your physical HAU ID against the back of your phone."
                          : nfcNeedsTap
                            ? "Tap anywhere on the scanner above, then hold your HAU ID behind your phone."
                            : "Hold your physical HAU ID card against the back of your phone."}
                    </p>
                  </div>

                  <AnimatePresence>
                    {nfcTimedOut && !lookingUpTag && (
                      <motion.div
                        key="camera-fallback-prompt"
                        initial={
                          prefersReducedMotion ? false : { opacity: 0, y: 6 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        exit={
                          prefersReducedMotion
                            ? { opacity: 0 }
                            : { opacity: 0, y: 4 }
                        }
                        transition={{
                          duration: prefersReducedMotion ? 0 : 0.22,
                        }}
                        className="mt-6 flex flex-col items-center gap-2.5"
                      >
                        <p className="text-xs font-medium text-zinc-600">
                          Not detecting your ID?
                        </p>
                        <button
                          type="button"
                          onClick={handleSwitchToCamera}
                          className={cn(
                            "inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-6 text-sm font-semibold text-white transition hover:bg-[#5E0D0F]",
                            focusRingClasses
                          )}
                        >
                          <Camera
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>Use camera instead</span>
                        </button>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.section>
            )}

            {!showResultCard && scannerMode === "camera" && (
              <motion.section
                key="mobile-camera-scanner"
                id="tap-camera-panel"
                aria-labelledby="tap-camera-scanner-heading"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }
                }
                transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                className="overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-xs"
              >
                {/* Camera Scanner Top Header (Light High-Contrast) */}
                <div className="flex items-center justify-between gap-2 border-b border-zinc-200 bg-zinc-50 px-3 py-3 sm:px-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={handleSwitchToNfc}
                      aria-label="Back to NFC scanner"
                      className={cn(
                        "inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl text-zinc-900 transition hover:bg-zinc-200/70",
                        focusRingClasses
                      )}
                    >
                      <ArrowLeft
                        className="h-5 w-5"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                    <div className="min-w-0">
                      <h2
                        id="tap-camera-scanner-heading"
                        className="truncate text-sm font-bold text-zinc-950"
                      >
                        Scan HAU Student ID
                      </h2>
                      <p
                        aria-live="polite"
                        className="mt-0.5 text-xs font-medium text-zinc-700"
                      >
                        {cameraVerifying
                          ? cameraProgress || "Analyzing ID..."
                          : cameraStatus === "live"
                            ? "Align front of HAU ID inside the frame"
                            : cameraStatus === "starting"
                              ? "Starting camera..."
                              : "Enable camera or upload an ID photo"}
                      </p>
                    </div>
                  </div>

                  {cameraStatus === "live" && (
                    <button
                      type="button"
                      onClick={handleFlipCamera}
                      aria-label="Switch camera"
                      className={cn(
                        "inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-400 bg-white text-zinc-950 transition hover:bg-zinc-100",
                        focusRingClasses
                      )}
                    >
                      <SwitchCamera
                        className="h-5 w-5"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                    </button>
                  )}
                </div>

                {/* Live 4:5 Optical Viewfinder (fits cleanly above bottom nav) */}
                <div className="relative aspect-[4/5] max-h-[52dvh] w-full overflow-hidden bg-zinc-950">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className={cn(
                      "h-full w-full object-cover",
                      cameraStatus === "live" ? "opacity-100" : "opacity-0"
                    )}
                  />

                  {/* Darkened Mask & Clean CR80 Portrait Alignment Frame */}
                  {cameraStatus === "live" && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <div className="relative aspect-[54/86] h-[82%] max-w-[76%] rounded-2xl shadow-[0_0_0_9999px_rgba(9,9,11,0.58)]">
                        {/* Gold Top Corner Brackets */}
                        <span className="absolute -top-0.5 -left-0.5 h-8 w-8 rounded-tl-2xl border-t-4 border-l-4 border-[#E5A823]" />
                        <span className="absolute -top-0.5 -right-0.5 h-8 w-8 rounded-tr-2xl border-t-4 border-r-4 border-[#E5A823]" />
                        {/* Maroon/Rose Bottom Corner Brackets */}
                        <span className="absolute -bottom-0.5 -left-0.5 h-8 w-8 rounded-bl-2xl border-b-4 border-l-4 border-[#E11D48]" />
                        <span className="absolute -right-0.5 -bottom-0.5 h-8 w-8 rounded-br-2xl border-r-4 border-b-4 border-[#E11D48]" />

                        {/* Subtle High-Contrast Guide Pill */}
                        <div className="absolute inset-x-0 top-3 flex justify-center px-2">
                          <span className="rounded-full bg-zinc-950/80 px-3 py-1 text-[11px] font-semibold tracking-wide text-white">
                            Front of HAU ID
                          </span>
                        </div>

                        {/* Animated Horizontal Scan Line (only while verifying) */}
                        {cameraVerifying && !prefersReducedMotion && (
                          <motion.div
                            initial={{ top: "12%" }}
                            animate={{ top: ["10%", "88%", "10%"] }}
                            transition={{
                              duration: 1.15,
                              repeat: Infinity,
                              ease: "easeInOut",
                            }}
                            className="absolute right-2 left-2 h-0.5 bg-gradient-to-r from-transparent via-[#E5A823] to-transparent shadow-[0_0_14px_rgba(229,168,35,0.95)]"
                          />
                        )}
                      </div>
                    </div>
                  )}

                  {/* Starting / Error Fallback Overlay */}
                  {cameraStatus !== "live" && (
                    <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
                      {cameraStatus === "starting" ? (
                        <>
                          <Loader2
                            className="h-9 w-9 animate-spin text-[#E5A823]"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <p className="mt-4 text-sm font-medium text-zinc-200">
                            Opening camera viewfinder...
                          </p>
                        </>
                      ) : (
                        <>
                          <div
                            aria-hidden="true"
                            className="flex h-16 w-16 items-center justify-center rounded-2xl border border-zinc-700 bg-zinc-800 text-zinc-100"
                          >
                            <Camera className="h-8 w-8" strokeWidth={1.5} />
                          </div>
                          <p className="mt-4 max-w-xs text-sm leading-relaxed text-zinc-200">
                            {cameraErrorMessage ??
                              "Allow camera access to scan the front of an official HAU Student ID."}
                          </p>
                          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                            <button
                              type="button"
                              onClick={handleRetryCamera}
                              className={cn(
                                "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-5 text-sm font-semibold text-white transition hover:bg-[#931619]",
                                focusRingDarkClasses
                              )}
                            >
                              <Camera
                                className="h-4 w-4"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>Enable Camera</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => fileInputRef.current?.click()}
                              className={cn(
                                "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-600 bg-zinc-800 px-5 text-sm font-semibold text-white transition hover:bg-zinc-700",
                                focusRingDarkClasses
                              )}
                            >
                              <Upload
                                className="h-4 w-4"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>Upload ID Photo</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                  {/* Verifying Overlay */}
                  {cameraVerifying && (
                    <div
                      aria-live="polite"
                      className="absolute inset-x-4 bottom-4 flex items-center justify-center gap-2.5 rounded-2xl border border-[#E5A823]/40 bg-zinc-950/90 px-4 py-3 text-sm font-semibold text-white backdrop-blur-xs"
                    >
                      <Loader2
                        className="h-4 w-4 shrink-0 animate-spin text-[#E5A823]"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>{cameraProgress || "Verifying HAU ID..."}</span>
                    </div>
                  )}
                </div>

                {/* Bottom Optical Scanner Controls (Light High-Contrast) */}
                <div className="space-y-3 bg-white p-4 pb-5">
                  <p className="text-center text-xs leading-relaxed text-zinc-700">
                    Place the front of your HAU Student ID in good lighting.
                  </p>

                  <div className="flex flex-col gap-2.5 pt-1">
                    <button
                      type="button"
                      disabled={cameraVerifying || cameraStatus !== "live"}
                      onClick={handleCaptureAndVerify}
                      className={cn(
                        "inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-6 text-sm font-semibold text-white transition hover:bg-[#5E0D0F] disabled:cursor-not-allowed disabled:opacity-50",
                        focusRingClasses
                      )}
                    >
                      {cameraVerifying ? (
                        <>
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>Verifying ID...</span>
                        </>
                      ) : (
                        <>
                          <ScanLine
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>Capture &amp; Verify ID</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={cameraVerifying}
                      onClick={() => fileInputRef.current?.click()}
                      className={cn(
                        "inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-400 bg-white px-6 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50",
                        focusRingClasses
                      )}
                    >
                      <Upload
                        className="h-4 w-4"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>Upload ID Photo</span>
                    </button>
                  </div>
                </div>
              </motion.section>
            )}

            {/* Unlinked Real NFC Tag Card */}
            {showResultCard && !activeStudent && !cameraVerified && (
              <motion.section
                key="scanned-raw-tag"
                aria-labelledby="tap-raw-heading"
                initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={
                  prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }
                }
                transition={{ duration: prefersReducedMotion ? 0 : 0.25 }}
                className="rounded-3xl border border-zinc-200 bg-white px-6 py-10 text-center shadow-xs sm:px-10"
              >
                <div
                  aria-hidden="true"
                  className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl border border-[#7B1113]/15 bg-[#7B1113]/8 text-[#7B1113]"
                >
                  <CreditCard className="h-8 w-8" strokeWidth={1.5} />
                </div>

                <h2
                  id="tap-raw-heading"
                  className="mt-5 text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl"
                >
                  HAU NFC Tag Detected
                </h2>

                <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-zinc-700">
                  This HAU ID tag isn&apos;t linked to an Angelite profile yet.
                  If this is your physical HAU Student ID, link it once so
                  tapping it opens your profile card.
                </p>

                <dl className="mx-auto mt-6 max-w-md space-y-3 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-left">
                  <div>
                    <dt className="text-xs font-medium text-zinc-700">
                      Tag Serial Number
                    </dt>
                    <dd className="mt-0.5 text-sm font-semibold break-all text-zinc-950 tabular-nums">
                      {scannedRawTag?.serialNumber ?? "Unknown serial"}
                    </dd>
                  </div>
                  {scannedRawTag?.payloadText && (
                    <div className="border-t border-zinc-200 pt-3">
                      <dt className="text-xs font-medium text-zinc-700">
                        Tag Payload
                      </dt>
                      <dd className="mt-0.5 text-sm font-medium break-all text-zinc-900">
                        {scannedRawTag.payloadText}
                      </dd>
                    </div>
                  )}
                </dl>

                {linkTagError && (
                  <p
                    role="alert"
                    className="mx-auto mt-4 max-w-md rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-900"
                  >
                    {linkTagError}
                  </p>
                )}

                <div className="mx-auto mt-7 flex max-w-md flex-col gap-3">
                  {scannedRawTag?.serialNumber &&
                    scannedRawTag.serialNumber !== "Unknown serial" && (
                      <button
                        type="button"
                        disabled={linkingTag}
                        onClick={() => void handleLinkCurrentTagToMyProfile()}
                        className={cn(
                          "inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-7 text-sm font-semibold text-white transition hover:bg-[#5E0D0F] disabled:opacity-70",
                          focusRingClasses
                        )}
                      >
                        {linkingTag ? (
                          <Loader2
                            className="h-4 w-4 animate-spin"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                        ) : (
                          <BadgeCheck
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                        )}
                        <span>
                          {linkingTag
                            ? "Linking ID..."
                            : isUserTagUnlinked
                              ? "Link This ID to My Profile"
                              : "Update My Linked ID"}
                        </span>
                      </button>
                    )}

                  <div className="flex flex-col justify-center gap-3 sm:flex-row">
                    <button
                      type="button"
                      disabled={linkingTag}
                      onClick={handleResetScanner}
                      className={cn(
                        "inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-6 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 disabled:opacity-60",
                        focusRingClasses
                      )}
                    >
                      <RotateCcw
                        className="h-4 w-4"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>Scan Another</span>
                    </button>

                    <button
                      type="button"
                      disabled={linkingTag}
                      onClick={handleSwitchToCamera}
                      className={cn(
                        "inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-6 text-sm font-semibold text-zinc-900 transition hover:bg-zinc-50 disabled:opacity-60",
                        focusRingClasses
                      )}
                    >
                      <Camera
                        className="h-4 w-4"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <span>Try Camera ID Scan</span>
                    </button>
                  </div>
                </div>
              </motion.section>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Full-Screen Verified Profile, NFC Exception & Camera Rejection Overlays */}
      {env.hydrated && typeof document !== "undefined"
        ? createPortal(
            <>
              <AnimatePresence>
                {isFullScreenProfileOpen && (
                  <motion.div
                    key={
                      activeStudent
                        ? `fullscreen-student-${activeStudent.id}`
                        : `fullscreen-camera-${cameraVerified?.studentNumber ?? "verified"}`
                    }
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby={
                      activeStudent
                        ? "tap-verified-heading"
                        : "tap-camera-verified-heading"
                    }
                    initial={
                      prefersReducedMotion
                        ? false
                        : { opacity: 0, y: 28, scale: 0.985 }
                    }
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={
                      prefersReducedMotion
                        ? { opacity: 0 }
                        : { opacity: 0, y: 20, scale: 0.985 }
                    }
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 320, damping: 30 }
                    }
                    className="fixed inset-0 z-[75] overflow-y-auto overscroll-contain bg-white text-zinc-950"
                  >
                    <div
                      aria-hidden="true"
                      className="pointer-events-none fixed inset-x-0 top-0 h-72 bg-[radial-gradient(ellipse_at_top,rgba(123,17,19,0.09),transparent_68%)]"
                    />

                    <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-md flex-col px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                      {/* Top Bar: Verified Status / Back (left) + ID Tag (right) */}
                      <header className="flex items-center justify-between gap-3 py-1">
                        <button
                          type="button"
                          onClick={handleResetScanner}
                          aria-label="Back to scanner"
                          className={cn(
                            "inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-full pr-3 pl-2 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100",
                            focusRingClasses
                          )}
                        >
                          <ArrowLeft
                            className="h-4 w-4 text-zinc-900"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <ShieldCheck
                            className="h-4 w-4 text-emerald-700"
                            strokeWidth={1.75}
                            aria-hidden="true"
                          />
                          <span className="truncate">
                            {activeStudent
                              ? activeStudent.isOwnProfile
                                ? "Your HAU ID"
                                : "Verified"
                              : "Verified ID"}
                          </span>
                        </button>

                        {(cameraVerified?.studentNumber ??
                          activeStudent?.rfidCode) && (
                          <span
                            aria-label="Student ID tag"
                            className="inline-flex max-w-[55%] items-center rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-semibold text-zinc-900 tabular-nums"
                          >
                            <span className="truncate">
                              {cameraVerified?.studentNumber ??
                                activeStudent?.rfidCode}
                            </span>
                          </span>
                        )}
                      </header>

                      {/* Centered Profile Content */}
                      <main className="flex flex-1 flex-col items-center justify-center py-5 text-center">
                        {/* Hero Avatar with Subtle Verified Halo Pulse */}
                        <motion.div
                          initial={
                            prefersReducedMotion
                              ? false
                              : { opacity: 0, scale: 0.86 }
                          }
                          animate={{ opacity: 1, scale: 1 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : {
                                  type: "spring",
                                  stiffness: 360,
                                  damping: 26,
                                  delay: 0.06,
                                }
                          }
                          className="relative mx-auto h-32 w-32 sm:h-36 sm:w-36"
                        >
                          {!prefersReducedMotion && (
                            <motion.span
                              aria-hidden="true"
                              initial={{ opacity: 0.45, scale: 1 }}
                              animate={{
                                opacity: [0.45, 0],
                                scale: [1, 1.3],
                              }}
                              transition={{
                                duration: 2.2,
                                repeat: Infinity,
                                ease: "easeOut",
                              }}
                              className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#7B1113]/35"
                            />
                          )}
                          <Image
                            src={
                              cameraVerified?.portraitDataUrl ??
                              activeStudent?.avatarUrl ??
                              DEMO_USER_PROFILE.avatarUrl
                            }
                            alt={
                              activeStudent
                                ? `${activeStudent.firstName} ${activeStudent.lastName}`
                                : cameraVerified?.studentName ?? "Verified Angelite"
                            }
                            width={144}
                            height={144}
                            unoptimized
                            className="relative h-32 w-32 rounded-full border-4 border-white object-cover shadow-lg ring-2 ring-[#7B1113]/20 sm:h-36 sm:w-36"
                          />
                          {(activeStudent?.verifiedHau ??
                            Boolean(cameraVerified)) && (
                            <span
                              title="Verified HAU Student"
                              className="absolute right-1 bottom-1 flex h-9 w-9 items-center justify-center rounded-full border-2 border-white bg-[#7B1113] text-white shadow-sm"
                            >
                              <BadgeCheck
                                className="h-5 w-5"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </motion.div>

                        {/* Identity Stack */}
                        <motion.div
                          initial={
                            prefersReducedMotion ? false : { opacity: 0, y: 12 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : {
                                  duration: 0.28,
                                  delay: 0.12,
                                  ease: [0.22, 1, 0.36, 1],
                                }
                          }
                          className="mt-5 w-full space-y-2"
                        >
                          <h1
                            id={
                              activeStudent
                                ? "tap-verified-heading"
                                : "tap-camera-verified-heading"
                            }
                            className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl"
                          >
                            {activeStudent
                              ? `${activeStudent.firstName} ${activeStudent.lastName}`
                              : cameraVerified?.studentName}
                          </h1>

                          {activeStudent ? (
                            <p className="text-sm font-medium text-zinc-700">
                              <Link
                                href={profileHrefFromHandle(activeStudent.handle)}
                                onClick={() => playAsmrSfx("tap")}
                                className="hover:text-[#7B1113] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                              >
                                {activeStudent.handle}
                              </Link>{" "}
                              · {activeStudent.yearLevel}
                            </p>
                          ) : (
                            cameraVerified?.studentNumber && (
                              <p className="text-sm font-semibold text-zinc-700 tabular-nums">
                                Student ID: {cameraVerified.studentNumber}
                              </p>
                            )
                          )}

                          <div className="flex flex-wrap items-center justify-center gap-2 pt-0.5">
                            <span
                              className={cn(
                                "inline-flex items-center rounded-full border px-3.5 py-1 text-xs font-semibold",
                                activeCollegeMeta?.badgeBg ??
                                  "border-zinc-200 bg-zinc-100 text-zinc-900"
                              )}
                            >
                              {activeStudent
                                ? `${activeStudent.college} · ${activeStudent.course}`
                                : cameraCollegeLabel}
                            </span>
                          </div>

                          {activeStudent && (
                            <p className="inline-flex items-center justify-center gap-1.5 pt-0.5 text-sm font-medium text-zinc-700">
                              <MapPin
                                className="h-4 w-4 text-[#7B1113]"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>{activeStudent.campusSpot}</span>
                            </p>
                          )}

                          {!activeStudent && nfcSerialNote && (
                            <p className="text-xs font-medium text-zinc-600">
                              {nfcSerialNote}
                            </p>
                          )}
                        </motion.div>

                        {/* Two Stacked Full-Width Pill Buttons */}
                        <motion.div
                          initial={
                            prefersReducedMotion ? false : { opacity: 0, y: 12 }
                          }
                          animate={{ opacity: 1, y: 0 }}
                          transition={
                            prefersReducedMotion
                              ? { duration: 0 }
                              : {
                                  duration: 0.28,
                                  delay: 0.18,
                                  ease: [0.22, 1, 0.36, 1],
                                }
                          }
                          className="mt-7 w-full space-y-3"
                        >
                          {activeStudent ? (
                            <>
                              {activeStudent.isOwnProfile ? (
                                <Link
                                  href="/profile"
                                  onClick={() => playAsmrSfx("click")}
                                  className={cn(
                                    "inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#5E0D0F]",
                                    focusRingClasses
                                  )}
                                >
                                  <BadgeCheck
                                    className="h-4 w-4"
                                    strokeWidth={1.5}
                                    aria-hidden="true"
                                  />
                                  <span>Open My Profile</span>
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  aria-pressed={isConnected}
                                  onClick={() =>
                                    handleToggleConnect(activeConnectKey)
                                  }
                                  className={cn(
                                    "inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition",
                                    focusRingClasses,
                                    isConnected
                                      ? "border border-emerald-300 bg-emerald-50 text-emerald-900"
                                      : "bg-[#7B1113] text-white shadow-xs hover:bg-[#5E0D0F]"
                                  )}
                                >
                                  {isConnected ? (
                                    <>
                                      <Check
                                        className="h-4 w-4"
                                        strokeWidth={1.75}
                                        aria-hidden="true"
                                      />
                                      <span>Connected</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserPlus
                                        className="h-4 w-4"
                                        strokeWidth={1.5}
                                        aria-hidden="true"
                                      />
                                      <span>Connect</span>
                                    </>
                                  )}
                                </button>
                              )}

                              <button
                                type="button"
                                aria-expanded={musicTwinOpen}
                                aria-controls="tap-music-twin-panel"
                                onClick={handleToggleMusicTwin}
                                className={cn(
                                  "inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border px-5 text-sm font-semibold transition",
                                  focusRingClasses,
                                  musicTwinOpen
                                    ? "border-zinc-950 bg-zinc-950 text-white"
                                    : "border-zinc-300 bg-white text-zinc-900 hover:bg-zinc-50"
                                )}
                              >
                                <Music2
                                  className="h-4 w-4"
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                                <span>Music Twin</span>
                              </button>

                              {/* Collapsible Music Twin Panel */}
                              <AnimatePresence>
                                {musicTwinOpen && (
                                  <motion.div
                                    id="tap-music-twin-panel"
                                    initial={
                                      prefersReducedMotion
                                        ? false
                                        : { opacity: 0, height: 0, y: -6 }
                                    }
                                    animate={{
                                      opacity: 1,
                                      height: "auto",
                                      y: 0,
                                    }}
                                    exit={
                                      prefersReducedMotion
                                        ? { opacity: 0 }
                                        : { opacity: 0, height: 0, y: -6 }
                                    }
                                    transition={{
                                      duration: prefersReducedMotion ? 0 : 0.24,
                                      ease: [0.22, 1, 0.36, 1],
                                    }}
                                    className="overflow-hidden text-left"
                                  >
                                    <div className="mt-1 rounded-2xl border border-zinc-800 bg-zinc-950 p-5 text-white">
                                      <div className="flex flex-wrap items-center justify-between gap-3">
                                        <div className="flex items-center gap-3">
                                          <span
                                            aria-hidden="true"
                                            className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10"
                                          >
                                            <Music2
                                              className="h-5 w-5 text-amber-300"
                                              strokeWidth={1.5}
                                            />
                                          </span>
                                          <div>
                                            <p className="text-xs font-medium text-zinc-300">
                                              Music Twin Score
                                            </p>
                                            <p className="text-lg font-bold text-white tabular-nums">
                                              {activeStudent.musicMatchPercent >
                                              0
                                                ? `${activeStudent.musicMatchPercent}% Match`
                                                : "Set up Music Card"}
                                            </p>
                                          </div>
                                        </div>

                                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/35 bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200">
                                          <SpotifyIcon className="h-3.5 w-3.5" />
                                          <span>Spotify</span>
                                        </span>
                                      </div>

                                      {activeStudent.musicMatchPercent > 0 && (
                                        <div
                                          role="progressbar"
                                          aria-valuenow={
                                            activeStudent.musicMatchPercent
                                          }
                                          aria-valuemin={0}
                                          aria-valuemax={100}
                                          aria-label="Music Twin compatibility"
                                          className="mt-4 h-2 w-full overflow-hidden rounded-full bg-white/15"
                                        >
                                          <motion.div
                                            initial={
                                              prefersReducedMotion
                                                ? false
                                                : { width: 0 }
                                            }
                                            animate={{
                                              width: `${activeStudent.musicMatchPercent}%`,
                                            }}
                                            transition={{
                                              duration: prefersReducedMotion
                                                ? 0
                                                : 0.5,
                                              ease: [0.22, 1, 0.36, 1],
                                            }}
                                            className="h-full rounded-full bg-amber-300"
                                          />
                                        </div>
                                      )}

                                      <div className="mt-4 space-y-3">
                                        <div>
                                          <p className="text-xs font-medium text-zinc-300">
                                            Shared Track on Repeat
                                          </p>
                                          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-white">
                                            <Music2
                                              className="h-4 w-4 text-amber-300"
                                              strokeWidth={1.5}
                                              aria-hidden="true"
                                            />
                                            <span>
                                              {activeStudent.sharedTrack}
                                            </span>
                                          </p>
                                        </div>

                                        <div>
                                          <p className="text-xs font-medium text-zinc-300">
                                            Shared Artists
                                          </p>
                                          <div className="mt-1.5 flex flex-wrap gap-2">
                                            {activeStudent.sharedArtists.map(
                                              (artist) => (
                                                <span
                                                  key={artist}
                                                  className="rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs font-medium text-white"
                                                >
                                                  {artist}
                                                </span>
                                              )
                                            )}
                                          </div>
                                        </div>
                                      </div>

                                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/15 pt-3.5">
                                        <span className="text-xs text-zinc-300">
                                          Explore full shared playlists
                                        </span>
                                        <Link
                                          href="/music"
                                          onClick={() => playAsmrSfx("click")}
                                          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1 text-xs font-semibold text-amber-300 transition hover:text-amber-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
                                        >
                                          <span>Open Music Twin</span>
                                          <ArrowRight
                                            className="h-3.5 w-3.5"
                                            strokeWidth={1.5}
                                            aria-hidden="true"
                                          />
                                        </Link>
                                      </div>
                                    </div>
                                  </motion.div>
                                )}
                              </AnimatePresence>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                aria-pressed={isConnected}
                                onClick={() =>
                                  handleToggleConnect(activeConnectKey)
                                }
                                className={cn(
                                  "inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition",
                                  focusRingClasses,
                                  isConnected
                                    ? "border border-emerald-300 bg-emerald-50 text-emerald-900"
                                    : "bg-[#7B1113] text-white shadow-xs hover:bg-[#5E0D0F]"
                                )}
                              >
                                {isConnected ? (
                                  <>
                                    <Check
                                      className="h-4 w-4"
                                      strokeWidth={1.75}
                                      aria-hidden="true"
                                    />
                                    <span>Connected</span>
                                  </>
                                ) : (
                                  <>
                                    <UserPlus
                                      className="h-4 w-4"
                                      strokeWidth={1.5}
                                      aria-hidden="true"
                                    />
                                    <span>Connect</span>
                                  </>
                                )}
                              </button>

                              <Link
                                href="/messages"
                                onClick={() => playAsmrSfx("click")}
                                className={cn(
                                  "inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-50",
                                  focusRingClasses
                                )}
                              >
                                <MessageCircle
                                  className="h-4 w-4"
                                  strokeWidth={1.5}
                                  aria-hidden="true"
                                />
                                <span>Message</span>
                              </Link>
                            </>
                          )}
                        </motion.div>

                        {/* Bio & Interest Pills */}
                        {activeStudent && (
                          <motion.div
                            initial={
                              prefersReducedMotion
                                ? false
                                : { opacity: 0, y: 10 }
                            }
                            animate={{ opacity: 1, y: 0 }}
                            transition={
                              prefersReducedMotion
                                ? { duration: 0 }
                                : {
                                    duration: 0.28,
                                    delay: 0.24,
                                    ease: [0.22, 1, 0.36, 1],
                                  }
                            }
                            className="mt-6 w-full space-y-3"
                          >
                            <p className="mx-auto max-w-xs text-sm leading-relaxed text-zinc-700">
                              {activeStudent.bio}
                            </p>

                            {activeStudent.interests.length > 0 && (
                              <div className="flex flex-wrap justify-center gap-2">
                                {activeStudent.interests.map((interest) => (
                                  <span
                                    key={interest}
                                    className="rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1 text-xs font-medium text-zinc-800"
                                  >
                                    {interest}
                                  </span>
                                ))}
                              </div>
                            )}
                          </motion.div>
                        )}
                      </main>

                      {/* Bottom Action Bar */}
                      <motion.div
                        initial={
                          prefersReducedMotion ? false : { opacity: 0, y: 8 }
                        }
                        animate={{ opacity: 1, y: 0 }}
                        transition={
                          prefersReducedMotion
                            ? { duration: 0 }
                            : {
                                duration: 0.26,
                                delay: 0.28,
                                ease: [0.22, 1, 0.36, 1],
                              }
                        }
                        className="mt-auto pt-4"
                      >
                        {activeStudent && !activeStudent.isOwnProfile ? (
                          <div className="grid grid-cols-2 gap-2.5">
                            <Link
                              href="/messages"
                              onClick={() => playAsmrSfx("click")}
                              className={cn(
                                "inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-300 bg-white px-4 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-50",
                                focusRingClasses
                              )}
                            >
                              <MessageCircle
                                className="h-4 w-4 shrink-0"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span className="truncate">
                                Message {activeStudent.firstName}
                              </span>
                            </Link>

                            <button
                              type="button"
                              onClick={handleResetScanner}
                              className={cn(
                                "inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-full border border-[#7B1113]/30 bg-[#7B1113]/8 px-4 text-sm font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/15",
                                focusRingClasses
                              )}
                            >
                              <RotateCcw
                                className="h-4 w-4 shrink-0"
                                strokeWidth={1.5}
                                aria-hidden="true"
                              />
                              <span>Scan Another</span>
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={handleResetScanner}
                            className={cn(
                              "inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-[#7B1113]/30 bg-[#7B1113]/8 px-5 text-sm font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/15",
                              focusRingClasses
                            )}
                          >
                            <RotateCcw
                              className="h-4 w-4"
                              strokeWidth={1.5}
                              aria-hidden="true"
                            />
                            <span>Scan Another</span>
                          </button>
                        )}
                      </motion.div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {activeNfcModal && (
                  <motion.div
                    key="nfc-exception-backdrop"
                    initial={prefersReducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                    onClick={handleCloseNfcModal}
                    className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
                  >
                    <motion.div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="nfc-exception-heading"
                      aria-describedby="nfc-exception-desc"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, scale: 0.95, y: 8 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.96, y: 6 }
                      }
                      transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                      onClick={(event) => event.stopPropagation()}
                      className="relative max-h-[calc(100dvh-2rem)] w-full max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border border-zinc-200 bg-white p-5 text-center shadow-2xl sm:p-6"
                    >
                      <button
                        type="button"
                        onClick={handleCloseNfcModal}
                        aria-label="Close dialog"
                        className={cn(
                          "absolute top-3 right-3 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950",
                          focusRingClasses
                        )}
                      >
                        <X
                          className="h-5 w-5"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      </button>

                      <SadIllustration className="mx-auto mt-2 h-24 w-auto text-zinc-950" />

                      <h2
                        id="nfc-exception-heading"
                        className="mt-4 text-xl font-bold tracking-tight text-zinc-950"
                      >
                        {activeNfcModal.title}
                      </h2>

                      <p className="mt-2 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-[#7B1113]">
                        <WifiOff
                          className="h-4 w-4"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <span>Web NFC unavailable</span>
                      </p>

                      <p
                        id="nfc-exception-desc"
                        className="mt-3 text-sm leading-relaxed text-zinc-700"
                      >
                        {activeNfcModal.message}
                      </p>

                      <div className="mt-6 flex flex-col gap-2.5">
                        <button
                          type="button"
                          onClick={handleSwitchToCamera}
                          className={cn(
                            "inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-5 text-sm font-semibold text-white transition hover:bg-[#5E0D0F]",
                            focusRingClasses
                          )}
                        >
                          <Camera
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>Use Camera Scan Instead</span>
                        </button>

                        <button
                          type="button"
                          onClick={handleCloseNfcModal}
                          className={cn(
                            "inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-full border border-zinc-400 bg-white px-5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-50",
                            focusRingClasses
                          )}
                        >
                          Close
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>

              <AnimatePresence>
                {cameraRejection && (
                  <motion.div
                    key="camera-rejection-backdrop"
                    initial={prefersReducedMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
                    onClick={() => setCameraRejection(null)}
                    className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
                  >
                    <motion.div
                      role="dialog"
                      aria-modal="true"
                      aria-labelledby="camera-rejection-heading"
                      aria-describedby="camera-rejection-desc"
                      initial={
                        prefersReducedMotion
                          ? false
                          : { opacity: 0, scale: 0.95, y: 8 }
                      }
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={
                        prefersReducedMotion
                          ? { opacity: 0 }
                          : { opacity: 0, scale: 0.96, y: 6 }
                      }
                      transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
                      onClick={(event) => event.stopPropagation()}
                      className="relative max-h-[calc(100dvh-2rem)] w-full max-w-[min(24rem,calc(100vw-2rem))] overflow-y-auto rounded-3xl border border-zinc-200 bg-white p-5 text-center shadow-2xl sm:p-6"
                    >
                      <button
                        type="button"
                        onClick={() => setCameraRejection(null)}
                        aria-label="Close verification notice"
                        className={cn(
                          "absolute top-3 right-3 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950",
                          focusRingClasses
                        )}
                      >
                        <X
                          className="h-5 w-5"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                      </button>

                      <div
                        aria-hidden="true"
                        className="mx-auto mt-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#7B1113]"
                      >
                        <AlertTriangle className="h-7 w-7" strokeWidth={1.5} />
                      </div>

                      <h2
                        id="camera-rejection-heading"
                        className="mt-4 text-xl font-bold tracking-tight text-zinc-950"
                      >
                        {cameraRejection.title}
                      </h2>

                      <p
                        id="camera-rejection-desc"
                        className="mt-2 text-sm leading-relaxed text-zinc-700"
                      >
                        {cameraRejection.reason}
                      </p>

                      {cameraRejection.failedChecks.length > 0 && (
                        <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-4 text-left">
                          <h3 className="text-xs font-semibold text-zinc-900">
                            Why it was not accepted
                          </h3>
                          <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-zinc-800">
                            {cameraRejection.failedChecks.map((check) => (
                              <li key={check}>{check}</li>
                            ))}
                          </ul>
                        </div>
                      )}

                      <div className="mt-5 flex flex-col gap-2.5">
                        <button
                          type="button"
                          onClick={() => setCameraRejection(null)}
                          className={cn(
                            "inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-5 text-sm font-semibold text-white transition hover:bg-[#5E0D0F]",
                            focusRingClasses
                          )}
                        >
                          <RotateCcw
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>Scan Again</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setCameraRejection(null);
                            fileInputRef.current?.click();
                          }}
                          className={cn(
                            "inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-full border border-zinc-400 bg-white px-5 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-50",
                            focusRingClasses
                          )}
                        >
                          <Upload
                            className="h-4 w-4"
                            strokeWidth={1.5}
                            aria-hidden="true"
                          />
                          <span>Upload Clear Photo</span>
                        </button>
                      </div>
                    </motion.div>
                  </motion.div>
                )}
              </AnimatePresence>
            </>,
            document.body
          )
        : null}
    </div>
  );
}
