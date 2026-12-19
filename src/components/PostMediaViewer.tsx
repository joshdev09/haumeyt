"use client";

import { memo, useEffect, useRef, useState } from "react";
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
  const [nearViewport, setNearViewport] = useState(false);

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
        className={cn(
          "overflow-hidden rounded-2xl border border-zinc-200/80 bg-black",
          className
        )}
      >
        <video
          ref={videoRef}
          src={mediaUrl}
          controls
          playsInline
          preload={nearViewport ? "metadata" : "none"}
          className={cn("w-full bg-black object-contain", videoMaxHeightClass)}
        />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-zinc-200/80 bg-zinc-100",
        className
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={mediaUrl}
        alt={alt}
        loading="lazy"
        decoding="async"
        className={cn("w-full object-cover", imageMaxHeightClass)}
      />
    </div>
  );
}

export const PostMediaViewer = memo(PostMediaViewerInner);
