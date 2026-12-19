"use client";

import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Camera,
  EyeOff,
  ImagePlus,
  MapPin,
  Palette,
  RefreshCw,
  Send,
  X,
} from "lucide-react";
import { LocationPicker } from "@/components/LocationPicker";
import { VISIBILITY_OPTIONS } from "@/components/PostOwnerMenu";
import {
  compressImageForUpload,
  formatBytes,
  uploadFileToSignedUrl,
  validateMediaFile,
} from "@/lib/mediaUtils";
import {
  cn,
  extractPostHashtags,
  playAsmrSfx,
  tokenizeHashtagText,
} from "@/lib/utils";
import type {
  FeedPost,
  FreedomWallCategory,
  PostKind,
  PostMediaType,
  PostVisibility,
  UserProfile,
} from "@/types";

export interface SnapGradientOption {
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

const FREEDOM_CATEGORIES: Array<{
  id: FreedomWallCategory;
  label: string;
  badgeClass: string;
}> = [
  {
    id: "confession",
    label: "Confession",
    badgeClass: "border-rose-200 bg-rose-50 text-rose-800",
  },
  {
    id: "rant",
    label: "Rant",
    badgeClass: "border-amber-200 bg-amber-50 text-amber-800",
  },
  {
    id: "insight",
    label: "Insight",
    badgeClass: "border-indigo-200 bg-indigo-50 text-indigo-800",
  },
  {
    id: "lifestyle",
    label: "Lifestyle",
    badgeClass: "border-emerald-200 bg-emerald-50 text-emerald-800",
  },
];

type UploadPhase = "idle" | "optimizing" | "uploading" | "done" | "error";

interface CreatePostModalProps {
  open: boolean;
  onClose: () => void;
  currentUser: UserProfile;
  editingPost?: FeedPost | null;
  onPostCreated: (post: FeedPost) => void;
  onPostSynced?: (tempId: string, serverPost: FeedPost) => void;
  onPostSyncFailed?: (tempId: string) => void;
  onPostUpdated?: (post: FeedPost) => void;
  onDraftChange: (draftPreview: string) => void;
  onAnnounce: (message: string) => void;
}

function CreatePostModalInner({
  open,
  onClose,
  currentUser,
  editingPost = null,
  onPostCreated,
  onPostSynced,
  onPostSyncFailed,
  onPostUpdated,
  onDraftChange,
  onAnnounce,
}: CreatePostModalProps) {
  const isEditing = Boolean(editingPost);
  const prefersReducedMotion = useReducedMotion();
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const previewUrlRef = useRef<string | null>(null);
  const pendingFileRef = useRef<{
    file: File;
    mediaType: PostMediaType;
    mimeType: string;
  } | null>(null);
  const uploadRunIdRef = useRef(0);

  const [kind, setKind] = useState<PostKind>(editingPost?.kind ?? "feed");
  const [content, setContent] = useState(editingPost?.content ?? "");
  const [category, setCategory] = useState<FreedomWallCategory>(
    editingPost?.category ?? "confession"
  );
  const [isAnonymous, setIsAnonymous] = useState(
    editingPost ? Boolean(editingPost.isAnonymous) : true
  );
  const [visibility, setVisibility] = useState<PostVisibility>(
    editingPost?.visibility ?? "public"
  );
  const [spot, setSpot] = useState(editingPost?.campusSpot ?? "");
  const [showLocationPicker, setShowLocationPicker] = useState(
    Boolean(editingPost?.campusSpot)
  );
  const [gradient, setGradient] = useState(
    editingPost?.imageGradient ?? SNAP_GRADIENTS[0].gradient
  );
  const [includeCard, setIncludeCard] = useState(
    Boolean(editingPost?.imageGradient && !editingPost?.mediaUrl)
  );
  const [cardLabel, setCardLabel] = useState(editingPost?.imageLabel ?? "");

  const [mediaUrl, setMediaUrl] = useState<string | null>(
    editingPost?.mediaUrl ?? null
  );
  const [mediaType, setMediaType] = useState<PostMediaType | null>(
    editingPost?.mediaType ?? null
  );
  const [mediaPreview, setMediaPreview] = useState<string | null>(
    editingPost?.mediaUrl ?? null
  );
  const [mediaSizeBytes, setMediaSizeBytes] = useState<number | null>(null);
  const [uploadPhase, setUploadPhase] = useState<UploadPhase>("idle");
  const [uploadProgress, setUploadProgress] = useState(0);
  const [mediaError, setMediaError] = useState<string | null>(null);
  const [canRetryUpload, setCanRetryUpload] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const revokePreview = useCallback((url: string | null) => {
    if (url && url.startsWith("blob:")) {
      URL.revokeObjectURL(url);
    }
  }, []);

  const clearMedia = useCallback(() => {
    uploadRunIdRef.current += 1;
    abortControllerRef.current?.abort();
    abortControllerRef.current = null;
    pendingFileRef.current = null;
    revokePreview(previewUrlRef.current);
    previewUrlRef.current = null;
    setMediaPreview(null);
    setMediaUrl(null);
    setMediaType(null);
    setMediaSizeBytes(null);
    setUploadPhase("idle");
    setUploadProgress(0);
    setMediaError(null);
    setCanRetryUpload(false);
  }, [revokePreview]);

  useEffect(() => {
    return () => {
      uploadRunIdRef.current += 1;
      abortControllerRef.current?.abort();
      if (previewUrlRef.current && previewUrlRef.current.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrlRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const raf = window.requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
    return () => window.cancelAnimationFrame(raf);
  }, [open]);

  const handleClose = useCallback(() => {
    if (!isEditing) {
      onDraftChange(content.trim());
    }
    onClose();
  }, [content, isEditing, onClose, onDraftChange]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [handleClose, open]);

  const startUpload = useCallback(
    async (
      rawFile: File,
      resolvedMediaType: PostMediaType,
      resolvedMimeType: string,
      existingPreviewUrl?: string
    ) => {
      uploadRunIdRef.current += 1;
      const runId = uploadRunIdRef.current;

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      pendingFileRef.current = {
        file: rawFile,
        mediaType: resolvedMediaType,
        mimeType: resolvedMimeType,
      };

      setMediaError(null);
      setCanRetryUpload(false);
      setMediaUrl(null);
      setMediaType(resolvedMediaType);
      setIncludeCard(false);
      setUploadProgress(0);

      if (existingPreviewUrl) {
        previewUrlRef.current = existingPreviewUrl;
        setMediaPreview(existingPreviewUrl);
      } else if (!previewUrlRef.current) {
        const nextPreview = URL.createObjectURL(rawFile);
        previewUrlRef.current = nextPreview;
        setMediaPreview(nextPreview);
      }

      try {
        let uploadFile = rawFile;
        let uploadMime = resolvedMimeType;

        if (resolvedMediaType === "image" && resolvedMimeType !== "image/gif") {
          setUploadPhase("optimizing");
          uploadFile = await compressImageForUpload(rawFile);
          if (uploadRunIdRef.current !== runId || controller.signal.aborted) {
            return;
          }
          uploadMime = uploadFile.type || resolvedMimeType;
        }

        setMediaSizeBytes(uploadFile.size);
        setUploadPhase("uploading");
        setUploadProgress(5);

        const signRes = await fetch("/api/posts/upload", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            contentType: uploadMime,
            size: uploadFile.size,
          }),
        });

        const signData = (await signRes.json()) as {
          ok?: boolean;
          signedUrl?: string;
          publicUrl?: string;
          mediaType?: PostMediaType;
          fallbackAllowed?: boolean;
          error?: string;
        };

        if (uploadRunIdRef.current !== runId || controller.signal.aborted) {
          return;
        }

        if (
          signRes.ok &&
          signData.ok &&
          signData.signedUrl &&
          signData.publicUrl
        ) {
          await uploadFileToSignedUrl(
            signData.signedUrl,
            uploadFile,
            (pct) => {
              if (uploadRunIdRef.current === runId) {
                setUploadProgress(Math.max(5, pct));
              }
            },
            controller.signal
          );

          if (uploadRunIdRef.current !== runId || controller.signal.aborted) {
            return;
          }

          playAsmrSfx("select");
          setMediaUrl(signData.publicUrl);
          setMediaType(signData.mediaType ?? resolvedMediaType);
          setUploadProgress(100);
          setUploadPhase("done");
          pendingFileRef.current = null;
          return;
        }

        if (signData.fallbackAllowed) {
          if (resolvedMediaType === "image") {
            const reader = new FileReader();
            reader.onload = () => {
              if (
                uploadRunIdRef.current === runId &&
                typeof reader.result === "string"
              ) {
                setMediaUrl(reader.result);
                setMediaType("image");
                setUploadProgress(100);
                setUploadPhase("done");
                pendingFileRef.current = null;
              }
            };
            reader.readAsDataURL(uploadFile);
            return;
          }
          setMediaUrl(previewUrlRef.current);
          setMediaType("video");
          setUploadProgress(100);
          setUploadPhase("done");
          pendingFileRef.current = null;
          return;
        }

        setUploadPhase("error");
        setCanRetryUpload(true);
        setMediaError(signData.error ?? "Unable to upload media. Please retry.");
      } catch (err) {
        if (
          uploadRunIdRef.current !== runId ||
          (err instanceof DOMException && err.name === "AbortError")
        ) {
          return;
        }
        setUploadPhase("error");
        setCanRetryUpload(true);
        setMediaError(
          err instanceof Error
            ? err.message
            : "Unable to upload media. Please retry."
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
      }
    },
    []
  );

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const validation = validateMediaFile(file);
    if (!validation.ok) {
      pendingFileRef.current = null;
      setCanRetryUpload(false);
      setMediaError(validation.error);
      return;
    }

    revokePreview(previewUrlRef.current);
    const localPreview = URL.createObjectURL(file);
    previewUrlRef.current = localPreview;
    setMediaSizeBytes(file.size);
    playAsmrSfx("tap");

    void startUpload(
      file,
      validation.mediaType,
      validation.mimeType,
      localPreview
    );
  };

