"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Clock,
  Copy,
  Mail,
  MapPin,
  MessageCircle,
  Share2,
  ShieldCheck,
  UserCheck,
  X,
} from "lucide-react";
import { LocationPicker } from "@/components/LocationPicker";
import { CAMPUS_SPOTS } from "@/lib/constants";
import {
  buildEmailShareHref,
  buildMessengerShareHref,
  buildSessionShareText,
  getStoredProfile,
  playAsmrSfx,
} from "@/lib/utils";
import type { SessionDetailsCard } from "@/types";

interface SessionShareModalProps {
  open: boolean;
  onClose: () => void;
  defaultPartnerName?: string;
  defaultCampusSpot?: string;
  onSendToChat?: (card: SessionDetailsCard) => void;
}

export function SessionShareModal({
  open,
  onClose,
  defaultPartnerName = "Bea Mendoza",
  defaultCampusSpot = CAMPUS_SPOTS[0],
  onSendToChat,
}: SessionShareModalProps) {
  const [partnerName, setPartnerName] = useState(defaultPartnerName);
  const [campusSpot, setCampusSpot] = useState(defaultCampusSpot);
  const [time, setTime] = useState("Today, 4:30 PM");
  const [copied, setCopied] = useState(false);
  const [stampedCard, setStampedCard] = useState<SessionDetailsCard | null>(null);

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

  const activePartner = partnerName.trim() || defaultPartnerName;
  const activeSpot = campusSpot.trim() || defaultCampusSpot;
  const spotOptions = CAMPUS_SPOTS.includes(defaultCampusSpot)
    ? CAMPUS_SPOTS
    : [defaultCampusSpot, ...CAMPUS_SPOTS];

  const previewCard: SessionDetailsCard = stampedCard ?? {
    id: "preview",
    time: time.trim() || "Right now",
    campusSpot: activeSpot,
    partnerName: activePartner,
    partnerVerified: true,
    createdBy: getStoredProfile()
      ? `${getStoredProfile()?.firstName} ${getStoredProfile()?.lastName}`
      : "Verified Angelite",
    issuedAt: "Verified HAU Check-In",
  };

  async function ensureVerifiedCard(): Promise<SessionDetailsCard> {
    try {
      const response = await fetch("/api/session-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          time: previewCard.time,
          campusSpot: previewCard.campusSpot,
          partnerName: previewCard.partnerName,
          createdBy: previewCard.createdBy,
        }),
      });
      if (response.ok) {
        const data = (await response.json()) as { card: SessionDetailsCard };
        setStampedCard(data.card);
        return data.card;
      }
    } catch {
      // Fallback to client preview card cleanly.
    }
    return previewCard;
  }

  async function handleCopy() {
    playAsmrSfx("select");
    const card = await ensureVerifiedCard();
    try {
      await navigator.clipboard.writeText(buildSessionShareText(card));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure silently.
    }
  }

  async function handleNativeShare() {
    playAsmrSfx("click");
    const card = await ensureVerifiedCard();
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: "HAUmeyt Verified Session Details",
          text: buildSessionShareText(card),
        });
        return;
      } catch {
        // User dismissed native share sheet.
      }
    }
    await handleCopy();
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/45 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="session-share-modal-title"
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 10 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-zinc-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-zinc-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-9 w-9 items-center justify-center rounded-2xl bg-[#7B1113]/10 text-[#7B1113]"
                >
                  <ShieldCheck className="h-5 w-5" strokeWidth={1.5} />
                </span>
                <div>
                  <h2
                    id="session-share-modal-title"
                    className="text-sm font-semibold text-zinc-950"
                  >
                    Share Session Details
                  </h2>
                  <p className="text-xs text-zinc-600">
                    Send a quick session card to a friend or guardian.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close session details modal"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950"
              >
                <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              <div className="grid grid-cols-1 gap-3">
                <label className="block">
                  <span className="mb-1 block text-xs font-medium text-zinc-600">
                    Verified Partner Name
                  </span>
                  <input
                    type="text"
                    value={partnerName}
                    onChange={(e) => setPartnerName(e.target.value)}
                    placeholder="e.g. Kyla Santos"
                    className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-base text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white sm:text-sm"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Campus Spot
                    </span>
                    <LocationPicker
                      value={campusSpot}
                      onChange={setCampusSpot}
                      options={spotOptions}
                      variant="field"
                      ariaLabel="Select or type session campus spot"
                    />
                  </div>

                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-zinc-600">
                      Time
                    </span>
                    <input
                      type="text"
                      value={time}
                      onChange={(e) => setTime(e.target.value)}
                      placeholder="Today, 4:30 PM"
                      className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-base text-zinc-900 outline-none transition focus:border-zinc-900 focus:bg-white sm:text-sm"
                    />
                  </label>
                </div>
              </div>

              <div className="rounded-2xl border border-[#7B1113]/20 bg-gradient-to-br from-[#7B1113]/[0.05] via-amber-50/40 to-white p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#7B1113] px-2.5 py-0.5 text-[11px] font-medium text-white">
                    <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                    HAUmeyt Safety Card
                  </span>
                  <span className="text-[11px] font-mono text-zinc-600">
                    HAU VERIFIED
                  </span>
                </div>

                <div className="space-y-2 text-sm">
                  <div className="flex items-center gap-2 text-zinc-800">
                    <Clock aria-hidden="true" className="h-4 w-4 text-[#7B1113]" strokeWidth={1.5} />
                    <span className="text-zinc-600">Time:</span>
                    <span className="font-medium">{previewCard.time}</span>
                  </div>
                  <div className="flex items-center gap-2 text-zinc-800">
                    <MapPin aria-hidden="true" className="h-4 w-4 text-[#7B1113]" strokeWidth={1.5} />
                    <span className="text-zinc-600">Campus Spot:</span>
                    <span className="font-medium">{previewCard.campusSpot}</span>
                  </div>
                  <div className="flex items-center gap-2 text-zinc-800">
                    <UserCheck aria-hidden="true" className="h-4 w-4 text-emerald-700" strokeWidth={1.5} />
                    <span className="text-zinc-600">Verified Partner:</span>
                    <span className="font-medium">{previewCard.partnerName}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <a
                  href={buildMessengerShareHref(previewCard)}
                  target="_blank"
                  rel="noreferrer"
                  onClick={() => {
                    playAsmrSfx("click");
                    void ensureVerifiedCard();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl bg-[#0084FF] px-3 py-2.5 text-xs font-semibold text-white transition hover:opacity-95 active:scale-95"
                >
                  <MessageCircle className="h-4 w-4" strokeWidth={1.5} />
                  Messenger
                </a>
                <a
                  href={buildEmailShareHref(previewCard)}
                  onClick={() => {
                    playAsmrSfx("click");
                    void ensureVerifiedCard();
                  }}
                  className="inline-flex items-center justify-center gap-2 rounded-2xl border border-zinc-200 bg-zinc-950 px-3 py-2.5 text-xs font-semibold text-white transition hover:bg-zinc-800 active:scale-95"
                >
                  <Mail className="h-4 w-4" strokeWidth={1.5} />
                  Email Guardian
                </a>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
                      Copied Card
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                      Copy Summary
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-800 transition hover:bg-zinc-50"
                >
                  <Share2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                  Share Now
                </button>

                {onSendToChat && (
                  <button
                    type="button"
                    onClick={async () => {
                      playAsmrSfx("select");
                      const card = await ensureVerifiedCard();
                      onSendToChat(card);
                      onClose();
                    }}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#7B1113] px-3 py-2 text-xs font-medium text-white transition hover:bg-[#610d0f]"
                  >
                    Send in Chat
                  </button>
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
