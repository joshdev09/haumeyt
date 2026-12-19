"use client";

import {
  memo,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Camera,
  ImagePlus,
  MapPin,
  Maximize2,
  Minimize2,
  Palette,
  RotateCcw,
  Send,
  SwitchCamera,
  Trash2,
  X,
} from "lucide-react";
import { LocationPicker } from "@/components/LocationPicker";
import { CAMPUS_SPOTS } from "@/lib/constants";
import {
  compressImageForUpload,
  getNetworkProfile,
  uploadFileToSignedUrl,
} from "@/lib/mediaUtils";
import { cn, playAsmrSfx } from "@/lib/utils";
import type { StoryItem, UserProfile } from "@/types";

type ComposerMode = "camera" | "preview" | "create";
type CameraFacingMode = "environment" | "user";
type CameraStatus = "starting" | "ready" | "denied" | "unavailable";

interface SnapGradientOption {
  id: string;
  label: string;
  gradient: string;
}

const SNAP_GRADIENTS: SnapGradientOption[] = [
  {
    id: "maroon-gold",
    label: "HAU Sunset",
    gradient: "from-[#7B1113] via-rose-800 to-amber-500",
  },
  {
    id: "matcha-calm",
    label: "Matcha Calm",
    gradient: "from-emerald-800 via-teal-600 to-lime-500",
  },
  {
    id: "midnight-soc",
    label: "Midnight SOC",
    gradient: "from-slate-950 via-indigo-900 to-violet-600",
  },
  {
    id: "courtside-heat",
    label: "Courtside",
    gradient: "from-amber-700 via-orange-600 to-rose-600",
  },
  {
    id: "velvet-pop",
    label: "Velvet Pop",
    gradient: "from-fuchsia-700 via-pink-600 to-orange-400",
  },
];

const ALLOWED_IMAGE_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const MAX_STORY_IMAGE_BYTES = 8 * 1024 * 1024;

let nextOptimisticStorySeq = 0;

export interface StoryComposerModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  onStoryCreated: (story: StoryItem) => void;
  onStorySynced: (tempId: string, serverStory: StoryItem) => void;
  onAnnounce: (message: string) => void;
}

function canvasToFile(
  canvas: HTMLCanvasElement,
  mimeType: "image/webp" | "image/jpeg",
  quality: number
): Promise<File | null> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }
        const ext = mimeType === "image/webp" ? "webp" : "jpg";
        resolve(
          new File([blob], `hau-story-${Date.now()}.${ext}`, {
            type: mimeType,
          })
        );
      },
      mimeType,
      quality
    );
  });
}