  const handleRetryUpload = () => {
    const pending = pendingFileRef.current;
    if (!pending) return;
    playAsmrSfx("tap");
    void startUpload(
      pending.file,
      pending.mediaType,
      pending.mimeType,
      previewUrlRef.current ?? undefined
    );
  };

  const isUploading = uploadPhase === "optimizing" || uploadPhase === "uploading";
  const hasMedia = Boolean(mediaPreview || mediaUrl);
  const canSubmit =
    Boolean(content.trim() || mediaUrl) && !isSubmitting && !isUploading;

  const placeholder = useMemo(() => {
    if (kind === "freedom-wall") {
      return isAnonymous
        ? "Confess, rant, or drop campus wisdom anonymously... Type #tags right in your post."
        : "Share a Freedom Wall thought with your HAU name... Type #tags right in your post.";
    }
    if (kind === "snap") {
      return "Caption your campus snap moment... Type #tags right in your caption.";
    }
    return `What's happening around HAU, ${currentUser.firstName}? Type #tags right in your post.`;
  }, [currentUser.firstName, isAnonymous, kind]);

  const segments = useMemo(
    () => tokenizeHashtagText(content, true),
    [content]
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = content.trim();
    if ((!trimmed && !mediaUrl) || isSubmitting || isUploading) return;

    setIsSubmitting(true);
    const isAnon = kind === "freedom-wall" && isAnonymous;
    const trimmedSpot = spot.trim() || undefined;
    const defaultStampLabel = trimmedSpot
      ? `${trimmedSpot} • Live Snap`
      : "Live around HAU";
    const shouldAttachCard = !mediaUrl && (kind === "snap" || includeCard);
    const finalHashtags = extractPostHashtags({
      content: trimmed,
      hashtags: undefined,
      moodTag: undefined,
    }).slice(0, 5);

    if (isEditing && editingPost) {
      const targetPostId = editingPost.id;
      const updatePayload = {
        content: trimmed,
        campusSpot: trimmedSpot ?? "",
        visibility,
        mediaUrl: mediaUrl ?? null,
        mediaType: mediaUrl ? (mediaType ?? "image") : null,
        imageGradient: shouldAttachCard ? gradient : null,
        imageLabel: shouldAttachCard
          ? cardLabel.trim() || defaultStampLabel
          : null,
      };

      const optimisticUpdated: FeedPost = {
        ...editingPost,
        content: trimmed,
        campusSpot: trimmedSpot,
        visibility,
        hashtags: finalHashtags.length > 0 ? finalHashtags : undefined,
        mediaUrl: mediaUrl ?? undefined,
        mediaType: mediaUrl ? (mediaType ?? "image") : undefined,
        imageGradient: shouldAttachCard ? gradient : undefined,
        imageLabel: shouldAttachCard
          ? cardLabel.trim() || defaultStampLabel
          : undefined,
      };

      playAsmrSfx("select");
      onPostUpdated?.(optimisticUpdated);
      setIsSubmitting(false);
      onAnnounce("Saving your post changes...");
      onClose();

      void (async () => {
        try {
          const res = await fetch(
            `/api/posts/${encodeURIComponent(targetPostId)}`,
            {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(updatePayload),
            }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              ok?: boolean;
              post?: FeedPost;
            };
            if (data.ok && data.post) {
              onPostUpdated?.(data.post);
              onAnnounce("Your post changes have been saved.");
            }
          } else {
            onAnnounce(
              "Could not save post changes. Check your connection and try again."
            );
          }
        } catch {
          onAnnounce(
            "Could not save post changes. Check your connection and try again."
          );
        }
      })();
      return;
    }

