"use client";

import { useEffect } from "react";
import Image from "next/image";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Share, X } from "lucide-react";

interface PwaInstallModalProps {
  open: boolean;
  isIos: boolean;
  onClose: () => void;
}

export function PwaInstallModal({
  open,
  isIos,
  onClose,
}: PwaInstallModalProps) {
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    if (!open) return;
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          onClick={(event) => {
            if (event.target === event.currentTarget) onClose();
          }}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
        >
          <motion.div
            initial={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 8 }
            }
            transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
            className="relative w-full max-w-sm rounded-3xl border border-zinc-200 bg-white p-6 text-center shadow-2xl"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Close install guide"
              className="absolute top-3.5 right-3.5 inline-flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
            >
              <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
            </button>

            <Image
              src="/logo/holyangel_logo.svg"
              alt="Holy Angel University"
              width={48}
              height={48}
              unoptimized
              className="mx-auto h-12 w-12 object-contain"
            />

            <h2
              id="pwa-install-guide-title"
              className="mt-4 text-lg font-bold tracking-tight text-[#0F0F13]"
            >
              Install HAUmeyt
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-zinc-700">
              Add HAUmeyt to your home screen for faster campus access and a
              full-screen app feel.
            </p>

            <div className="mt-4 rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5 text-left text-xs leading-relaxed text-zinc-800">
              {isIos ? (
                <ol className="space-y-2">
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-zinc-950">1.</span>
                    <span className="inline-flex flex-wrap items-center gap-1">
                      Tap the
                      <Share
                        aria-hidden="true"
                        className="inline h-3.5 w-3.5 text-zinc-950"
                        strokeWidth={1.5}
                      />
                      <span className="font-semibold text-zinc-950">Share</span>
                      icon in Safari&apos;s toolbar.
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-zinc-950">2.</span>
                    <span>
                      Scroll down and select{" "}
                      <span className="font-semibold text-zinc-950">
                        Add to Home Screen
                      </span>
                      .
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-zinc-950">3.</span>
                    <span>
                      Tap{" "}
                      <span className="font-semibold text-zinc-950">Add</span>{" "}
                      in the top right to install HAUmeyt.
                    </span>
                  </li>
                </ol>
              ) : (
                <ol className="space-y-2">
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-zinc-950">1.</span>
                    <span>
                      Open your browser menu (three dots or install icon in the
                      address bar).
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-zinc-950">2.</span>
                    <span>
                      Choose{" "}
                      <span className="font-semibold text-zinc-950">
                        Install app
                      </span>{" "}
                      or{" "}
                      <span className="font-semibold text-zinc-950">
                        Add to Home screen
                      </span>
                      .
                    </span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="font-semibold text-zinc-950">3.</span>
                    <span>Confirm to pin HAUmeyt to your device.</span>
                  </li>
                </ol>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="mt-5 inline-flex min-h-[48px] w-full cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-5 text-sm font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
            >
              Got it
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
