"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import { Check, Upload } from "lucide-react";
import { motion } from "framer-motion";
import { DEFAULT_AVATARS } from "@/lib/constants";
import { compressImageForUpload } from "@/lib/mediaUtils";
import { cn, playAsmrSfx } from "@/lib/utils";

interface AvatarGalleryProps {
  selectedAvatar: string;
  onSelect: (avatarUrl: string) => void;
  sfxEnabled?: boolean;
}

export function AvatarGallery({
  selectedAvatar,
  onSelect,
  sfxEnabled = true,
}: AvatarGalleryProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const isCustomUpload =
    Boolean(selectedAvatar) &&
    !DEFAULT_AVATARS.some((item) => item.url === selectedAvatar);

  function readAsDataUrlFallback(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        playAsmrSfx("select", sfxEnabled);
        onSelect(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleUploadChange(
    event: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = event.target.files?.[0];
    if (!file) return;
    setUploadError(null);

    const allowed = new Set([
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
    ]);
    if (!allowed.has(file.type)) {
      setUploadError("Please choose a PNG, JPG, WebP, or GIF image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setUploadError("Image must be 5 MB or smaller.");
      return;
    }

    setUploading(true);
    try {
      const optimizedFile = await compressImageForUpload(file, 512, 0.78);
      const formData = new FormData();
      formData.append("file", optimizedFile);

      const res = await fetch("/api/profile/avatar", {
        method: "POST",
        body: formData,
      });
      const data = (await res.json()) as {
        ok?: boolean;
        url?: string;
        fallbackAllowed?: boolean;
        error?: string;
      };

      if (res.ok && data.ok && data.url) {
        playAsmrSfx("select", sfxEnabled);
        onSelect(data.url);
        return;
      }

      if (data.fallbackAllowed) {
        readAsDataUrlFallback(optimizedFile);
        return;
      }

      setUploadError(data.error ?? "Unable to upload avatar photo.");
    } catch {
      readAsDataUrlFallback(file);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-zinc-900">
            6 custom HAU avatars
          </p>
          <p className="text-sm text-zinc-600">
            Pick a signature look or upload your own photo.
          </p>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif"
          className="hidden"
          onChange={handleUploadChange}
        />

        <button
          type="button"
          disabled={uploading}
          aria-busy={uploading}
          onClick={() => {
            playAsmrSfx("click", sfxEnabled);
            fileInputRef.current?.click();
          }}
          className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-zinc-300 bg-white px-4 py-2.5 text-xs font-semibold text-zinc-900 shadow-xs transition hover:border-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] active:scale-95 disabled:opacity-60"
        >
          <Upload aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>{uploading ? "Uploading..." : "Upload Photo"}</span>
        </button>
      </div>

      {uploadError && (
        <p
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-800"
        >
          {uploadError}
        </p>
      )}

      {isCustomUpload && (
        <motion.div
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 rounded-2xl border border-zinc-900 bg-zinc-950 p-3 text-white"
        >
          <Image
            src={selectedAvatar}
            alt="Uploaded avatar preview"
            width={48}
            height={48}
            unoptimized
            className="h-12 w-12 rounded-full object-cover ring-2 ring-amber-400"
          />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium">Custom photo selected</p>
            <p className="truncate text-xs text-zinc-300">
              Looking sharp! You can still switch to a custom avatar below.
            </p>
          </div>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-amber-400 text-zinc-950">
            <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
          </span>
        </motion.div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {DEFAULT_AVATARS.map((avatar) => {
          const active = selectedAvatar === avatar.url;
          return (
            <motion.button
              key={avatar.id}
              type="button"
              whileHover={{ y: -2 }}
              whileTap={{ scale: 0.97 }}
              onClick={() => {
                playAsmrSfx("select", sfxEnabled);
                onSelect(avatar.url);
              }}
              className={cn(
                "group relative flex flex-col items-center rounded-2xl border p-3 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:p-3.5",
                active
                  ? "border-zinc-950 bg-white shadow-md ring-2 ring-zinc-950/10"
                  : "border-zinc-200/90 bg-white/80 hover:border-zinc-400"
              )}
            >
              <div className="relative mb-2.5">
                <Image
                  src={avatar.url}
                  alt={avatar.title}
                  width={76}
                  height={76}
                  unoptimized
                  className="h-16 w-16 rounded-full object-cover transition group-hover:scale-105 sm:h-[72px] sm:w-[72px]"
                />
                {active && (
                  <motion.span
                    layoutId="avatar-check"
                    className="absolute -right-1 -bottom-1 flex h-6 w-6 items-center justify-center rounded-full bg-zinc-950 text-white shadow"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </motion.span>
                )}
              </div>
              <p className="text-xs font-semibold text-zinc-900">{avatar.title}</p>
              <p className="mt-0.5 text-[11px] text-zinc-500">{avatar.vibe}</p>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}
