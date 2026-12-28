"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  Camera,
  Check,
  EyeOff,
  Link2,
  Loader2,
  MapPin,
  MessageCircle,
  Repeat2,
  Share2,
  X,
} from "lucide-react";
import { SearchInputWithDissolve } from "@/components/SearchInputWithDissolve";
import { SkeletonBlock, SkeletonReveal } from "@/components/SkeletonReveal";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import { cn, playAsmrSfx } from "@/lib/utils";
import type { FeedPost, ShareRecipient } from "@/types";

export interface SharePostModalProps {
  post: FeedPost | null;
  isReposted: boolean;
  onClose: () => void;
  onToggleRepost: (postId: string) => void;
  onAnnounce?: (message: string) => void;
}

const subscribeNoop = () => () => {};
const getCanNativeShare = () =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";

export function SharePostModal({
  post,
  isReposted,
  onClose,
  onToggleRepost,
  onAnnounce,
}: SharePostModalProps) {
  const prefersReducedMotion = useReducedMotion();
  const canNativeShare = useSyncExternalStore(
    subscribeNoop,
    getCanNativeShare,
    () => false
  );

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

  const isOpen = Boolean(post);

  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [isOpen]);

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
    if (!actionError) return;
    const timer = window.setTimeout(() => setActionError(null), 4500);
    return () => window.clearTimeout(timer);
  }, [actionError]);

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
  const postPath = post ? `/post/${encodeURIComponent(post.id)}` : "";
  const postUrl =
    post && typeof window !== "undefined"
      ? `${window.location.origin}${postPath}`
      : postPath;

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

  const handleNativeShare = async () => {
    if (!post || typeof navigator === "undefined" || typeof navigator.share !== "function") {
      return;
    }
    playAsmrSfx("click");
    const authorLabel = isAnon ? "Anonymous Angelite" : post.authorName;
    try {
      await navigator.share({
        title: `${authorLabel} on HAUmeyt`,
        text: post.content,
        url: postUrl,
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return;
      }
      setActionError("Unable to open device share sheet.");
    }
  };

  if (typeof document === "undefined") {
    return null;
  }

  const showImageThumb = Boolean(
    post?.mediaUrl && post.mediaType !== "video"
  );

  return createPortal(
    <AnimatePresence>
      {post && (
        <motion.div
          initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: prefersReducedMotion ? 0 : 0.18 }}
          onClick={onClose}
          className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-post-modal-title"
            initial={
              prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 0, y: 24, scale: 0.98 }
            }
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 18, scale: 0.98 }
            }
            transition={{
              duration: prefersReducedMotion ? 0 : 0.22,
              ease: [0.22, 1, 0.36, 1],
            }}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90dvh] w-full max-w-md flex-col overflow-hidden rounded-t-3xl bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)] sm:rounded-3xl"
          >
            {/* Mobile Drag Handle + Minimal Header */}
            <div className="relative flex shrink-0 flex-col items-center border-b border-zinc-200/80 px-4 pt-2.5 pb-3 sm:pt-3.5">
              <span
                aria-hidden="true"
                className="mb-2.5 h-1 w-10 rounded-full bg-zinc-300 sm:hidden"
              />
              <h2
                id="share-post-modal-title"
                className="text-base font-bold tracking-tight text-zinc-950"
              >
                Share
              </h2>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close share dialog"
                className="absolute top-2.5 right-3 flex h-11 w-11 min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-zinc-100 text-zinc-900 transition hover:bg-zinc-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:top-2"
              >
                <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.6} />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="no-scrollbar flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 pt-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-5 sm:pb-5">
              {/* Section 1: Quick Share to Feed Card */}
              <div className="rounded-2xl bg-zinc-100/85 p-3.5">
                <div className="flex items-start gap-3">
                  {showImageThumb && post.mediaUrl ? (
                    <Image
                      src={post.mediaUrl}
                      alt=""
                      aria-hidden="true"
                      width={44}
                      height={44}
                      unoptimized={shouldUnoptimizeImage(post.mediaUrl)}
                      className="h-11 w-11 shrink-0 rounded-xl object-cover"
                    />
                  ) : isAnon ? (
                    <span
                      aria-hidden="true"
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-white"
                    >
                      <EyeOff className="h-5 w-5" strokeWidth={1.5} />
                    </span>
                  ) : (
                    <Image
                      src={post.authorAvatar}
                      alt=""
                      aria-hidden="true"
                      width={44}
                      height={44}
                      unoptimized={shouldUnoptimizeImage(post.authorAvatar)}
                      className="h-11 w-11 shrink-0 rounded-full object-cover"
                    />
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
                      <span className="font-semibold text-zinc-950">
                        {isAnon ? "Anonymous Angelite" : post.authorName}
                      </span>
                      {!isAnon && (
                        <span className="font-medium text-zinc-600">
                          {post.authorCollege}
                        </span>
                      )}
                      {post.campusSpot && (
                        <span className="inline-flex items-center gap-0.5 text-zinc-700">
                          <MapPin
                            aria-hidden="true"
                            className="h-3 w-3 text-[#7B1113]"
                            strokeWidth={1.6}
                          />
                          <span>{post.campusSpot}</span>
                        </span>
                      )}
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm leading-snug text-zinc-800">
                      {post.content}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex justify-end">
                  <button
                    type="button"
                    aria-pressed={isReposted}
                    onClick={() => {
                      playAsmrSfx("click");
                      onToggleRepost(post.id);
                      onAnnounce?.(
                        isReposted
                          ? "Removed repost from your feed."
                          : "Shared to your HAUmeyt feed."
                      );
                    }}
                    className={cn(
                      "inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:w-auto",
                      isReposted
                        ? "border border-emerald-700/30 bg-emerald-50 text-emerald-900 hover:bg-emerald-100"
                        : "bg-[#7B1113] text-white hover:bg-[#5E0D0F]"
                    )}
                  >
                    {isReposted ? (
                      <>
                        <Check aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                        <span>Reposted</span>
                      </>
                    ) : (
                      <>
                        <Repeat2 aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
                        <span>Share to Feed</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Section 2: Send in Messages (Horizontal Avatar Rail) */}
              <section aria-label="Send in Messages" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-zinc-700">
                    Send in Messages
                  </h3>
                  {hasSentAny && (
                    <Link
                      href="/messages"
                      onClick={onClose}
                      className="inline-flex min-h-[32px] items-center rounded-full px-2 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      Open Messages
                    </Link>
                  )}
                </div>

                <div className="space-y-2">
                  <SearchInputWithDissolve
                    value={recipientQuery}
                    onValueChange={setRecipientQuery}
                    placeholder="Search "
                    aria-label="Search HAU classmates"
                    clearLabel="Clear classmate search"
                    inputClassName="min-h-[44px] w-full rounded-full border border-transparent bg-zinc-100 pr-10 pl-10 text-base text-zinc-950 placeholder:text-zinc-600 focus:border-[#7B1113]/40 focus:bg-white sm:text-sm"
                    overlayClassName="text-base sm:text-sm"
                  />

                  <input
                    type="text"
                    maxLength={140}
                    value={messageNote}
                    onChange={(e) => setMessageNote(e.target.value)}
                    placeholder="Add a message (optional)..."
                    aria-label="Optional message note"
                    className="min-h-[44px] w-full rounded-full border border-transparent bg-zinc-100 px-4 py-2 text-base text-zinc-950 placeholder:text-zinc-600 outline-none transition focus:border-[#7B1113]/40 focus:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:text-sm"
                  />
                </div>

                <SkeletonReveal
                  loading={recipientsLoading && recipients.length === 0}
                  label="Loading classmates..."
                  skeleton={
                    <div className="no-scrollbar flex gap-3 overflow-x-auto py-1">
                      {[0, 1, 2, 3].map((idx) => (
                        <div
                          key={idx}
                          className="flex min-w-[74px] flex-col items-center gap-1.5"
                        >
                          <SkeletonBlock className="h-14 w-14 rounded-full" />
                          <SkeletonBlock className="h-3 w-12 rounded-full" />
                          <SkeletonBlock className="h-2.5 w-8 rounded-full" />
                        </div>
                      ))}
                    </div>
                  }
                >
                  {filteredRecipients.length === 0 ? (
                    <p className="py-5 text-center text-xs font-medium text-zinc-600">
                      No matching HAU classmates found.
                    </p>
                  ) : (
                    <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto overscroll-contain px-1 py-1">
                      {filteredRecipients.map((recipient) => {
                        const isSent = Boolean(activeSentMap[recipient.email]);
                        const isSending = sendingEmail === recipient.email;
                        const fullName = `${recipient.firstName} ${recipient.lastName}`;
                        return (
                          <button
                            key={recipient.email}
                            type="button"
                            disabled={isSending || isSent}
                            aria-busy={isSending}
                            aria-label={
                              isSent
                                ? `Sent to ${fullName}`
                                : `Send to ${fullName}`
                            }
                            onClick={() => void handleSendToChat(recipient)}
                            className="group flex min-h-[44px] w-[76px] shrink-0 cursor-pointer flex-col items-center rounded-2xl p-1 text-center transition hover:bg-zinc-100/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-default disabled:hover:bg-transparent"
                          >
                            <span className="relative flex h-14 w-14 items-center justify-center">
                              <Image
                                src={recipient.avatarUrl}
                                alt=""
                                aria-hidden="true"
                                width={56}
                                height={56}
                                unoptimized={shouldUnoptimizeImage(
                                  recipient.avatarUrl
                                )}
                                className={cn(
                                  "h-14 w-14 rounded-full object-cover ring-2 transition",
                                  isSent
                                    ? "ring-emerald-700"
                                    : "ring-zinc-200 group-hover:ring-[#7B1113]"
                                )}
                              />
                              {isSent && (
                                <span
                                  aria-hidden="true"
                                  className="absolute right-0 bottom-0 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-700 text-white ring-2 ring-white"
                                >
                                  <Check className="h-3 w-3" strokeWidth={2.25} />
                                </span>
                              )}
                              {isSending && (
                                <span
                                  aria-hidden="true"
                                  className="absolute inset-0 flex items-center justify-center rounded-full bg-zinc-950/45 text-white"
                                >
                                  <Loader2
                                    className="h-5 w-5 animate-spin"
                                    strokeWidth={2}
                                  />
                                </span>
                              )}
                            </span>
                            <span className="mt-1.5 w-full truncate text-xs font-semibold text-zinc-900">
                              {recipient.firstName}
                            </span>
                            <span
                              className={cn(
                                "w-full truncate text-[11px] font-medium",
                                isSent ? "text-emerald-800" : "text-zinc-600"
                              )}
                            >
                              {isSent ? "Sent" : recipient.college}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </SkeletonReveal>
              </section>

              {/* Transient Error Alert */}
              <AnimatePresence>
                {actionError && (
                  <motion.p
                    role="alert"
                    initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0 }}
                    className="rounded-2xl bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-900"
                  >
                    {actionError}
                  </motion.p>
                )}
              </AnimatePresence>

              {/* Section 3: Share to (Circular Quick Actions) */}
              <section aria-label="Share to" className="space-y-3 border-t border-zinc-200/80 pt-4">
                <h3 className="text-xs font-semibold text-zinc-700">
                  Share to
                </h3>
                <div className="grid grid-cols-4 gap-2">
                  {/* Your Story */}
                  <button
                    type="button"
                    disabled={sharingStory || storyShared}
                    aria-busy={sharingStory}
                    onClick={() => void handleShareToStory()}
                    className="group flex min-h-[44px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:cursor-default"
                  >
                    <span
                      className={cn(
                        "flex h-12 w-12 items-center justify-center rounded-full transition",
                        storyShared
                          ? "bg-emerald-700 text-white"
                          : "bg-zinc-100 text-zinc-900 group-hover:bg-zinc-200"
                      )}
                    >
                      {sharingStory ? (
                        <Loader2
                          aria-hidden="true"
                          className="h-5 w-5 animate-spin"
                          strokeWidth={1.75}
                        />
                      ) : storyShared ? (
                        <Check aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
                      ) : (
                        <Camera aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                      )}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-medium leading-tight",
                        storyShared ? "text-emerald-800" : "text-zinc-900"
                      )}
                    >
                      {storyShared ? "Shared" : "Your Story"}
                    </span>
                  </button>

                  {/* Copy Link */}
                  <button
                    type="button"
                    onClick={() => void handleCopyInternalLink()}
                    className="group flex min-h-[44px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <span
                      className={cn(
                        "flex h-12 w-12 items-center justify-center rounded-full transition",
                        copiedLink
                          ? "bg-emerald-700 text-white"
                          : "bg-zinc-100 text-zinc-900 group-hover:bg-zinc-200"
                      )}
                    >
                      {copiedLink ? (
                        <Check aria-hidden="true" className="h-5 w-5" strokeWidth={2} />
                      ) : (
                        <Link2 aria-hidden="true" className="h-5 w-5" strokeWidth={1.5} />
                      )}
                    </span>
                    <span
                      className={cn(
                        "text-xs font-medium leading-tight",
                        copiedLink ? "text-emerald-800" : "text-zinc-900"
                      )}
                    >
                      {copiedLink ? "Copied" : "Copy Link"}
                    </span>
                  </button>

                  {/* Messages */}
                  <Link
                    href="/messages"
                    onClick={() => {
                      playAsmrSfx("tap");
                      onClose();
                    }}
                    className="group flex min-h-[44px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-900 transition group-hover:bg-zinc-200">
                      <MessageCircle
                        aria-hidden="true"
                        className="h-5 w-5"
                        strokeWidth={1.5}
                      />
                    </span>
                    <span className="text-xs font-medium leading-tight text-zinc-900">
                      Messages
                    </span>
                  </Link>

                  {/* More (Native Share) or View Post */}
                  {canNativeShare ? (
                    <button
                      type="button"
                      onClick={() => void handleNativeShare()}
                      className="group flex min-h-[44px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-900 transition group-hover:bg-zinc-200">
                        <Share2
                          aria-hidden="true"
                          className="h-5 w-5"
                          strokeWidth={1.5}
                        />
                      </span>
                      <span className="text-xs font-medium leading-tight text-zinc-900">
                        More
                      </span>
                    </button>
                  ) : (
                    <Link
                      href={postPath}
                      onClick={() => {
                        playAsmrSfx("tap");
                        onClose();
                      }}
                      className="group flex min-h-[44px] cursor-pointer flex-col items-center gap-1.5 rounded-2xl p-1 text-center transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100 text-zinc-900 transition group-hover:bg-zinc-200">
                        <ArrowUpRight
                          aria-hidden="true"
                          className="h-5 w-5"
                          strokeWidth={1.5}
                        />
                      </span>
                      <span className="text-xs font-medium leading-tight text-zinc-900">
                        View Post
                      </span>
                    </Link>
                  )}
                </div>
              </section>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
