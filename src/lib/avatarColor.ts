"use client";

import { useEffect, useState } from "react";

export interface AvatarAccent {
  r: number;
  g: number;
  b: number;
}

export const DEFAULT_AVATAR_ACCENT: AvatarAccent = { r: 123, g: 17, b: 19 };
const MONOCHROME_ACCENT: AvatarAccent = { r: 148, g: 163, b: 184 };

const accentCache = new Map<string, AvatarAccent>();
const pendingExtractions = new Map<string, Promise<AvatarAccent>>();

function rgbToHsv(
  r: number,
  g: number,
  b: number
): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const delta = max - min;

  let h = 0;
  if (delta > 0.0001) {
    if (max === rn) {
      h = 60 * (((gn - bn) / delta) % 6);
    } else if (max === gn) {
      h = 60 * ((bn - rn) / delta + 2);
    } else {
      h = 60 * ((rn - gn) / delta + 4);
    }
    if (h < 0) h += 360;
  }

  const s = max === 0 ? 0 : delta / max;
  return { h, s, v: max };
}

function clampAccentForDarkGlass(accent: AvatarAccent): AvatarAccent {
  // Keep luminance moderate so white text on #121216 always preserves >= 8:1 contrast
  const luma = 0.2126 * accent.r + 0.7152 * accent.g + 0.0722 * accent.b;
  let scale = 1;
  if (luma > 165) {
    scale = 165 / luma;
  } else if (luma > 0 && luma < 52) {
    scale = Math.min(1.8, 72 / luma);
  }

  return {
    r: Math.max(0, Math.min(255, Math.round(accent.r * scale))),
    g: Math.max(0, Math.min(255, Math.round(accent.g * scale))),
    b: Math.max(0, Math.min(255, Math.round(accent.b * scale))),
  };
}

export function getCachedAvatarAccent(avatarUrl: string): AvatarAccent | null {
  if (!avatarUrl) return DEFAULT_AVATAR_ACCENT;
  return accentCache.get(avatarUrl) ?? null;
}

export function buildDarkGlassGlow(accent: AvatarAccent): string {
  return `radial-gradient(circle at top right, rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.52), transparent 62%), radial-gradient(circle at bottom left, rgba(${accent.r}, ${accent.g}, ${accent.b}, 0.18), transparent 55%)`;
}

export function extractAvatarAccentColor(
  avatarUrl: string
): Promise<AvatarAccent> {
  if (!avatarUrl || typeof window === "undefined") {
    return Promise.resolve(DEFAULT_AVATAR_ACCENT);
  }

  const cached = accentCache.get(avatarUrl);
  if (cached) {
    return Promise.resolve(cached);
  }

  const pending = pendingExtractions.get(avatarUrl);
  if (pending) {
    return pending;
  }

  const promise = new Promise<AvatarAccent>((resolve) => {
    const img = new window.Image();
    if (!avatarUrl.startsWith("data:")) {
      img.crossOrigin = "anonymous";
    }

    const finalize = (accent: AvatarAccent) => {
      accentCache.set(avatarUrl, accent);
      pendingExtractions.delete(avatarUrl);
      resolve(accent);
    };

    img.onload = () => {
      try {
        const size = 48;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d", { willReadFrequently: true });
        if (!ctx) {
          finalize(DEFAULT_AVATAR_ACCENT);
          return;
        }

        ctx.drawImage(img, 0, 0, size, size);
        const { data } = ctx.getImageData(0, 0, size, size);

        // 24 hue buckets (15 deg each)
        const buckets = Array.from({ length: 24 }, () => ({
          weight: 0,
          rSum: 0,
          gSum: 0,
          bSum: 0,
        }));

        let totalVibrantWeight = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const a = data[i + 3];

          if (a < 120) continue;

          const { h, s, v } = rgbToHsv(r, g, b);
          if (v < 0.14) continue;
          if (v > 0.94 && s < 0.16) continue;
          if (s < 0.16) continue;

          let weight = s * s * (0.35 + 0.65 * v);
          // Softly downweight desaturated skin-tone hues so clothing/bg accents stand out
          if (h >= 14 && h <= 38 && s < 0.45) {
            weight *= 0.35;
          }

          const bucketIndex = Math.min(23, Math.floor(h / 15));
          const bucket = buckets[bucketIndex];
          bucket.weight += weight;
          bucket.rSum += r * weight;
          bucket.gSum += g * weight;
          bucket.bSum += b * weight;
          totalVibrantWeight += weight;
        }

        if (totalVibrantWeight < 1.2) {
          finalize(MONOCHROME_ACCENT);
          return;
        }

        let best = buckets[0];
        for (let i = 1; i < buckets.length; i++) {
          if (buckets[i].weight > best.weight) {
            best = buckets[i];
          }
        }

        if (best.weight <= 0) {
          finalize(MONOCHROME_ACCENT);
          return;
        }

        const rawAccent: AvatarAccent = {
          r: best.rSum / best.weight,
          g: best.gSum / best.weight,
          b: best.bSum / best.weight,
        };

        finalize(clampAccentForDarkGlass(rawAccent));
      } catch {
        finalize(DEFAULT_AVATAR_ACCENT);
      }
    };

    img.onerror = () => {
      finalize(DEFAULT_AVATAR_ACCENT);
    };

    img.src = avatarUrl;
  });

  pendingExtractions.set(avatarUrl, promise);
  return promise;
}

export function useAvatarAccent(avatarUrl: string): AvatarAccent {
  const [resolved, setResolved] = useState<{
    url: string;
    accent: AvatarAccent;
  } | null>(null);

  useEffect(() => {
    if (!avatarUrl || accentCache.has(avatarUrl)) return;
    let cancelled = false;

    void extractAvatarAccentColor(avatarUrl).then((accent) => {
      if (!cancelled) {
        setResolved({ url: avatarUrl, accent });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [avatarUrl]);

  return (
    getCachedAvatarAccent(avatarUrl) ??
    (resolved?.url === avatarUrl ? resolved.accent : DEFAULT_AVATAR_ACCENT)
  );
}
