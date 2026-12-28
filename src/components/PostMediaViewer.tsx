"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Maximize2, RefreshCw } from "lucide-react";
import {
  MediaLightbox,
  type MediaLightboxMeta,
} from "@/components/MediaLightbox";
import {
  computeMediaOrientationLayout,
  getOptimizedMediaSrc,
  shouldUnoptimizeImage,
  type MediaOrientationLayout,
} from "@/lib/mediaUtils";
import { cn, playAsmrSfx } from "@/lib/utils";
import type { PostMediaType } from "@/types";

interface PostMediaViewerProps {
  mediaUrl: string;
  mediaType?: PostMediaType;
  alt: string;
  className?: string;
  videoMaxHeightClass?: string;
  imageMaxHeightClass?: string;
  lightboxMeta?: MediaLightboxMeta;
}

function parseMaxHeightPx(className: string, fallback: number): number {
  const match = className.match(/max-h-\[(\d+)px\]/);
  if (!match) return fallback;
  const parsed = Number.parseInt(match[1], 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function PostMediaViewerInner({
  mediaUrl,
  mediaType = "image",
  alt,
  className,
  videoMaxHeightClass = "max-h-[480px]",
  imageMaxHeightClass = "max-h-[520px]",
  lightboxMeta,
}: PostMediaViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [layout, setLayout] = useState<MediaOrientationLayout | null>(null);
  const [loadedUrl, setLoadedUrl] = useState<string | null>(null);
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const [fallbackRawUrl, setFallbackRawUrl] = useState<string | null>(null);
  const [retryCount, setRetryCount] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [videoStartTimeSec, setVideoStartTimeSec] = useState(0);

  const isOptimized = !shouldUnoptimizeImage(mediaUrl) && fallbackRawUrl !== mediaUrl;
  const imageSrc = useMemo(
    () => (isOptimized ? getOptimizedMediaSrc(mediaUrl, 828) : mediaUrl),
    [isOptimized, mediaUrl]
  );
  const imageSrcSet = useMemo(
    () =>
      isOptimized
        ? `${getOptimizedMediaSrc(mediaUrl, 640)} 640w, ${getOptimizedMediaSrc(mediaUrl, 828)} 828w, ${getOptimizedMediaSrc(mediaUrl, 1080)} 1080w`
        : undefined,
    [isOptimized, mediaUrl]
  );

  const isLoaded = loadedUrl === mediaUrl;
  const hasError = failedUrl === mediaUrl;

  const maxImageHeightPx = useMemo(
    () => parseMaxHeightPx(imageMaxHeightClass, 500),
    [imageMaxHeightClass]
  );
  const maxVideoHeightPx = useMemo(
    () => parseMaxHeightPx(videoMaxHeightClass, 480),
    [videoMaxHeightClass]
  );

  // Sync cached image orientation & load status asynchronously when mediaUrl changes.
  useEffect(() => {
    if (mediaType === "video") return;
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const img = imgRef.current;
      if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        setLayout(
          computeMediaOrientationLayout(
            img.naturalWidth,
            img.naturalHeight,
            maxImageHeightPx
          )
        );
        setLoadedUrl(mediaUrl);
      } else {
        setLayout(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [maxImageHeightPx, mediaType, mediaUrl, retryCount]);

  useEffect(() => {
    if (mediaType !== "video") return;
    const container = containerRef.current;
    if (!container) return;

    const loadObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        if (entry.isIntersecting) {
          setNearViewport(true);
        }
      },
      { rootMargin: "200px 0px" }
    );

    const pauseObserver = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        const video = videoRef.current;
        if (!entry || !video) return;
        if (!entry.isIntersecting && !video.paused) {
          video.pause();
        }
      },
      { threshold: 0.15 }
    );

    loadObserver.observe(container);
    pauseObserver.observe(container);

    return () => {
      loadObserver.disconnect();
      pauseObserver.disconnect();
    };
  }, [mediaType]);

  if (mediaType === "video") {
    return (
      <>
        <div
          ref={containerRef}
          style={
            layout?.maxWidthPx
              ? { maxWidth: `min(100%, ${layout.maxWidthPx}px)` }
              : undefined
          }
          className={cn(
            "relative w-full overflow-hidden rounded-2xl border border-zinc-200/80 bg-black",
            className
          )}
        >
          <video
            ref={videoRef}
            src={mediaUrl}
            controls
            playsInline
            preload={nearViewport ? "metadata" : "none"}
            onLoadedMetadata={(event) => {
              const { videoWidth, videoHeight } = event.currentTarget;
              setLayout(
                computeMediaOrientationLayout(
                  videoWidth,
                  videoHeight,
                  maxVideoHeightPx
                )
              );
            }}
            className={cn("block w-full bg-black object-contain", videoMaxHeightClass)}
          />
          <button
            type="button"
            aria-label="Watch video up close"
            title="View up close"
            onClick={() => {
              playAsmrSfx("tap");
              const currentVideo = videoRef.current;
              setVideoStartTimeSec(currentVideo?.currentTime ?? 0);
              currentVideo?.pause();
              setLightboxOpen(true);
            }}
            className="absolute top-2.5 right-2.5 flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/65 text-white backdrop-blur-xs transition hover:bg-black/85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            <Maximize2
              aria-hidden="true"
              className="h-4.5 w-4.5"
              strokeWidth={1.6}
            />
          </button>
        </div>

        <MediaLightbox
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          mode="video"
          mediaUrl={mediaUrl}
          alt={alt}
          initialVideoTimeSec={videoStartTimeSec}
          meta={lightboxMeta}
        />
      </>
    );
  }

  return (
    <>
      <div
        style={
          layout?.maxWidthPx
            ? {
                maxWidth: `min(100%, ${layout.maxWidthPx}px)`,
                ...(layout.isExtremeTall
                  ? { aspectRatio: String(layout.clampedRatio) }
                  : {}),
              }
            : undefined
        }
        className={cn(
          "relative w-full overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-100",
          !isLoaded && !hasError && "min-h-[180px]",
          className
        )}
      >
        {!isLoaded && !hasError && (
          <div
            aria-hidden="true"
            className="absolute inset-0 animate-pulse bg-zinc-200/80"
          />
        )}

        {hasError ? (
          <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 bg-zinc-100 px-4 py-8 text-center">
            <p className="text-xs font-medium text-zinc-700">
              Could not load image on your connection.
            </p>
            <button
              type="button"
              onClick={() => {
                setFailedUrl(null);
                setLoadedUrl(null);
                setFallbackRawUrl(null);
                setRetryCount((count) => count + 1);
              }}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-full border border-zinc-400 bg-white px-4 text-xs font-semibold text-zinc-950 transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Retry</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            aria-label="View photo up close"
            onClick={() => {
              playAsmrSfx("tap");
              setLightboxOpen(true);
            }}
            className={cn(
              "group relative block w-full cursor-zoom-in text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
              layout?.isExtremeTall && "h-full"
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={`${mediaUrl}-${isOptimized ? "opt" : "raw"}-${retryCount}`}
              ref={imgRef}
              src={imageSrc}
              srcSet={imageSrcSet}
              sizes={imageSrcSet ? "(max-width: 640px) 100vw, 680px" : undefined}
              alt={alt}
              loading="lazy"
              decoding="async"
              onLoad={(event) => {
                const { naturalWidth, naturalHeight } = event.currentTarget;
                setLayout(
                  computeMediaOrientationLayout(
                    naturalWidth,
                    naturalHeight,
                    maxImageHeightPx
                  )
                );
                setLoadedUrl(mediaUrl);
                setFailedUrl(null);
              }}
              onError={() => {
                if (isOptimized) {
                  setFallbackRawUrl(mediaUrl);
                  return;
                }
                setFailedUrl(mediaUrl);
              }}
              className={cn(
                "transition-opacity duration-200",
                isLoaded ? "opacity-100" : "opacity-0",
                layout?.isExtremeTall
                  ? "block h-full w-full object-cover object-top"
                  : cn("block h-auto w-full object-contain", imageMaxHeightClass)
              )}
            />
            {isLoaded && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute right-2.5 bottom-2.5 flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white opacity-0 backdrop-blur-xs transition group-hover:opacity-100 group-focus-visible:opacity-100"
              >
                <Maximize2 className="h-4 w-4" strokeWidth={1.6} />
              </span>
            )}
          </button>
        )}
      </div>

      <MediaLightbox
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        mode="image"
        mediaUrl={mediaUrl}
        alt={alt}
        meta={lightboxMeta}
      />
    </>
  );
}

export const PostMediaViewer = memo(PostMediaViewerInner);