    const moodTag = finalHashtags[0];

    const payload = {
      kind,
      category: kind === "freedom-wall" ? category : "lifestyle",
      isAnonymous: isAnon,
      authorName: `${currentUser.firstName} ${currentUser.lastName}`,
      authorHandle: currentUser.handle,
      authorCollege: currentUser.college,
      authorAvatar: currentUser.avatarUrl,
      content: trimmed,
      campusSpot: trimmedSpot,
      moodTag,
      hashtags: finalHashtags,
      mediaUrl: mediaUrl ?? undefined,
      mediaType: mediaUrl ? (mediaType ?? "image") : undefined,
      imageGradient: shouldAttachCard ? gradient : undefined,
      imageLabel: shouldAttachCard
        ? cardLabel.trim() || defaultStampLabel
        : undefined,
      visibility,
    };

    const tempId = `post-temp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const optimisticPost: FeedPost = {
      id: tempId,
      kind: payload.kind,
      category: payload.category,
      isAnonymous: payload.isAnonymous,
      authorName: payload.isAnonymous
        ? "Anonymous Angelite"
        : payload.authorName,
      authorHandle: payload.isAnonymous
        ? `@anon-${payload.authorCollege.toLowerCase()}`
        : payload.authorHandle,
      authorCollege: payload.authorCollege,
      authorAvatar: payload.authorAvatar,
      content: payload.content,
      campusSpot: payload.campusSpot,
      moodTag: payload.moodTag,
      hashtags: finalHashtags.length > 0 ? finalHashtags : undefined,
      mediaUrl: payload.mediaUrl,
      mediaType: payload.mediaType,
      imageGradient: payload.imageGradient,
      imageLabel: payload.imageLabel,
      visibility: payload.visibility,
      authoredByMe: true,
      likes: 0,
      reposts: 0,
      replies: [],
      createdAt: "Just now",
    };

    // Publish optimistically so posting feels instant even on cellular data.
    playAsmrSfx("select");
    onPostCreated(optimisticPost);
    setContent("");
    setCardLabel("");
    setIncludeCard(false);
    setSpot("");
    setShowLocationPicker(false);
    setVisibility("public");
    clearMedia();
    onDraftChange("");
    setIsSubmitting(false);
    onAnnounce("Sharing your post...");
    onClose();

    void (async () => {
      try {
        const response = await fetch("/api/posts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        });
        if (!response.ok) {
          onPostSyncFailed?.(tempId);
          onAnnounce(
            "Could not publish post. Check your connection and try again."
          );
          return;
        }
        const data = (await response.json()) as {
          ok?: boolean;
          post?: FeedPost;
        };
        if (data.ok && data.post) {
          onPostSynced?.(tempId, data.post);
          onAnnounce("Your post has been shared to the HAUmeyt feed.");
        } else {
          onPostSyncFailed?.(tempId);
          onAnnounce(
            "Could not publish post. Check your connection and try again."
          );
        }
      } catch {
        onPostSyncFailed?.(tempId);
        onAnnounce(
          "Could not publish post. Check your connection and try again."
        );
      }
    })();
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={handleClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-post-modal-title"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 18, scale: 0.985 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 14, scale: 0.985 }
            }
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onClick={(event) => event.stopPropagation()}
            className="w-full max-w-lg overflow-hidden rounded-t-3xl border border-zinc-200/90 bg-white shadow-2xl sm:rounded-3xl"
          >
            {/* Header */}
            <div className="relative flex items-center justify-center border-b border-zinc-200/80 px-5 py-3.5">
              <h2
                id="create-post-modal-title"
                className="text-base font-bold text-zinc-950"
              >
                {isEditing ? "Edit post" : "Create post"}
              </h2>
              <button
                type="button"
                aria-label={isEditing ? "Close edit post dialog" : "Close create post dialog"}
                onClick={() => {
                  playAsmrSfx("click");
                  handleClose();
                }}
                className="absolute right-3 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-zinc-100 text-zinc-700 transition hover:bg-zinc-200 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
              >
                <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="max-h-[82dvh] space-y-4 overflow-y-auto px-4 py-3.5 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-5 sm:py-4"
            >
              {/* Author & Mode Switcher */}
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  {kind === "freedom-wall" && isAnonymous ? (
                    <div
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-zinc-200 bg-zinc-950 text-white"
                    >
                      <EyeOff className="h-5 w-5" strokeWidth={1.5} />
                    </div>
                  ) : (
                    <Image
                      src={currentUser.avatarUrl}
                      alt={currentUser.firstName}
                      width={44}
                      height={44}
                      unoptimized
                      className="h-11 w-11 shrink-0 rounded-full object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-zinc-950">
                      {kind === "freedom-wall" && isAnonymous
                        ? "Anonymous Angelite"
                        : `${currentUser.firstName} ${currentUser.lastName}`}
                    </p>
                    {spot.trim() && (
                      <div className="mt-0.5 flex items-center gap-1 text-xs text-zinc-600">
                        <MapPin
                          aria-hidden="true"
                          className="h-3 w-3 shrink-0 text-[#7B1113]"
                          strokeWidth={1.5}
                        />
                        <span className="truncate">{spot}</span>
                        <button
                          type="button"
                          aria-label="Remove location"
                          onClick={() => {
                            playAsmrSfx("tap");
                            setSpot("");
                            setShowLocationPicker(false);
                          }}
                          className="inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          <X aria-hidden="true" className="h-3 w-3" strokeWidth={1.5} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Visibility / Share only to Selector */}
                <div
                  role="group"
                  aria-label="Share only to"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {VISIBILITY_OPTIONS.map((option) => {
                    const OptionIcon = option.icon;
                    const active = visibility === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playAsmrSfx("tap");
                          setVisibility(option.id);
                        }}
                        className={cn(
                          "inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                          active
                            ? "border-[#7B1113]/40 bg-[#7B1113]/10 font-semibold text-[#7B1113]"
                            : "border-zinc-200 bg-zinc-50 text-zinc-700 hover:border-zinc-400 hover:bg-white"
                        )}
                      >
                        <OptionIcon
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                          strokeWidth={1.5}
                        />
                        <span>{option.label}</span>
                      </button>
                    );
                  })}
                </div>

                {!isEditing && (
                <div className="flex flex-wrap items-center gap-2">
                  <div
                    role="group"
                    aria-label="Post type"
                    className="grid w-full grid-cols-3 gap-1 rounded-full bg-zinc-100 p-1 sm:flex sm:w-auto sm:items-center sm:gap-1"
                  >
                    {(
                      [
                        { id: "feed", label: "Feed" },
                        { id: "freedom-wall", label: "Freedom Wall" },
                        { id: "snap", label: "Campus Snap" },
                      ] as const
                    ).map((mode) => {
                      const active = kind === mode.id;
                      return (
                        <button
                          key={mode.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => {
                            playAsmrSfx("tap");
                            setKind(mode.id);
                          }}
                          className={cn(
                            "min-h-[38px] cursor-pointer truncate rounded-full px-2.5 py-1 text-center text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                            active
                              ? "bg-white text-zinc-950 shadow-xs"
                              : "text-zinc-600 hover:text-zinc-950"
                          )}
                        >
                          {mode.label}
                        </button>
                      );
                    })}
                  </div>

                  {kind === "freedom-wall" && (
                    <button
                      type="button"
                      aria-pressed={isAnonymous}
                      onClick={() => {
                        playAsmrSfx("tap");
                        setIsAnonymous((prev) => !prev);
                      }}
                      className={cn(
                        "inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                        isAnonymous
                          ? "border-zinc-900 bg-zinc-950 text-white"
                          : "border-zinc-300 bg-zinc-50 text-zinc-800 hover:border-zinc-500"
                      )}
                    >
                      <EyeOff
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.5}
                      />
                      <span>{isAnonymous ? "Anonymous" : "Show My Name"}</span>
                    </button>
                  )}
                </div>
                )}
              </div>

              {/* Live Red Hashtag Highlight Editor */}
              <div className="grid max-h-[220px] w-full overflow-y-auto">
                <div
                  aria-hidden="true"
                  className="pointer-events-none col-start-1 row-start-1 min-h-[120px] w-full select-none whitespace-pre-wrap break-words font-sans text-base font-normal leading-relaxed tracking-normal text-zinc-950"
                >
                  {content.length === 0 ? (
                    <span className="text-zinc-500">{placeholder}</span>
                  ) : (
                    <>
                      {segments.map((seg, idx) =>
                        seg.type === "hashtag" ? (
                          <span
                            key={`composer-seg-${idx}`}
                            className={
                              seg.isTrendingValid
                                ? "rounded-[3px] bg-red-600/10 text-[#B91C1C]"
                                : "text-[#B91C1C]"
                            }
                          >
                            {seg.value}
                          </span>
                        ) : (
                          <span key={`composer-seg-${idx}`}>{seg.value}</span>
                        )
                      )}
                      {content.endsWith("\n") ? "\u200b" : null}
                    </>
                  )}
                </div>
                <textarea
                  ref={textareaRef}
                  rows={5}
                  aria-label="Post content"
                  aria-placeholder={placeholder}
                  value={content}
                  onChange={(e) => setContent(e.target.value)}
                  className="relative z-10 col-start-1 row-start-1 h-full min-h-[120px] w-full resize-none overflow-hidden bg-transparent font-sans text-base font-normal leading-relaxed tracking-normal text-transparent caret-zinc-950 outline-none selection:bg-[#7B1113]/20"
                />
              </div>

              {/* Freedom Wall Categories */}
              {kind === "freedom-wall" && (
                <div
                  role="group"
                  aria-label="Freedom Wall category"
                  className="flex flex-wrap items-center gap-1.5"
                >
                  {FREEDOM_CATEGORIES.map((cat) => {
                    const active = category === cat.id;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          playAsmrSfx("tap");
                          setCategory(cat.id);
                        }}
                        className={cn(
                          "min-h-[36px] cursor-pointer rounded-full border px-3 py-1 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                          active
                            ? cat.badgeClass
                            : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                        )}
                      >
                        {cat.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Photo / Video Preview + Progress Bar */}
              {hasMedia && (
                <div className="relative overflow-hidden rounded-2xl border border-zinc-200/90 bg-zinc-950">
                  {mediaType === "video" ? (
                    <video
                      src={mediaPreview ?? mediaUrl ?? undefined}
                      controls
                      playsInline
                      muted
                      preload="metadata"
                      className="max-h-[300px] w-full bg-black object-contain"
                    />
                  ) : (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={mediaPreview ?? mediaUrl ?? ""}
                      alt="Selected post photo preview"
                      decoding="async"
                      className="max-h-[320px] w-full bg-zinc-100 object-cover"
                    />
                  )}

                  <button
                    type="button"
                    aria-label="Remove attached media"
                    onClick={() => {
                      playAsmrSfx("tap");
                      clearMedia();
                    }}
                    className="absolute top-2.5 right-2.5 flex h-10 w-10 cursor-pointer items-center justify-center rounded-full bg-black/70 text-white transition hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                  </button>

                  {isUploading && (
                    <div className="absolute inset-x-0 bottom-0 bg-black/75 px-3.5 py-2.5 text-white">
                      <div className="mb-1.5 flex items-center justify-between text-xs font-medium">
                        <span role="status">
                          {uploadPhase === "optimizing"
                            ? "Optimizing photo..."
                            : `Uploading ${mediaType === "video" ? "video" : "photo"}...`}
                        </span>
                        <span className="tabular-nums">
                          {uploadPhase === "optimizing"
                            ? "..."
                            : `${uploadProgress}%`}
                        </span>
                      </div>
                      <div
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={
                          uploadPhase === "optimizing" ? 15 : uploadProgress
                        }
                        className="h-1.5 w-full overflow-hidden rounded-full bg-white/25"
                      >
                        <div
                          className="h-full rounded-full bg-white transition-[width] duration-150 ease-out"
                          style={{
                            width: `${uploadPhase === "optimizing" ? 15 : uploadProgress}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {uploadPhase === "done" && mediaSizeBytes !== null && (
                    <span className="pointer-events-none absolute bottom-2.5 left-2.5 rounded-full bg-black/65 px-2.5 py-1 text-[11px] font-medium tabular-nums text-white">
                      {mediaType === "video" ? "Video" : "Photo"} ·{" "}
                      {formatBytes(mediaSizeBytes)}
                    </span>
                  )}
                </div>
              )}

              {mediaError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-800"
                >
                  <span>{mediaError}</span>
                  {canRetryUpload && (
                    <button
                      type="button"
                      onClick={handleRetryUpload}
                      className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1 rounded-full bg-rose-800 px-3 py-1 text-xs font-semibold text-white transition hover:bg-rose-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-900"
                    >
                      <RefreshCw
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.5}
                      />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              )}

              {/* Live Snap Card Preview & Theme Editor */}
              {!hasMedia && (kind === "snap" || includeCard) && (
                <div className="space-y-3 rounded-2xl border border-zinc-200/90 bg-zinc-50/70 p-3">
                  <div
                    aria-label="Snap card live preview"
                    className={cn(
                      "relative overflow-hidden rounded-2xl bg-gradient-to-br p-4 text-white shadow-inner transition-colors sm:p-5",
                      gradient
                    )}
                  >
                    <div className="editorial-grid-bg pointer-events-none absolute inset-0 opacity-30" />
                    <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/55 via-black/25 to-black/35" />
                    <div className="relative flex min-h-[132px] flex-col justify-between gap-4 sm:min-h-[152px]">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-black/45 px-2.5 py-1 text-[11px] font-medium text-white">
                          <Camera
                            aria-hidden="true"
                            className="h-3 w-3 text-white"
                            strokeWidth={1.5}
                          />
                          HAU Campus Snap
                        </span>
                        {spot && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-black/40 px-2.5 py-1 text-[11px] font-medium text-white">
                            <MapPin
                              aria-hidden="true"
                              className="h-3 w-3"
                              strokeWidth={1.5}
                            />
                            {spot}
                          </span>
                        )}
                      </div>
                      <div>
                        <p className="break-words text-base font-bold tracking-tight text-white sm:text-lg">
                          {cardLabel.trim() ||
                            (spot.trim()
                              ? `${spot.trim()} • Live Snap`
                              : "Live around HAU")}
                        </p>
                        <p className="mt-0.5 text-xs text-white/95">
                          {kind === "freedom-wall" && isAnonymous
                            ? "Anonymous Angelite"
                            : `${currentUser.firstName} ${currentUser.lastName} (${currentUser.college})`}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-zinc-700">
                      Snap Card Theme
                    </span>
                    <div className="flex items-center gap-2">
                      <div
                        role="group"
                        aria-label="Snap Card Theme"
                        className="flex items-center gap-2"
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
                              title={item.label}
                              aria-label={`Select ${item.label} gradient`}
                              className={cn(
                                "h-8 w-8 cursor-pointer rounded-full bg-gradient-to-br transition",
                                item.gradient,
                                selected
                                  ? "ring-2 ring-zinc-950 ring-offset-2"
                                  : "opacity-80 hover:opacity-100"
                              )}
                            />
                          );
                        })}
                      </div>
                      {kind !== "snap" && (
                        <button
                          type="button"
                          aria-label="Remove snap card"
                          onClick={() => {
                            playAsmrSfx("tap");
                            setIncludeCard(false);
                          }}
                          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-zinc-300 bg-white text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          <X
                            aria-hidden="true"
                            className="h-3.5 w-3.5"
                            strokeWidth={1.5}
                          />
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="text"
                    aria-label="Snap card stamp label"
                    value={cardLabel}
                    onChange={(e) => setCardLabel(e.target.value)}
                    placeholder={
                      spot.trim()
                        ? `Card stamp (e.g. ${spot.trim()} • Golden Hour)`
                        : "Card stamp (e.g. Golden Hour at HAU)"
                    }
                    className="min-h-[40px] w-full rounded-xl border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 placeholder:text-zinc-500 outline-none focus:border-zinc-900 sm:py-1.5 sm:text-xs"
                  />
                </div>
              )}

              {/* Add to your post card (optional Photo/Video, Location, and Card toggles) */}
              <div className="rounded-2xl border border-zinc-200/90 bg-white p-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-xs font-semibold text-zinc-700">
                    Add to your post
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                      className="hidden"
                      onChange={handleFileChange}
                    />
                    <button
                      type="button"
                      disabled={isUploading}
                      aria-pressed={hasMedia}
                      onClick={() => {
                        playAsmrSfx("tap");
                        fileInputRef.current?.click();
                      }}
                      className={cn(
                        "inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-60 sm:px-3",
                        hasMedia
                          ? "border-[#7B1113]/40 bg-[#7B1113]/10 text-[#7B1113]"
                          : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                      )}
                    >
                      <ImagePlus
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.5}
                      />
                      <span>
                        {isUploading
                          ? uploadPhase === "optimizing"
                            ? "Optimizing..."
                            : `${uploadProgress}%`
                          : hasMedia
                            ? "Change"
                            : "Photo / Video"}
                      </span>
                    </button>

                    <button
                      type="button"
                      aria-pressed={showLocationPicker || Boolean(spot.trim())}
                      onClick={() => {
                        playAsmrSfx("tap");
                        setShowLocationPicker((prev) => !prev);
                      }}
                      className={cn(
                        "inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-3",
                        showLocationPicker || spot.trim()
                          ? "border-[#7B1113]/40 bg-[#7B1113]/10 text-[#7B1113]"
                          : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                      )}
                    >
                      <MapPin
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.5}
                      />
                      <span>Location</span>
                    </button>

                    {kind !== "snap" && !hasMedia && (
                      <button
                        type="button"
                        aria-pressed={includeCard}
                        onClick={() => {
                          playAsmrSfx("tap");
                          setIncludeCard((prev) => !prev);
                        }}
                        className={cn(
                          "inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-3",
                          includeCard
                            ? "border-[#7B1113]/40 bg-[#7B1113]/10 text-[#7B1113]"
                            : "border-zinc-300 bg-white text-zinc-700 hover:border-zinc-500"
                        )}
                      >
                        <Palette
                          aria-hidden="true"
                          className="h-3.5 w-3.5"
                          strokeWidth={1.5}
                        />
                        <span>Card</span>
                      </button>
                    )}
                  </div>
                </div>

                {showLocationPicker && (
                  <div className="mt-2.5 flex items-center gap-2 border-t border-zinc-100 pt-2.5">
                    <LocationPicker
                      value={spot}
                      onChange={setSpot}
                      variant="field"
                      ariaLabel="Select or type campus location"
                      className="min-w-0 flex-1"
                    />
                    <button
                      type="button"
                      aria-label="Clear and close location picker"
                      onClick={() => {
                        playAsmrSfx("tap");
                        setSpot("");
                        setShowLocationPicker(false);
                      }}
                      className="inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-zinc-300 bg-white text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <X
                        aria-hidden="true"
                        className="h-4 w-4"
                        strokeWidth={1.5}
                      />
                    </button>
                  </div>
                )}
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={!canSubmit}
                aria-busy={isSubmitting || isUploading}
                className="inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#7B1113] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#5E0C0E] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                <span>
                  {isUploading
                    ? uploadPhase === "optimizing"
                      ? "Optimizing photo..."
                      : `Uploading ${uploadProgress}%...`
                    : isSubmitting
                      ? isEditing
                        ? "Saving..."
                        : "Posting..."
                      : isEditing
                        ? "Save changes"
                        : "Post"}
                </span>
              </button>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export const CreatePostModal = memo(CreatePostModalInner);
