"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Camera,
  Check,
  Copy,
  EyeOff,
  Link2,
  MapPin,
  MessageCircle,
  Repeat2,
  Send,
  Share2,
  X,
} from "lucide-react";
import { SearchInputWithDissolve } from "@/components/SearchInputWithDissolve";
import { SkeletonBlock, SkeletonReveal } from "@/components/SkeletonReveal";
import { cn, playAsmrSfx } from "@/lib/utils";
import type { FeedPost, ShareRecipient } from "@/types";

export interface SharePostModalProps {
  post: FeedPost | null;
  isReposted: boolean;
  onClose: () => void;
  onToggleRepost: (postId: string) => void;
  onAnnounce?: (message: string) => void;
}

export function SharePostModal({
  post,
  isReposted,
  onClose,
  onToggleRepost,
  onAnnounce,
}: SharePostModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const [recipients, setRecipients] = useState<ShareRecipient[]>([]);
  const [recipientsLoading, setRecipientsLoading] = useState(false);
  const [recipientQuery, setRecipientQuery] = useState("");
  const [messageNote, setMessageNote] = useState("");
  const [sendingEmail, setSendingEmail] = useState<string | null>(null);
  const [sentMap, setSentMap] = useState<Record<string, boolean>>({});
  const [sentPostId, setSentPostId] = useState<string | null>(null);
  const [storySharedPostId, setStorySharedPostId] = useState<string | null>(
    null
  );
  const [sharingStory, setSharingStory] = useState(false);
  const [copiedPostId, setCopiedPostId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!post) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [onClose, post]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!post) return;
    let cancelled = false;

    async function loadRecipients() {
      setRecipientsLoading(true);
      try {
        const res = await fetch("/api/messages/share-post", {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          ok?: boolean;
          recipients?: ShareRecipient[];
        };
        if (!cancelled && res.ok && data.ok && Array.isArray(data.recipients)) {
          setRecipients(data.recipients);
        }
      } catch {
        // Keep existing recipient list if network fails.
      } finally {
        if (!cancelled) {
          setRecipientsLoading(false);
        }
      }
    }

    void loadRecipients();

    return () => {
      cancelled = true;
    };
  }, [post]);

  const filteredRecipients = useMemo(() => {
    const q = recipientQuery.trim().toLowerCase();
    if (!q) return recipients;
    return recipients.filter(
      (item) =>
        `${item.firstName} ${item.lastName}`.toLowerCase().includes(q) ||
        item.handle.toLowerCase().includes(q) ||
        item.college.toLowerCase().includes(q)
    );
  }, [recipientQuery, recipients]);

  const isAnon = Boolean(post?.isAnonymous);
  const postUrl =
    post && typeof window !== "undefined"
      ? `${window.location.origin}/#post-${post.id}`
      : post
        ? `/#post-${post.id}`
        : "";

  const activeSentMap = post && sentPostId === post.id ? sentMap : {};
  const hasSentAny = Object.values(activeSentMap).some(Boolean);
  const copiedLink = Boolean(post && copiedPostId === post.id);
  const storyShared = Boolean(post && storySharedPostId === post.id);

  const handleSendToChat = async (recipient: ShareRecipient) => {
    if (!post || sendingEmail) return;
    setSendingEmail(recipient.email);
    setActionError(null);
    playAsmrSfx("click");

    try {
      const res = await fetch("/api/messages/share-post", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          recipientEmail: recipient.email,
          postId: post.id,
          note: messageNote.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error ?? "Unable to send post to chat.");
        return;
      }

      setSentPostId(post.id);
      setSentMap((prev) =>
        sentPostId === post.id
          ? { ...prev, [recipient.email]: true }
          : { [recipient.email]: true }
      );
      playAsmrSfx("select");
      onAnnounce?.(
        `Shared post with ${recipient.firstName} ${recipient.lastName} in HAUmeyt Messages.`
      );
    } catch {
      setActionError("Network error while sending post.");
    } finally {
      setSendingEmail(null);
    }
  };

  const handleShareToStory = async () => {
    if (!post || sharingStory || storyShared) return;
    setSharingStory(true);
    setActionError(null);
    playAsmrSfx("click");

    const authorLabel = isAnon ? "Anonymous Angelite" : post.authorName;
    const rawCaption = `${authorLabel}: "${post.content}"`;
    const caption =
      rawCaption.length > 220 ? `${rawCaption.slice(0, 217)}...` : rawCaption;

    try {
      const res = await fetch("/api/stories", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          caption,
          campusSpot: post.campusSpot || "HAU Campus",
          mediaGradient:
            post.imageGradient || "from-[#7B1113] via-rose-800 to-amber-700",
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setActionError(data.error ?? "Unable to share post to Campus Stories.");
        return;
      }
      setStorySharedPostId(post.id);
      playAsmrSfx("select");
      onAnnounce?.("Shared post to your Campus Story.");
    } catch {
      setActionError("Network error while sharing to story.");
    } finally {
      setSharingStory(false);
    }
  };

  const handleCopyInternalLink = async () => {
    if (!post) return;
    playAsmrSfx("select");
    try {
      await navigator.clipboard.writeText(postUrl);
      setCopiedPostId(post.id);
      onAnnounce?.("HAUmeyt post link copied.");
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
      copyTimerRef.current = setTimeout(() => {
        setCopiedPostId(null);
      }, 2000);
    } catch {
      setActionError("Could not access clipboard. Please copy the link manually.");
    }
  };

  return (
    <AnimatePresence>
      {post && (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-post-modal-title"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, scale: 1, y: 0 }
            }
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 10 }
            }
            transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-3xl border border-zinc-200 bg-white shadow-2xl"
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-zinc-100 bg-white/95 px-5 py-4 backdrop-blur-xs">
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#7B1113]/10 text-[#7B1113]"
                >
                  <Share2 className="h-5 w-5" strokeWidth={1.5} />
                </span>
                <div>
                  <h2
                    id="share-post-modal-title"
                    className="text-base font-bold text-zinc-950"
                  >
                    Share on HAUmeyt
                  </h2>
                  <p className="text-xs text-zinc-700">
                    Send directly to classmates in chat, repost, or share to your story.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share post dialog"
                className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
              >
                <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
              </button>
            </div>

            <div className="space-y-4 p-5">
              {/* Post Preview */}
              <div className="rounded-2xl border border-zinc-200 bg-zinc-50 p-3.5">
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-zinc-950">
                    {isAnon && (
                      <EyeOff
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-zinc-700"
                        strokeWidth={1.5}
                      />
                    )}
                    <span>{isAnon ? "Anonymous Angelite" : post.authorName}</span>
                    {!isAnon && (
                      <span className="font-medium text-zinc-600">
                        · {post.authorCollege}
                      </span>
                    )}
                  </div>
                  {post.campusSpot && (
                    <span className="inline-flex items-center gap-1 text-zinc-700">
                      <MapPin
                        aria-hidden="true"
                        className="h-3.5 w-3.5 text-[#7B1113]"
                        strokeWidth={1.5}
                      />
                      <span>{post.campusSpot}</span>
                    </span>
                  )}
                </div>
                <p className="line-clamp-2 text-sm leading-relaxed text-zinc-900">
                  {post.content}
                </p>
              </div>

              {/* Send to HAUmeyt Chat */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-900">
                    <MessageCircle
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-[#7B1113]"
                      strokeWidth={1.5}
                    />
                    <span>Send to HAUmeyt Chat</span>
                  </p>
                  {hasSentAny && (
                    <Link
                      href="/messages"
                      onClick={onClose}
                      className="text-xs font-semibold text-[#7B1113] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      Open Messages
                    </Link>
                  )}
                </div>

                <SearchInputWithDissolve
                  value={recipientQuery}
                  onValueChange={setRecipientQuery}
                  placeholder="Search HAU classmates..."
                  aria-label="Search HAU classmates"
                  clearLabel="Clear classmate search"
                  inputClassName="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 pr-10 pl-10 text-base text-zinc-950 placeholder:text-zinc-500 focus:border-zinc-950 focus:bg-white sm:text-sm"
                  overlayClassName="text-base sm:text-sm"
                />

                <input
                  type="text"
                  maxLength={140}
                  value={messageNote}
                  onChange={(e) => setMessageNote(e.target.value)}
                  placeholder="Add an optional note to send with this post..."
                  aria-label="Optional message note"
                  className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-500 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
                />

                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-0.5">
                  <SkeletonReveal
                    loading={recipientsLoading && recipients.length === 0}
                    label="Loading classmates..."
                    skeleton={
                      <div className="space-y-2">
                        {[0, 1, 2].map((idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-3 rounded-2xl border border-zinc-200 bg-zinc-50/70 p-2.5"
                          >
                            <SkeletonBlock className="h-9 w-9 shrink-0 rounded-full" />
                            <div className="min-w-0 flex-1 space-y-1.5">
                              <SkeletonBlock className="h-3.5 w-28 rounded-full" />
                              <SkeletonBlock className="h-3 w-20 rounded-full" />
                            </div>
                            <SkeletonBlock className="h-8 w-16 shrink-0 rounded-full" />
                          </div>
                        ))}
                      </div>
                    }
                  >
                    {filteredRecipients.length === 0 ? (
                    <p className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 px-3 py-4 text-center text-xs text-zinc-700">
                      No matching HAU classmates found.
                    </p>
                  ) : (
                    filteredRecipients.map((recipient) => {
                      const isSent = Boolean(activeSentMap[recipient.email]);
                      const isSending = sendingEmail === recipient.email;
                      return (
                        <div
                          key={recipient.email}
                          className="flex items-center justify-between gap-2.5 rounded-2xl border border-zinc-200 p-2.5"
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Image
                              src={recipient.avatarUrl}
                              alt={`${recipient.firstName} ${recipient.lastName}`}
                              width={36}
                              height={36}
                              unoptimized
                              className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-zinc-950 sm:text-sm">
                                {recipient.firstName} {recipient.lastName}
                              </p>
                              <p className="truncate text-xs text-zinc-600">
                                {recipient.handle} · {recipient.college}
                              </p>
                            </div>
                          </div>

                          <button
                            type="button"
                            disabled={isSending || isSent}
                            aria-busy={isSending}
                            onClick={() => handleSendToChat(recipient)}
                            className={cn(
                              "inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-default",
                              isSent
                                ? "border border-emerald-300 bg-emerald-50 text-emerald-900"
                                : "bg-[#7B1113] text-white hover:bg-[#610d0f] disabled:opacity-60"
                            )}
                          >
                            {isSent ? (
                              <>
                                <Check aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                                <span>Sent</span>
                              </>
                            ) : (
                              <>
                                <Send aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                                <span>{isSending ? "Sending..." : "Send"}</span>
                              </>
                            )}
                          </button>
                        </div>
                      );
                    })
                  )}
                  </SkeletonReveal>
                </div>
              </div>

              {actionError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
                >
                  {actionError}
                </p>
              )}

              {/* Quick In-Website Actions */}
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  aria-pressed={isReposted}
                  onClick={() => {
                    onToggleRepost(post.id);
                    onAnnounce?.(
                      isReposted
                        ? "Removed repost from your feed."
                        : "Reposted to your HAUmeyt feed."
                    );
                  }}
                  className={cn(
                    "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                    isReposted
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : "border-zinc-300 bg-white text-zinc-900 hover:border-zinc-500 hover:bg-zinc-50"
                  )}
                >
                  <Repeat2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                  <span>{isReposted ? "Reposted" : "Repost to Feed"}</span>
                </button>

                <button
                  type="button"
                  disabled={sharingStory || storyShared}
                  aria-busy={sharingStory}
                  onClick={handleShareToStory}
                  className={cn(
                    "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-default",
                    storyShared
                      ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                      : "border-zinc-300 bg-white text-zinc-900 hover:border-zinc-500 hover:bg-zinc-50"
                  )}
                >
                  {storyShared ? (
                    <>
                      <Check aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                      <span>Shared to Story</span>
                    </>
                  ) : (
                    <>
                      <Camera aria-hidden="true" className="h-4 w-4 text-[#7B1113]" strokeWidth={1.5} />
                      <span>{sharingStory ? "Sharing..." : "Share to Story"}</span>
                    </>
                  )}
                </button>
              </div>

              {/* Internal HAUmeyt Post Link */}
              <div className="flex items-center justify-between gap-2 rounded-2xl border border-zinc-200 bg-zinc-50 p-1.5 pl-3">
                <span className="inline-flex min-w-0 flex-1 items-center gap-1.5 text-xs font-medium text-zinc-700">
                  <Link2 aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-zinc-500" strokeWidth={1.5} />
                  <span className="truncate">{postUrl}</span>
                </span>
                <button
                  type="button"
                  onClick={handleCopyInternalLink}
                  className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-900 transition hover:border-zinc-500 hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  {copiedLink ? (
                    <>
                      <Check aria-hidden="true" className="h-3.5 w-3.5 text-emerald-700" strokeWidth={1.5} />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Copy Link</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
