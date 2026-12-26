import type { PostMediaType } from "@/types";

const ALLOWED_IMAGES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

const ALLOWED_VIDEOS = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);

const EXT_TO_MIME: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * 1024 * 1024;

export interface NetworkProfile {
  isConstrained: boolean;
  maxImageDimension: number;
  imageQuality: number;
  skipThresholdBytes: number;
  captureDimension: number;
  captureQuality: number;
}

interface NetworkInformationLike {
  saveData?: boolean;
  effectiveType?: string;
  downlink?: number;
}

export function getNetworkProfile(): NetworkProfile {
  const standard: NetworkProfile = {
    isConstrained: false,
    maxImageDimension: 1280,
    imageQuality: 0.74,
    skipThresholdBytes: 85 * 1024,
    captureDimension: 1080,
    captureQuality: 0.74,
  };

  if (typeof navigator === "undefined") {
    return standard;
  }

  const nav = navigator as Navigator & {
    connection?: NetworkInformationLike;
    mozConnection?: NetworkInformationLike;
    webkitConnection?: NetworkInformationLike;
  };
  const conn = nav.connection ?? nav.mozConnection ?? nav.webkitConnection;
  if (!conn) {
    return standard;
  }

  const eff = conn.effectiveType?.toLowerCase() ?? "";
  const isSlowType = eff === "slow-2g" || eff === "2g" || eff === "3g";
  const isLowDownlink =
    typeof conn.downlink === "number" &&
    conn.downlink > 0 &&
    conn.downlink < 2.5;

  if (conn.saveData === true || isSlowType || isLowDownlink) {
    return {
      isConstrained: true,
      maxImageDimension: 960,
      imageQuality: 0.68,
      skipThresholdBytes: 60 * 1024,
      captureDimension: 960,
      captureQuality: 0.68,
    };
  }

  return standard;
}

const SUPABASE_PUBLIC_STORAGE_REGEX =
  /^https:\/\/[^/]+\.supabase\.co\/storage\/v1\/object\/public\//i;

export function shouldUnoptimizeImage(src?: string | null): boolean {
  if (!src) return true;
  if (!SUPABASE_PUBLIC_STORAGE_REGEX.test(src)) return true;
  const pathWithoutQuery = src.split("?")[0]?.toLowerCase() ?? "";
  if (pathWithoutQuery.endsWith(".gif")) return true;
  return false;
}

export function getOptimizedMediaSrc(
  url: string,
  width: 640 | 828 | 1080 = 828
): string {
  if (shouldUnoptimizeImage(url)) return url;
  const resolvedWidth =
    typeof navigator !== "undefined" && getNetworkProfile().isConstrained
      ? 640
      : width;
  return `/_next/image?url=${encodeURIComponent(url)}&w=${resolvedWidth}&q=75`;
}

export interface ResolvedMediaInfo {
  mimeType: string;
  mediaType: PostMediaType;
}

export function resolveMediaFileInfo(file: File): ResolvedMediaInfo | null {
  const baseMime = file.type.split(";")[0]?.trim().toLowerCase() ?? "";
  let mimeType =
    baseMime === "image/jpg"
      ? "image/jpeg"
      : baseMime === "video/x-m4v"
        ? "video/mp4"
        : baseMime;

  if (!ALLOWED_IMAGES.has(mimeType) && !ALLOWED_VIDEOS.has(mimeType)) {
    const ext = file.name.split(".").pop()?.trim().toLowerCase() ?? "";
    const inferred = EXT_TO_MIME[ext];
    if (!inferred) {
      return null;
    }
    mimeType = inferred;
  }

  return {
    mimeType,
    mediaType: ALLOWED_VIDEOS.has(mimeType) ? "video" : "image",
  };
}

export type MediaValidationResult =
  | { ok: true; mediaType: PostMediaType; mimeType: string }
  | { ok: false; error: string };

export function validateMediaFile(file: File): MediaValidationResult {
  const info = resolveMediaFileInfo(file);
  if (!info) {
    return {
      ok: false,
      error:
        "Please choose a PNG, JPG, WebP, GIF photo or MP4, WebM, MOV video.",
    };
  }

  if (info.mediaType === "image" && file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: "Photos must be 10 MB or smaller.",
    };
  }

  if (info.mediaType === "video" && file.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: "Videos must be 25 MB or smaller.",
    };
  }

  return { ok: true, mediaType: info.mediaType, mimeType: info.mimeType };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

function loadHtmlImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new window.Image();
    img.decoding = "async";
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Could not decode image."));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