function StoryComposerSession({
  onClose,
  currentUser,
  onStoryCreated,
  onStorySynced,
  onAnnounce,
}: Omit<StoryComposerModalProps, "open">) {
  const prefersReducedMotion = useReducedMotion();

  const [mode, setMode] = useState<ComposerMode>("camera");
  const [facingMode, setFacingMode] = useState<CameraFacingMode>("environment");
  const [cameraStatus, setCameraStatus] = useState<CameraStatus>("starting");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [cameraAttempt, setCameraAttempt] = useState(0);
  const [shutterFlash, setShutterFlash] = useState(false);

  const [caption, setCaption] = useState("");
  const [spot, setSpot] = useState(CAMPUS_SPOTS[0]);
  const [gradient, setGradient] = useState(SNAP_GRADIENTS[0].gradient);
  const [photoPreviewUrl, setPhotoPreviewUrl] = useState<string | null>(null);
  const [uploadedPhotoUrl, setUploadedPhotoUrl] = useState<string | null>(null);
  const [photoUploading, setPhotoUploading] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [photoFit, setPhotoFit] = useState<"cover" | "contain">("cover");
  const [toolPanel, setToolPanel] = useState<"location" | "theme" | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const blobPreviewRef = useRef<string | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const uploadSeqRef = useRef(0);
  const uploadAbortRef = useRef<AbortController | null>(null);

  const stopCameraStream = useCallback(() => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    const videoEl = videoRef.current;
    if (videoEl && videoEl.srcObject) {
      videoEl.srcObject = null;
    }
  }, []);

  const revokeBlobPreview = useCallback(() => {
    if (blobPreviewRef.current) {
      URL.revokeObjectURL(blobPreviewRef.current);
      blobPreviewRef.current = null;
    }
  }, []);

  const setLocalPreviewFromFile = useCallback(
    (file: File) => {
      revokeBlobPreview();
      const objectUrl = URL.createObjectURL(file);
      blobPreviewRef.current = objectUrl;
      setPhotoPreviewUrl(objectUrl);
    },
    [revokeBlobPreview]
  );

  // Manage live camera stream lifecycle cleanly.
  useEffect(() => {
    if (mode !== "camera") {
      stopCameraStream();
      return;
    }

    let cancelled = false;

    async function startCamera() {
      // Yield once so state updates never run synchronously inside the effect body.
      await Promise.resolve();
      if (cancelled) return;

      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        typeof navigator.mediaDevices.getUserMedia !== "function"
      ) {
        setCameraStatus("unavailable");
        setCameraError(
          "Camera preview is unavailable on this browser or connection."
        );
        return;
      }

      stopCameraStream();

      let stream: MediaStream | null = null;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1080 },
            height: { ideal: 1920 },
          },
          audio: false,
        });
      } catch (err) {
        const errName = err instanceof Error ? err.name : "";
        if (errName === "OverconstrainedError" || errName === "NotFoundError") {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: true,
              audio: false,
            });
          } catch (fallbackErr) {
            if (cancelled) return;
            const fbName =
              fallbackErr instanceof Error ? fallbackErr.name : "";
            if (
              fbName === "NotAllowedError" ||
              fbName === "PermissionDeniedError"
            ) {
              setCameraStatus("denied");
              setCameraError(
                "Camera access was blocked. Allow permission to take a story photo."
              );
            } else {
              setCameraStatus("unavailable");
              setCameraError("No camera device was detected on this device.");
            }
            return;
          }
        } else {
          if (cancelled) return;
          if (
            errName === "NotAllowedError" ||
            errName === "PermissionDeniedError"
          ) {
            setCameraStatus("denied");
            setCameraError(
              "Camera access was blocked. Allow permission to take a story photo."
            );
          } else {
            setCameraStatus("unavailable");
            setCameraError(
              "Unable to start the camera. You can upload a photo or create a text story from the top bar."
            );
          }
          return;
        }
      }

      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (videoEl) {
        videoEl.srcObject = stream;
        try {
          await videoEl.play();
        } catch {
          // Autoplay may resolve silently when muted & playsInline.
        }
      }

      if (cancelled) {
        stream.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
        return;
      }

      setCameraError(null);
      setCameraStatus("ready");
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopCameraStream();
    };
  }, [cameraAttempt, facingMode, mode, stopCameraStream]);

  // Ensure blob URL, upload request, and flash timer are released on unmount.
  useEffect(() => {
    return () => {
      uploadAbortRef.current?.abort();
      revokeBlobPreview();
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
        flashTimerRef.current = null;
      }
    };
  }, [revokeBlobPreview]);

  // Escape closes the composer cleanly (WCAG 2.1.1).
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        stopCameraStream();
        onClose();
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, stopCameraStream]);

  const readFileAsFallbackDataUrl = useCallback(
    (file: File, seq: number) => {
      const reader = new FileReader();
      reader.onload = () => {
        if (uploadSeqRef.current !== seq) return;
        if (typeof reader.result === "string") {
          setUploadedPhotoUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    },
    []
  );

  const uploadStoryFile = useCallback(
    async (file: File) => {
      uploadSeqRef.current += 1;
      const seq = uploadSeqRef.current;
      uploadAbortRef.current?.abort();
      const controller = new AbortController();
      uploadAbortRef.current = controller;

      setPhotoError(null);
      setUploadedPhotoUrl(null);
      setPhotoUploading(true);

      try {
        const optimizedFile = await compressImageForUpload(file);
        if (uploadSeqRef.current !== seq || controller.signal.aborted) return;

        // 1. Fast path: request a signed URL and PUT directly to Supabase Storage.
        const signRes = await fetch("/api/stories/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contentType: optimizedFile.type || file.type,
            size: optimizedFile.size,
          }),
        });
        const signData = (await signRes.json()) as {
          ok?: boolean;
          signedUrl?: string;
          publicUrl?: string;
          fallbackAllowed?: boolean;
          error?: string;
        };

        if (uploadSeqRef.current !== seq || controller.signal.aborted) return;

        if (
          signRes.ok &&
          signData.ok &&
          signData.signedUrl &&
          signData.publicUrl
        ) {
          await uploadFileToSignedUrl(
            signData.signedUrl,
            optimizedFile,
            () => {},
            controller.signal
          );
          if (uploadSeqRef.current !== seq || controller.signal.aborted) return;
          setUploadedPhotoUrl(signData.publicUrl);
          return;
        }

        if (signData.fallbackAllowed) {
          readFileAsFallbackDataUrl(optimizedFile, seq);
          return;
        }

        // 2. Fallback: multipart upload through Next.js route if signed upload isn't available.
        const formData = new FormData();
        formData.append("file", optimizedFile);

        const res = await fetch("/api/stories/upload", {
          method: "POST",
          signal: controller.signal,
          body: formData,
        });
        const data = (await res.json()) as {
          ok?: boolean;
          url?: string;
          fallbackAllowed?: boolean;
          error?: string;
        };

        if (uploadSeqRef.current !== seq || controller.signal.aborted) return;

        if (res.ok && data.ok && data.url) {
          setUploadedPhotoUrl(data.url);
          return;
        }

        if (data.fallbackAllowed) {
          readFileAsFallbackDataUrl(optimizedFile, seq);
          return;
        }

        setPhotoError(data.error ?? "Unable to upload story photo.");
      } catch (err) {
        if (
          uploadSeqRef.current !== seq ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        readFileAsFallbackDataUrl(file, seq);
      } finally {
        if (uploadAbortRef.current === controller) {
          uploadAbortRef.current = null;
        }
        if (uploadSeqRef.current === seq) {
          setPhotoUploading(false);
        }
      }
    },
    [readFileAsFallbackDataUrl]
  );

  const handleClose = useCallback(() => {
    playAsmrSfx("tap");
    stopCameraStream();
    onClose();
  }, [onClose, stopCameraStream]);

  const handleReturnToCamera = useCallback(() => {
    playAsmrSfx("tap");
    uploadSeqRef.current += 1;
    uploadAbortRef.current?.abort();
    uploadAbortRef.current = null;
    revokeBlobPreview();
    setPhotoPreviewUrl(null);
    setUploadedPhotoUrl(null);
    setPhotoUploading(false);
    setPhotoError(null);
    setPhotoFit("cover");
    setToolPanel(null);
    setCameraError(null);
    setCameraStatus("starting");
    setMode("camera");
  }, [revokeBlobPreview]);

  const handleFlipCamera = useCallback(() => {
    playAsmrSfx("tap");
    setCameraError(null);
    setCameraStatus("starting");
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  }, []);

  const handleRetryCamera = useCallback(() => {
    playAsmrSfx("click");
    setCameraError(null);
    setCameraStatus("starting");
    setCameraAttempt((prev) => prev + 1);
  }, []);

  const handleCapturePhoto = useCallback(async () => {
    const videoEl = videoRef.current;
    if (!videoEl || cameraStatus !== "ready") return;

    const srcWidth = videoEl.videoWidth;
    const srcHeight = videoEl.videoHeight;
    if (!srcWidth || !srcHeight) return;

    playAsmrSfx("click");
    if (!prefersReducedMotion) {
      setShutterFlash(true);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setShutterFlash(false);
        flashTimerRef.current = null;
      }, 150);
    }

    const netProfile = getNetworkProfile();
    const scale = Math.min(
      1,
      netProfile.captureDimension / Math.max(srcWidth, srcHeight)
    );
    const targetWidth = Math.max(1, Math.round(srcWidth * scale));
    const targetHeight = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      setPhotoError("Could not capture a frame from the camera.");
      return;
    }

    if (facingMode === "user") {
      ctx.translate(targetWidth, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(videoEl, 0, 0, targetWidth, targetHeight);

    const file =
      (await canvasToFile(canvas, "image/webp", netProfile.captureQuality)) ??
      (await canvasToFile(
        canvas,
        "image/jpeg",
        Math.min(0.84, netProfile.captureQuality + 0.05)
      ));

    if (!file) {
      setPhotoError("Could not save the captured photo. Please try again.");
      return;
    }

    stopCameraStream();
    setLocalPreviewFromFile(file);
    setPhotoFit("cover");
    setToolPanel(null);
    setMode("preview");
    void uploadStoryFile(file);
  }, [
    cameraStatus,
    facingMode,
    prefersReducedMotion,
    setLocalPreviewFromFile,
    stopCameraStream,
    uploadStoryFile,
  ]);

  const handleGalleryFileChange = useCallback(
    (event: ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      event.target.value = "";
      if (!file) return;

      setPhotoError(null);
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        setPhotoError("Please choose a PNG, JPG, WebP, or GIF image.");
        return;
      }
      if (file.size > MAX_STORY_IMAGE_BYTES) {
        setPhotoError("Story photo must be 8 MB or smaller.");
        return;
      }

      playAsmrSfx("select");
      stopCameraStream();
      setLocalPreviewFromFile(file);
      setPhotoFit("contain");
      setToolPanel(null);
      setMode("preview");
      void uploadStoryFile(file);
    },
    [setLocalPreviewFromFile, stopCameraStream, uploadStoryFile]
  );

  const handlePaletteClick = useCallback(() => {
    playAsmrSfx("tap");
    if (mode === "camera") {
      stopCameraStream();
      setToolPanel("theme");
      setMode("create");
      return;
    }
    setToolPanel((prev) => (prev === "theme" ? null : "theme"));
  }, [mode, stopCameraStream]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = caption.trim();
    const finalPhotoUrl = uploadedPhotoUrl ?? undefined;
    if (photoUploading || (!trimmed && !finalPhotoUrl)) return;

    playAsmrSfx("select");
    nextOptimisticStorySeq += 1;
    const optimisticId = `st-temp-${nextOptimisticStorySeq}`;
    const optimisticStory: StoryItem = {
      id: optimisticId,
      authorId: currentUser.id,
      authorName: `${currentUser.firstName} ${currentUser.lastName}`,
      handle: currentUser.handle,
      college: currentUser.college,
      avatarUrl: currentUser.avatarUrl,
      mediaGradient: gradient,
      mediaUrl: finalPhotoUrl,
      caption: trimmed,
      campusSpot: spot,
      postedAt: "Just now",
      seen: false,
      reactionCount: 0,
    };

    stopCameraStream();
    onStoryCreated(optimisticStory);
    onAnnounce("Campus story shared.");
    onClose();

    try {
      const res = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption: trimmed,
          campusSpot: spot,
          mediaGradient: gradient,
          mediaUrl: finalPhotoUrl,
          authorName: `${currentUser.firstName} ${currentUser.lastName}`,
          authorHandle: currentUser.handle,
          authorCollege: currentUser.college,
          authorAvatar: currentUser.avatarUrl,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { ok?: boolean; story?: StoryItem };
        if (data.ok && data.story) {
          onStorySynced(optimisticId, data.story);
        }
      }
    } catch {
      // Keep optimistic story on transient network failure.
    }
  }

  const displayedPhoto = photoPreviewUrl ?? uploadedPhotoUrl;
  const canShare =
    !photoUploading && (Boolean(caption.trim()) || Boolean(uploadedPhotoUrl));
  const isCustomSpot = spot !== CAMPUS_SPOTS[0];

  return (
    <motion.div
      initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 p-0 backdrop-blur-md sm:p-4"
      onClick={handleClose}
    >
      <motion.form
        role="dialog"
        aria-modal="true"
        aria-labelledby="add-snap-modal-title"
        initial={
          prefersReducedMotion
            ? { opacity: 1 }
            : { opacity: 0, scale: 0.96, y: 12 }
        }
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={
          prefersReducedMotion
            ? { opacity: 0 }
            : { opacity: 0, scale: 0.96, y: 10 }
        }
        transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="relative flex h-dvh w-full flex-col overflow-hidden bg-black text-white shadow-2xl sm:h-[min(90dvh,760px)] sm:max-w-[420px] sm:rounded-[2rem] sm:border sm:border-white/15"
      >
        <h2 id="add-snap-modal-title" className="sr-only">
          Create Campus Story
        </h2>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={handleGalleryFileChange}
        />

        {/* Section A: Curved Story Media Stage (ends cleanly above the bottom black dock) */}
        <div
          className={cn(
            "relative flex min-h-0 flex-1 flex-col justify-between overflow-hidden rounded-b-[26px] sm:rounded-[26px]",
            mode === "camera" ? "bg-zinc-950" : cn("bg-gradient-to-br", gradient)
          )}
        >
        {/* Live Camera Layer */}
        {mode === "camera" && (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            aria-label="Live camera preview"
            className={cn(
              "absolute inset-0 h-full w-full object-cover transition-opacity duration-200",
              facingMode === "user" && "-scale-x-100",
              cameraStatus === "ready" ? "opacity-100" : "opacity-0"
            )}
          />
        )}

        {/* Captured or Uploaded Photo Preview Layer */}
        {mode === "preview" && displayedPhoto && (
          <>
            {photoFit === "contain" && (
              <>
                <Image
                  src={displayedPhoto}
                  alt=""
                  aria-hidden="true"
                  fill
                  sizes="(max-width: 640px) 100vw, 420px"
                  unoptimized
                  className="pointer-events-none scale-110 object-cover opacity-45 blur-2xl"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-black/25"
                />
              </>
            )}
            <Image
              src={displayedPhoto}
              alt="Story photo preview"
              fill
              sizes="(max-width: 640px) 100vw, 420px"
              unoptimized
              className={
                photoFit === "contain" ? "object-contain" : "object-cover"
              }
            />
          </>
        )}

        {/* Capture Flash Overlay */}
        {shutterFlash && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-30 bg-white/85"
          />
        )}

        {/* Subtle Top/Bottom Legibility Scrims */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-transparent to-black/55"
        />

        {/* Floating Top Toolbar */}
        <div className="relative z-20 flex items-center justify-between gap-2 px-4 pt-[max(1rem,env(safe-area-inset-top))]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleClose}
              aria-label="Close story composer"
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"
            >
              <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
            </button>

            {mode === "preview" && (
              <button
                type="button"
                onClick={handleReturnToCamera}
                aria-label="Retake photo with camera"
                title="Retake"
                className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"
              >
                <RotateCcw
                  aria-hidden="true"
                  className="h-4.5 w-4.5"
                  strokeWidth={1.5}
                />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {mode === "create" && (
              <button
                type="button"
                onClick={handleReturnToCamera}
                aria-label="Open camera"
                title="Camera"
                className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"
              >
                <Camera
                  aria-hidden="true"
                  className="h-5 w-5"
                  strokeWidth={1.5}
                />
              </button>
            )}

            <button
              type="button"
              disabled={photoUploading}
              aria-busy={photoUploading}
              aria-label={
                mode === "preview"
                  ? "Replace photo from gallery"
                  : "Upload photo from gallery"
              }
              title={mode === "preview" ? "Change photo" : "Upload photo"}
              onClick={() => {
                playAsmrSfx("click");
                fileInputRef.current?.click();
              }}
              className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white disabled:opacity-60"
            >
              <ImagePlus
                aria-hidden="true"
                className="h-5 w-5"
                strokeWidth={1.5}
              />
            </button>

            {mode === "preview" && displayedPhoto && (
              <>
                <button
                  type="button"
                  aria-label={
                    photoFit === "cover"
                      ? "Fit full photo inside frame"
                      : "Fill story frame with photo"
                  }
                  title={photoFit === "cover" ? "Fit photo" : "Fill frame"}
                  onClick={() => {
                    playAsmrSfx("tap");
                    setPhotoFit((prev) =>
                      prev === "cover" ? "contain" : "cover"
                    );
                  }}
                  className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-white"
                >
                  {photoFit === "cover" ? (
                    <Minimize2
                      aria-hidden="true"
                      className="h-4.5 w-4.5"
                      strokeWidth={1.5}
                    />
                  ) : (
                    <Maximize2
                      aria-hidden="true"
                      className="h-4.5 w-4.5"
                      strokeWidth={1.5}
                    />
                  )}
                </button>

                <button
                  type="button"
                  aria-label="Remove photo and return to camera"
                  title="Remove photo"
                  onClick={handleReturnToCamera}
                  className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/50 text-white backdrop-blur-md transition hover:bg-rose-600/85 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <Trash2
                    aria-hidden="true"
                    className="h-4.5 w-4.5"
                    strokeWidth={1.5}
                  />
                </button>
              </>
            )}

            <button
              type="button"
              aria-pressed={toolPanel === "location"}
              aria-label={`Choose campus location sticker, currently ${spot}`}
              title={`Campus spot: ${spot}`}
              onClick={() => {
                playAsmrSfx("tap");
                setToolPanel((prev) =>
                  prev === "location" ? null : "location"
                );
              }}
              className={cn(
                "flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-white",
                toolPanel === "location" || isCustomSpot
                  ? "bg-white text-zinc-950"
                  : "bg-black/50 text-white hover:bg-black/70"
              )}
            >
              <MapPin
                aria-hidden="true"
                className="h-5 w-5"
                strokeWidth={1.5}
              />
            </button>

            <button
              type="button"
              aria-pressed={mode === "create" || toolPanel === "theme"}
              aria-label={
                mode === "camera"
                  ? "Switch to text and gradient story"
                  : "Choose backdrop gradient"
              }
              title={mode === "camera" ? "Create text story" : "Backdrop"}
              onClick={handlePaletteClick}
              className={cn(
                "flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full backdrop-blur-md transition focus-visible:outline-2 focus-visible:outline-white",
                toolPanel === "theme"
                  ? "bg-white text-zinc-950"
                  : "bg-black/50 text-white hover:bg-black/70"
              )}
            >
              <Palette
                aria-hidden="true"
                className="h-5 w-5"
                strokeWidth={1.5}
              />
            </button>
          </div>
        </div>

        {/* Center Stage */}
        {mode === "camera" && (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-6 text-center">
            {cameraStatus === "starting" && (
              <div className="flex flex-col items-center gap-2.5 rounded-2xl bg-black/50 px-5 py-4 backdrop-blur-md">
                <Camera
                  aria-hidden="true"
                  className="h-6 w-6 text-white/90"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-medium text-white">
                  Opening camera...
                </p>
              </div>
            )}

            {(cameraStatus === "denied" || cameraStatus === "unavailable") && (
              <div className="flex max-w-[300px] flex-col items-center gap-3 rounded-2xl border border-white/15 bg-black/65 px-5 py-5 backdrop-blur-md">
                <Camera
                  aria-hidden="true"
                  className="h-7 w-7 text-white/90"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-medium leading-relaxed text-white">
                  {cameraError ?? "Camera preview is unavailable."}
                </p>
                <button
                  type="button"
                  onClick={handleRetryCamera}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-5 py-2 text-sm font-semibold text-zinc-950 transition hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <RotateCcw
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={1.5}
                  />
                  <span>Try camera again</span>
                </button>
              </div>
            )}
          </div>
        )}

        {mode === "preview" && (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-end px-5 pb-4">
            <textarea
              rows={2}
              aria-label="Story caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Add a caption (optional)..."
              className="w-full max-w-[340px] resize-none rounded-2xl border border-white/25 bg-black/45 px-4 py-3 text-center text-base font-semibold leading-snug text-white placeholder:text-white/80 backdrop-blur-sm outline-none transition focus:border-white/70 focus:bg-black/65"
            />
          </div>
        )}

        {mode === "create" && (
          <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-5">
            <textarea
              rows={3}
              aria-label="Story caption"
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Type something for your campus story..."
              className="w-full max-w-[340px] resize-none rounded-2xl border border-white/25 bg-black/35 px-4 py-3.5 text-center text-base font-semibold leading-snug text-white placeholder:text-white/80 backdrop-blur-xs outline-none transition focus:border-white/70 focus:bg-black/55"
            />
          </div>
        )}

        {/* Floating Status / Error / Location Drawer inside the curved media stage */}
        {(photoUploading || photoError || toolPanel === "location") && (
          <div className="relative z-20 space-y-2.5 px-4 pb-4">
            {photoUploading && (
              <p className="rounded-xl bg-black/60 px-3 py-2 text-center text-xs font-medium text-white backdrop-blur-md">
                Uploading your story photo...
              </p>
            )}

            {photoError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-300/40 bg-rose-950/90 px-3 py-2 text-center text-xs font-medium text-white backdrop-blur-md"
              >
                {photoError}
              </p>
            )}

            {toolPanel === "location" && (
              <div className="rounded-2xl border border-zinc-200 bg-white p-3 text-zinc-950 shadow-xl">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-semibold text-zinc-800">
                    Campus Spot Sticker
                  </span>
                  <button
                    type="button"
                    onClick={() => setToolPanel(null)}
                    className="cursor-pointer text-xs font-semibold text-[#7B1113] hover:underline focus-visible:outline-2 focus-visible:outline-[#7B1113]"
                  >
                    Done
                  </button>
                </div>
                <LocationPicker
                  value={spot}
                  onChange={(nextSpot) => {
                    setSpot(nextSpot);
                    setToolPanel(null);
                  }}
                  variant="field"
                  ariaLabel="Select or type story campus spot"
                />
              </div>
            )}
          </div>
        )}
        </div>

        {/* Section B: Bottom Black Dock below the curved media stage */}
        <div className="relative z-20 shrink-0 space-y-3 bg-black px-4 pt-3 pb-[max(1.1rem,env(safe-area-inset-bottom))]">
          {mode === "camera" && (
            <div className="flex items-center justify-between px-4 pt-1">
              <div className="w-[44px]" aria-hidden="true" />

              <button
                type="button"
                onClick={() => {
                  void handleCapturePhoto();
                }}
                disabled={cameraStatus !== "ready"}
                aria-label="Take story photo"
                className="flex h-[76px] w-[76px] min-h-[44px] cursor-pointer items-center justify-center rounded-full border-4 border-white p-1.5 shadow-lg transition active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span className="h-full w-full rounded-full bg-white" />
              </button>

              <button
                type="button"
                onClick={handleFlipCamera}
                aria-label={`Switch to ${facingMode === "environment" ? "front" : "rear"} camera`}
                title="Switch camera"
                className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-zinc-900 text-white ring-1 ring-white/15 transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-white"
              >
                <SwitchCamera
                  aria-hidden="true"
                  className="h-5 w-5"
                  strokeWidth={1.5}
                />
              </button>
            </div>
          )}

          {mode !== "camera" && (
            <>
              {(mode === "create" || toolPanel === "theme") && (
                <div
                  role="group"
                  aria-label="Backdrop Gradient"
                  className="flex items-center justify-center gap-2.5 rounded-2xl bg-zinc-900/90 p-2.5 ring-1 ring-white/10"
                >
                  {SNAP_GRADIENTS.map((item) => {
                    const selected = gradient === item.gradient;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => {
                          playAsmrSfx("tap");
                          setGradient(item.gradient);
                        }}
                        className={cn(
                          "h-10 w-10 min-h-[40px] min-w-[40px] cursor-pointer rounded-full bg-gradient-to-br transition focus-visible:outline-2 focus-visible:outline-white",
                          item.gradient,
                          selected
                            ? "ring-2 ring-white ring-offset-2 ring-offset-black"
                            : "opacity-80 hover:opacity-100"
                        )}
                        aria-label={item.label}
                      />
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex min-h-[48px] items-center gap-2 rounded-full bg-zinc-900/90 px-3 py-1.5 ring-1 ring-white/15">
                  <Image
                    src={currentUser.avatarUrl}
                    alt={currentUser.firstName}
                    width={28}
                    height={28}
                    unoptimized
                    className="h-7 w-7 rounded-full border border-white/60 object-cover"
                  />
                  <span className="text-xs font-semibold text-white">
                    Your story
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={!canShare}
                  className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-zinc-950 shadow-lg transition hover:bg-zinc-100 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Send
                    aria-hidden="true"
                    className="h-4 w-4"
                    strokeWidth={1.5}
                  />
                  <span>Share to Story</span>
                </button>
              </div>
            </>
          )}
        </div>
      </motion.form>
    </motion.div>
  );
}

export const StoryComposerModal = memo(function StoryComposerModal({
  open,
  onClose,
  currentUser,
  onStoryCreated,
  onStorySynced,
  onAnnounce,
}: StoryComposerModalProps) {
  return (
    <AnimatePresence>
      {open && (
        <StoryComposerSession
          onClose={onClose}
          currentUser={currentUser}
          onStoryCreated={onStoryCreated}
          onStorySynced={onStorySynced}
          onAnnounce={onAnnounce}
        />
      )}
    </AnimatePresence>
  );
});
