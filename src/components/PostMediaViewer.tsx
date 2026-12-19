"use client";

import { memo, useEffect, useMemo, useRef, useState } from "react";
import {
  computeMediaOrientationLayout,
  type MediaOrientationLayout,
} from "@/lib/mediaUtils";
import { cn } from "@/lib/utils";
import type { PostMediaType } from "@/types";

interface PostMediaViewerProps {
  mediaUrl: string;
  mediaType?: PostMediaType;
  alt: string;
  className?: string;
  videoMaxHeightClass?: string;
  imageMaxHeightClass?: string;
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
}: PostMediaViewerProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const [layout, setLayout] = useState<MediaOrientationLayout | null>(null);

  const maxImageHeightPx = useMemo(
    () => parseMaxHeightPx(imageMaxHeightClass, 500),
    [imageMaxHeightClass]
  );
  const maxVideoHeightPx = useMemo(
    () => parseMaxHeightPx(videoMaxHeightClass, 480),
    [videoMaxHeightClass]
  );

  // Sync cached image orientation asynchronously when mediaUrl changes.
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
      } else {
        setLayout(null);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [maxImageHeightPx, mediaType, mediaUrl]);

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
      <div
        ref={containerRef}
        style={
          layout?.maxWidthPx
            ? { maxWidth: `min(100%, ${layout.maxWidthPx}px)` }
            : undefined
        }
        className={cn(
          "w-full overflow-hidden rounded-2xl border border-zinc-200/80 bg-black",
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
      </div>
    );
  }

  return (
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
        "w-full overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-100",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        ref={imgRef}
        src={mediaUrl}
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
        }}
        className={cn(
          layout?.isExtremeTall
            ? "block h-full w-full object-cover object-top"
            : cn("block h-auto w-full object-contain", imageMaxHeightClass)
        )}
      />
    </div>
  );
}

export const PostMediaViewer = memo(PostMediaViewerInner);