export async function compressImageForUpload(
  file: File,
  maxDimension?: number,
  quality?: number
): Promise<File> {
  const info = resolveMediaFileInfo(file);
  if (!info || info.mediaType !== "image") {
    return file;
  }
  if (info.mimeType === "image/gif") {
    return file;
  }
  const profile = getNetworkProfile();
  const resolvedMaxDim = maxDimension ?? profile.maxImageDimension;
  const resolvedQuality = quality ?? profile.imageQuality;
  if (file.size < profile.skipThresholdBytes) {
    return file;
  }
  if (typeof document === "undefined") {
    return file;
  }

  let bitmap: ImageBitmap | null = null;
  let fallbackImg: HTMLImageElement | null = null;

  try {
    let sourceWidth = 0;
    let sourceHeight = 0;

    if (typeof createImageBitmap === "function") {
      try {
        bitmap = await createImageBitmap(file);
        sourceWidth = bitmap.width;
        sourceHeight = bitmap.height;
      } catch {
        bitmap = null;
      }
    }

    if (!bitmap) {
      fallbackImg = await loadHtmlImage(file);
      sourceWidth = fallbackImg.naturalWidth;
      sourceHeight = fallbackImg.naturalHeight;
    }

    if (sourceWidth <= 0 || sourceHeight <= 0) {
      return file;
    }

    const longestSide = Math.max(sourceWidth, sourceHeight);
    const scale = longestSide > resolvedMaxDim ? resolvedMaxDim / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
    const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return file;
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    if (bitmap) {
      ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    } else if (fallbackImg) {
      ctx.drawImage(fallbackImg, 0, 0, targetWidth, targetHeight);
    }

    let blob = await canvasToBlob(canvas, "image/webp", resolvedQuality);
    let outMime = "image/webp";
    let outExt = "webp";

    if (!blob || blob.type !== "image/webp") {
      blob = await canvasToBlob(canvas, "image/jpeg", resolvedQuality);
      outMime = "image/jpeg";
      outExt = "jpg";
    }

    if (!blob || blob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "photo";
    return new File([blob], `${baseName}.${outExt}`, {
      type: outMime,
      lastModified: Date.now(),
    });
  } catch {
    return file;
  } finally {
    bitmap?.close();
  }
}

function uploadOnceToSignedUrl(
  signedUrl: string,
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Upload cancelled.", "AbortError"));
      return;
    }

    const xhr = new XMLHttpRequest();
    xhr.open("PUT", signedUrl, true);
    xhr.timeout = 45000;
    xhr.setRequestHeader("x-upsert", "false");

    const onAbort = () => {
      xhr.abort();
    };
    signal?.addEventListener("abort", onAbort, { once: true });

    const cleanup = () => {
      signal?.removeEventListener("abort", onAbort);
    };

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        const pct = Math.min(100, Math.round((event.loaded / event.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100);
        resolve();
      } else {
        const err = new Error(
          "Could not upload media to storage. Please check your connection and retry."
        ) as Error & { status?: number };
        err.status = xhr.status;
        reject(err);
      }
    };

    xhr.ontimeout = () => {
      cleanup();
      const err = new Error(
        "Upload timed out on your connection. Please retry."
      ) as Error & { retryable?: boolean };
      err.retryable = true;
      reject(err);
    };

    xhr.onerror = () => {
      cleanup();
      const err = new Error(
        "Network error while uploading media. Please retry."
      ) as Error & { retryable?: boolean };
      err.retryable = true;
      reject(err);
    };

    xhr.onabort = () => {
      cleanup();
      reject(new DOMException("Upload cancelled.", "AbortError"));
    };

    const formData = new FormData();
    formData.append("cacheControl", "31536000");
    formData.append("", file);
    xhr.send(formData);
  });
}

function waitWithAbort(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException("Upload cancelled.", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException("Upload cancelled.", "AbortError"));
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

export async function uploadFileToSignedUrl(
  signedUrl: string,
  file: File,
  onProgress: (percent: number) => void,
  signal?: AbortSignal
): Promise<void> {
  try {
    await uploadOnceToSignedUrl(signedUrl, file, onProgress, signal);
  } catch (err) {
    if (signal?.aborted || (err instanceof DOMException && err.name === "AbortError")) {
      throw err;
    }
    const typedErr = err as Error & { status?: number; retryable?: boolean };
    const shouldRetry =
      typedErr.retryable === true ||
      (typeof typedErr.status === "number" && typedErr.status >= 500);
    if (!shouldRetry) {
      throw err;
    }
    await waitWithAbort(800, signal);
    onProgress(5);
    await uploadOnceToSignedUrl(signedUrl, file, onProgress, signal);
  }
}

export type MediaOrientation = "portrait" | "square" | "landscape";

export interface MediaOrientationLayout {
  orientation: MediaOrientation;
  ratio: number;
  clampedRatio: number;
  maxWidthPx: number | null;
  isExtremeTall: boolean;
}

export function computeMediaOrientationLayout(
  naturalWidth: number,
  naturalHeight: number,
  maxHeightPx = 520
): MediaOrientationLayout | null {
  if (
    !Number.isFinite(naturalWidth) ||
    !Number.isFinite(naturalHeight) ||
    naturalWidth <= 0 ||
    naturalHeight <= 0
  ) {
    return null;
  }

  const ratio = naturalWidth / naturalHeight;
  const safeMaxHeight =
    Number.isFinite(maxHeightPx) && maxHeightPx > 0 ? maxHeightPx : 520;

  if (ratio < 0.92) {
    const isExtremeTall = ratio < 0.56;
    const clampedRatio = isExtremeTall ? 0.56 : ratio;
    return {
      orientation: "portrait",
      ratio,
      clampedRatio,
      maxWidthPx: Math.round(safeMaxHeight * clampedRatio),
      isExtremeTall,
    };
  }

  if (ratio <= 1.08) {
    return {
      orientation: "square",
      ratio,
      clampedRatio: ratio,
      maxWidthPx: Math.round(safeMaxHeight * ratio),
      isExtremeTall: false,
    };
  }

  return {
    orientation: "landscape",
    ratio,
    clampedRatio: ratio,
    maxWidthPx: null,
    isExtremeTall: false,
  };
}
