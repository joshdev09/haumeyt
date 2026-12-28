"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  EyeOff,
  Heart,
  Loader2,
  MapPin,
  MessageCircle,
  Music2,
  Pencil,
  Repeat2,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Video,
  X,
} from "lucide-react";
import { PostMediaViewer } from "@/components/PostMediaViewer";
import { PostVisibilityBadge } from "@/components/PostOwnerMenu";
import { ProfileSkeleton, SkeletonReveal } from "@/components/SkeletonReveal";
import { buildDarkGlassGlow, useAvatarAccent } from "@/lib/avatarColor";
import { HAU_COLLEGES } from "@/lib/constants";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import {
  cn,
  playAsmrSfx,
  profileHrefFromHandle,
  tokenizeHashtagText,
} from "@/lib/utils";
import type { ProfilePhotoItem, PublicProfilePayload } from "@/types";

type ProfileTab = "posts" | "photos" | "reposts" | "replies";
type LoadState = "loading" | "ready" | "not_found" | "error";

export function PublicProfileExperience() {
  const params = useParams<{ handle: string }>();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const rawHandle = typeof params?.handle === "string" ? params.handle : "";

  const [loadState, setLoadState] = useState<LoadState>("loading");
  const [payload, setPayload] = useState<PublicProfilePayload | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");
  const [isFollowingPending, setIsFollowingPending] = useState(false);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");
  const [lightboxPhoto, setLightboxPhoto] = useState<ProfilePhotoItem | null>(
    null
  );

  const profileAccent = useAvatarAccent(
    payload?.profile.avatarUrl ?? "/images/accountant.svg"
  );

  useEffect(() => {
    if (!rawHandle) return;
    let cancelled = false;

    async function loadProfile() {
      setLoadState("loading");
      setErrorMessage(null);
      try {
        const res = await fetch(
          `/api/profile/${encodeURIComponent(rawHandle)}`,
          { cache: "no-store" }
        );
        const data = (await res.json()) as Partial<PublicProfilePayload> & {
          ok?: boolean;
          error?: string;
        };

        if (cancelled) return;

        if (res.status === 404) {
          setPayload(null);
          setLoadState("not_found");
          return;
        }
        if (!res.ok || !data.ok || !data.profile || !data.stats) {
          setPayload(null);
          setErrorMessage(data.error ?? "Unable to load this profile.");
          setLoadState("error");
          return;
        }

        setPayload({
          profile: data.profile,
          isOwnProfile: Boolean(data.isOwnProfile),
          isFollowing: Boolean(data.isFollowing),
          followsYou: Boolean(data.followsYou),
          stats: data.stats,
          posts: Array.isArray(data.posts) ? data.posts : [],
          photos: Array.isArray(data.photos) ? data.photos : [],
          reposts: Array.isArray(data.reposts) ? data.reposts : [],
          replies: Array.isArray(data.replies) ? data.replies : [],
          musicMatchPercent:
            typeof data.musicMatchPercent === "number"
              ? data.musicMatchPercent
              : null,
        });
        setActiveTab("posts");
        setLoadState("ready");
      } catch {
        if (cancelled) return;
        setPayload(null);
        setErrorMessage("Could not connect to load this profile.");
        setLoadState("error");
      }
    }

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [rawHandle]);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setLightboxPhoto(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxPhoto]);

  const handleBack = useCallback(() => {
    playAsmrSfx("tap");
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/");
    }
  }, [router]);

  const handleToggleFollow = useCallback(async () => {
    if (!payload || payload.isOwnProfile || isFollowingPending) return;
    playAsmrSfx("tap");

    const prevFollowing = payload.isFollowing;
    const prevCount = payload.stats.followersCount;
    const nextFollowing = !prevFollowing;

    setIsFollowingPending(true);
    setPayload((prev) =>
      prev
        ? {
            ...prev,
            isFollowing: nextFollowing,
            stats: {
              ...prev.stats,
              followersCount: Math.max(
                0,
                prev.stats.followersCount + (nextFollowing ? 1 : -1)
              ),
            },
          }
        : prev
    );

    try {
      const res = await fetch("/api/profile/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetEmail: payload.profile.email }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        following?: boolean;
        followersCount?: number;
        followingCount?: number;
        targetFollowersCount?: number;
        targetFollowingCount?: number;
        error?: string;
      };
      if (!res.ok || !data.ok) {
        throw new Error(data.error ?? "Failed to update follow status.");
      }

      setPayload((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: Boolean(data.following),
              stats: {
                ...prev.stats,
                followersCount:
                  typeof data.targetFollowersCount === "number"
                    ? data.targetFollowersCount
                    : prev.stats.followersCount,
                followingCount:
                  typeof data.targetFollowingCount === "number"
                    ? data.targetFollowingCount
                    : prev.stats.followingCount,
              },
            }
          : prev
      );
      setLiveAnnouncement(
        data.following
          ? `You are now following ${payload.profile.firstName} ${payload.profile.lastName}.`
          : `You unfollowed ${payload.profile.firstName} ${payload.profile.lastName}.`
      );
    } catch {
      setPayload((prev) =>
        prev
          ? {
              ...prev,
              isFollowing: prevFollowing,
              stats: { ...prev.stats, followersCount: prevCount },
            }
          : prev
      );
      setLiveAnnouncement("Could not update follow status. Please try again.");
    } finally {
      setIsFollowingPending(false);
    }
  }, [isFollowingPending, payload]);

  if (loadState === "loading") {
    return (
      <SkeletonReveal
        loading={true}
        skeleton={<ProfileSkeleton />}
        label="Loading Angelite profile..."
      >
        {null}
      </SkeletonReveal>
    );
  }

  if (loadState === "not_found" || loadState === "error" || !payload) {
    return (
      <div className="mx-auto flex min-h-[70dvh] w-full max-w-2xl flex-col items-center justify-center px-4 py-12 text-center">
        <h1 className="text-xl font-bold text-zinc-950">
          {loadState === "not_found"
            ? "Angelite not found"
            : "Unable to load profile"}
        </h1>
        <p className="mt-2 max-w-sm text-sm text-zinc-600">
          {loadState === "not_found"
            ? "This handle does not match an active HAUmeyt student profile."
            : errorMessage ?? "Please check your connection and try again."}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
        >
          Back to Feed
        </Link>
      </div>
    );
  }

  const {
    profile,
    isOwnProfile,
    isFollowing,
    followsYou,
    stats,
    posts,
    photos,
    reposts,
    replies,
    musicMatchPercent,
  } = payload;

  const collegeMeta =
    HAU_COLLEGES.find((c) => c.code === profile.college) ?? HAU_COLLEGES[0];

  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl px-4 pt-4 pb-24 md:pt-6">
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Minimal Top Bar */}
      <div className="mb-4 flex items-center gap-3">
        <button
          type="button"
          onClick={handleBack}
          aria-label="Go back"
          className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-800 transition hover:border-zinc-400 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
        >
          <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
        </button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-bold tracking-tight text-zinc-950 sm:text-lg">
            {profile.handle}
          </h1>
          <p className="truncate text-xs font-medium text-zinc-600">
            {collegeMeta.code} · Holy Angel University
          </p>
        </div>
      </div>

      {/* Dark Glass Student Profile Card */}
      <section
        aria-label={`${profile.firstName} ${profile.lastName} profile`}
        style={{
          borderColor: `rgba(${profileAccent.r}, ${profileAccent.g}, ${profileAccent.b}, 0.34)`,
        }}
        className="relative overflow-hidden rounded-3xl border bg-[#121216] p-5 text-white shadow-lg sm:p-6"
      >
        <div
          aria-hidden="true"
          style={{ backgroundImage: buildDarkGlassGlow(profileAccent) }}
          className="pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.05),transparent_32%)]"
        />

        <div className="relative space-y-4">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
              <Image
                src={profile.avatarUrl}
                alt={`${profile.firstName} ${profile.lastName} avatar`}
                width={80}
                height={80}
                loading="eager"
                unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
                className="h-16 w-16 shrink-0 rounded-full bg-zinc-900 object-cover ring-2 ring-white/15 sm:h-20 sm:w-20"
              />
              <div className="min-w-0 space-y-0.5">
                <div className="flex items-center gap-1.5">
                  <h2 className="truncate text-lg font-bold tracking-tight text-white sm:text-xl">
                    {profile.firstName} {profile.lastName}
                  </h2>
                  {profile.verifiedHau && (
                    <ShieldCheck
                      aria-label="Verified HAU Student"
                      className="h-4 w-4 shrink-0 text-emerald-400"
                      strokeWidth={1.5}
                    />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <p className="truncate text-sm text-zinc-300">
                    {profile.handle} · {collegeMeta.code}
                  </p>
                  {followsYou && !isOwnProfile && (
                    <span className="rounded-full bg-white/15 px-2 py-0.5 text-[11px] font-medium text-zinc-100">
                      Follows you
                    </span>
                  )}
                </div>
                <p className="truncate text-xs font-medium text-zinc-200 sm:text-sm">
                  {profile.course} · Age {profile.age}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isOwnProfile ? (
                <Link
                  href="/profile"
                  onClick={() => playAsmrSfx("tap")}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  <Pencil
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    strokeWidth={1.5}
                  />
                  <span>Edit Profile</span>
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isFollowingPending}
                    aria-busy={isFollowingPending}
                    aria-pressed={isFollowing}
                    onClick={() => void handleToggleFollow()}
                    className={cn(
                      "inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60",
                      isFollowing
                        ? "border border-white/25 bg-white/10 text-white hover:bg-white/20"
                        : "bg-white text-zinc-950 hover:bg-zinc-100"
                    )}
                  >
                    {isFollowingPending ? (
                      <Loader2
                        aria-hidden="true"
                        className="h-3.5 w-3.5 animate-spin"
                        strokeWidth={1.5}
                      />
                    ) : isFollowing ? (
                      <UserCheck
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.5}
                      />
                    ) : (
                      <UserPlus
                        aria-hidden="true"
                        className="h-3.5 w-3.5"
                        strokeWidth={1.5}
                      />
                    )}
                    <span>{isFollowing ? "Following" : "Follow"}</span>
                  </button>

                  <Link
                    href={`/messages?to=${encodeURIComponent(profile.handle.replace(/^@+/, ""))}`}
                    onClick={() => playAsmrSfx("tap")}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <MessageCircle
                      aria-hidden="true"
                      className="h-3.5 w-3.5"
                      strokeWidth={1.5}
                    />
                    <span>Message</span>
                  </Link>
                </>
              )}
            </div>
          </div>

          {profile.bio && (
            <p className="text-sm leading-relaxed text-zinc-200">
              {profile.bio}
            </p>
          )}

          {profile.interests.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {profile.interests.map((interest) => (
                <span
                  key={interest}
                  className="rounded-full border border-white/15 bg-white/10 px-2.5 py-1 text-xs font-medium text-zinc-100"
                >
                  {interest}
                </span>
              ))}
            </div>
          )}

          {/* Inline Stats */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1 pt-1">
            <div className="inline-flex items-baseline gap-1.5">
              <span className="text-base font-bold tabular-nums text-white">
                {stats.postsCount}
              </span>
              <span className="text-xs font-medium text-zinc-300">
                {stats.postsCount === 1 ? "post" : "posts"}
              </span>
            </div>
            <div className="inline-flex items-baseline gap-1.5">
              <span className="text-base font-bold tabular-nums text-white">
                {stats.followersCount}
              </span>
              <span className="text-xs font-medium text-zinc-300">
                {stats.followersCount === 1 ? "follower" : "followers"}
              </span>
            </div>
            <div className="inline-flex items-baseline gap-1.5">
              <span className="text-base font-bold tabular-nums text-white">
                {stats.followingCount}
              </span>
              <span className="text-xs font-medium text-zinc-300">
                following
              </span>
            </div>
          </div>

          {/* Music Taste Anthem Strip */}
          {profile.musicCard?.topTrack?.title && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/[0.06] px-3.5 py-2.5 backdrop-blur-sm">
              <div className="flex min-w-0 items-center gap-2.5">
                <Music2
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 text-zinc-200"
                  strokeWidth={1.5}
                />
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-white">
                    {profile.musicCard.topTrack.title}
                  </p>
                  <p className="truncate text-[11px] text-zinc-300">
                    {profile.musicCard.topTrack.artist}
                  </p>
                </div>
              </div>
              {musicMatchPercent !== null && (
                <Link
                  href="/music"
                  onClick={() => playAsmrSfx("tap")}
                  className="shrink-0 rounded-full bg-white/15 px-2.5 py-1 text-xs font-semibold tabular-nums text-white transition hover:bg-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                  {musicMatchPercent}% Match
                </Link>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Activity Tabs */}
      <section aria-label="Profile activity" className="mt-6">
        <div
          role="tablist"
          aria-label="Profile activity sections"
          className="grid grid-cols-4 border-b border-zinc-200"
        >
          {(
            [
              { id: "posts", label: "Posts", count: posts.length },
              { id: "photos", label: "Photos", count: photos.length },
              { id: "reposts", label: "Reposts", count: reposts.length },
              { id: "replies", label: "Replies", count: replies.length },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`public-profile-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`public-profile-panel-${tab.id}`}
                onClick={() => {
                  playAsmrSfx("tap");
                  setActiveTab(tab.id);
                }}
                className={cn(
                  "relative flex min-h-[46px] cursor-pointer items-center justify-center gap-1.5 px-2 py-2.5 text-sm transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                  selected
                    ? "font-semibold text-zinc-950"
                    : "font-medium text-zinc-600 hover:text-zinc-950"
                )}
              >
                <span>{tab.label}</span>
                {tab.count > 0 && (
                  <span className="text-xs font-medium tabular-nums text-zinc-600">
                    {tab.count}
                  </span>
                )}
                {selected && (
                  <motion.span
                    layoutId="public-profile-tab-underline"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 32 }
                    }
                    className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-[#7B1113]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Posts Panel */}
        {activeTab === "posts" && (
          <div
            role="tabpanel"
            id="public-profile-panel-posts"
            aria-labelledby="public-profile-tab-posts"
            className="divide-y divide-zinc-200/80"
          >
            {posts.length === 0 ? (
              <div className="py-14 text-center">
                <p className="text-sm font-semibold text-zinc-900">
                  No posts yet
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  {profile.firstName} has not shared any visible posts yet.
                </p>
              </div>
            ) : (
              posts.map((post) => (
                <article key={post.id} className="py-4">
                  <div className="flex items-start gap-3">
                    <Image
                      src={profile.avatarUrl}
                      alt={profile.firstName}
                      width={40}
                      height={40}
                      unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
                      className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <p className="text-sm font-semibold text-zinc-950">
                          {profile.firstName} {profile.lastName}
                        </p>
                        <p className="flex flex-wrap items-center gap-x-1.5 text-xs text-zinc-600">
                          <span>
                            {post.createdAt}
                            {post.campusSpot ? ` · ${post.campusSpot}` : ""}
                          </span>
                          <PostVisibilityBadge visibility={post.visibility} />
                        </p>
                      </div>

                      {post.content.trim() && (
                        <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-900">
                          {tokenizeHashtagText(post.content, false).map(
                            (seg, segIdx) =>
                              seg.type === "hashtag" ? (
                                <span
                                  key={`${post.id}-tag-${segIdx}`}
                                  className="font-medium text-[#B91C1C]"
                                >
                                  {seg.value}
                                </span>
                              ) : (
                                seg.value
                              )
                          )}
                        </p>
                      )}

                      {post.mediaUrl && (
                        <div className="mt-3 overflow-hidden rounded-2xl border border-zinc-200">
                          <PostMediaViewer
                            mediaUrl={post.mediaUrl}
                            mediaType={post.mediaType}
                            alt={
                              post.imageLabel ??
                              `Post photo by ${profile.firstName} ${profile.lastName}`
                            }
                            lightboxMeta={{
                              postId: post.id,
                              authorName: `${profile.firstName} ${profile.lastName}`,
                              authorHandle: profile.handle,
                              authorAvatar: profile.avatarUrl,
                              authorCollege: profile.college,
                              createdAt: post.createdAt,
                              campusSpot: post.campusSpot,
                              caption: post.content,
                              postHref: `/post/${encodeURIComponent(post.id)}`,
                              isAnonymous: Boolean(post.isAnonymous),
                              initialLikes: post.likes,
                              initialLikedByMe: post.likedByMe,
                              initialReposts: post.reposts,
                              initialRepostedByMe: post.repostedByMe,
                              initialBookmarked: post.bookmarked,
                              initialRepliesCount: post.replies.length,
                            }}
                          />
                        </div>
                      )}

                      <div className="mt-3 flex items-center justify-between gap-2 text-xs text-zinc-600">
                        <div className="flex items-center gap-4 tabular-nums">
                          <span className="inline-flex items-center gap-1">
                            <Heart
                              aria-hidden="true"
                              className="h-4 w-4"
                              strokeWidth={1.5}
                            />
                            {post.likes}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MessageCircle
                              aria-hidden="true"
                              className="h-4 w-4"
                              strokeWidth={1.5}
                            />
                            {post.replies.length}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Repeat2
                              aria-hidden="true"
                              className="h-4 w-4"
                              strokeWidth={1.5}
                            />
                            {post.reposts}
                          </span>
                        </div>
                        <Link
                          href={`/post/${encodeURIComponent(post.id)}`}
                          onClick={() => playAsmrSfx("tap")}
                          className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full px-3 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          View thread
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* Photos Panel */}
        {activeTab === "photos" && (
          <div
            role="tabpanel"
            id="public-profile-panel-photos"
            aria-labelledby="public-profile-tab-photos"
            className="pt-4"
          >
            {photos.length === 0 ? (
              <div className="py-14 text-center">
                <p className="text-sm font-semibold text-zinc-900">
                  No photos yet
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  Photos from {profile.firstName}&apos;s visible posts will appear
                  here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                {photos.map((photo) => (
                  <button
                    key={photo.id}
                    type="button"
                    onClick={() => {
                      playAsmrSfx("tap");
                      setLightboxPhoto(photo);
                    }}
                    aria-label={photo.caption || "View photo"}
                    className="group relative aspect-square cursor-pointer overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    {photo.mediaUrl && photo.mediaType === "video" ? (
                      <div className="flex h-full w-full items-center justify-center bg-zinc-900 text-white">
                        <Video
                          aria-hidden="true"
                          className="h-6 w-6"
                          strokeWidth={1.5}
                        />
                      </div>
                    ) : photo.mediaUrl ? (
                      <Image
                        src={photo.mediaUrl}
                        alt={photo.caption || "Campus post photo"}
                        fill
                        sizes="(max-width: 640px) 33vw, 220px"
                        unoptimized={shouldUnoptimizeImage(photo.mediaUrl)}
                        className="object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : null}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Reposts Panel */}
        {activeTab === "reposts" && (
          <div
            role="tabpanel"
            id="public-profile-panel-reposts"
            aria-labelledby="public-profile-tab-reposts"
            className="divide-y divide-zinc-200/80"
          >
            {reposts.length === 0 ? (
              <div className="py-14 text-center">
                <Repeat2
                  aria-hidden="true"
                  className="mx-auto mb-2 h-6 w-6 text-zinc-600"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-semibold text-zinc-900">
                  No reposts yet
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  Posts reposted by {profile.firstName} will appear here.
                </p>
              </div>
            ) : (
              reposts.map((post) => (
                <article key={`repost-${post.id}`} className="py-4">
                  <div className="mb-2 flex items-center gap-1.5 pl-12 text-xs font-medium text-zinc-600">
                    <Repeat2
                      aria-hidden="true"
                      className="h-3.5 w-3.5 text-emerald-700"
                      strokeWidth={1.5}
                    />
                    <span>{profile.firstName} reposted</span>
                  </div>
                  <div className="flex items-start gap-3">
                    {post.isAnonymous ? (
                      <span
                        aria-hidden="true"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-950 text-white"
                      >
                        <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                      </span>
                    ) : (
                      <Link
                        href={profileHrefFromHandle(post.authorHandle)}
                        onClick={() => playAsmrSfx("tap")}
                        className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                      >
                        <Image
                          src={post.authorAvatar}
                          alt={post.authorName}
                          width={40}
                          height={40}
                          unoptimized={shouldUnoptimizeImage(post.authorAvatar)}
                          className="h-10 w-10 rounded-full object-cover ring-1 ring-zinc-200"
                        />
                      </Link>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        {post.isAnonymous ? (
                          <p className="text-sm font-semibold text-zinc-950">
                            Anonymous Angelite
                          </p>
                        ) : (
                          <Link
                            href={profileHrefFromHandle(post.authorHandle)}
                            onClick={() => playAsmrSfx("tap")}
                            className="text-sm font-semibold text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                          >
                            {post.authorName}
                          </Link>
                        )}
                        <p className="text-xs text-zinc-600">
                          {post.authorHandle} · {post.createdAt}
                        </p>
                      </div>
                      <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-900">
                        {tokenizeHashtagText(post.content, false).map(
                          (seg, segIdx) =>
                            seg.type === "hashtag" ? (
                              <span
                                key={`${post.id}-rep-tag-${segIdx}`}
                                className="font-medium text-[#B91C1C]"
                              >
                                {seg.value}
                              </span>
                            ) : (
                              seg.value
                            )
                        )}
                      </p>
                      <div className="mt-2 flex justify-end">
                        <Link
                          href={`/post/${encodeURIComponent(post.id)}`}
                          onClick={() => playAsmrSfx("tap")}
                          className="inline-flex min-h-[36px] cursor-pointer items-center rounded-full px-3 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          View thread
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* Replies Panel */}
        {activeTab === "replies" && (
          <div
            role="tabpanel"
            id="public-profile-panel-replies"
            aria-labelledby="public-profile-tab-replies"
            className="divide-y divide-zinc-200/80"
          >
            {replies.length === 0 ? (
              <div className="py-14 text-center">
                <MessageCircle
                  aria-hidden="true"
                  className="mx-auto mb-2 h-6 w-6 text-zinc-600"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-semibold text-zinc-900">
                  No replies yet
                </p>
                <p className="mt-1 text-xs text-zinc-600">
                  Visible replies from {profile.firstName} will appear here.
                </p>
              </div>
            ) : (
              replies.map((reply) => (
                <article key={reply.id} className="py-4">
                  <div className="flex gap-3">
                    <div className="flex flex-col items-center pt-1">
                      <span
                        aria-hidden="true"
                        className="h-2.5 w-2.5 rounded-full bg-zinc-300"
                      />
                      <span
                        aria-hidden="true"
                        className="my-1 w-0.5 flex-1 rounded-full bg-zinc-200"
                      />
                      <Image
                        src={profile.avatarUrl}
                        alt={profile.firstName}
                        width={28}
                        height={28}
                        unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
                        className="h-7 w-7 rounded-full object-cover ring-1 ring-zinc-200"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <div>
                        <p className="text-xs font-semibold text-zinc-700">
                          Replying to {reply.postAuthorName}
                          {reply.replyToHandle
                            ? ` · ${reply.replyToHandle}`
                            : ""}
                        </p>
                        <p className="mt-0.5 line-clamp-1 text-xs text-zinc-600">
                          {reply.postExcerpt}
                        </p>
                      </div>
                      <p className="text-[15px] leading-relaxed text-zinc-950">
                        {reply.text}
                      </p>
                      <div className="flex items-center justify-between pt-1 text-xs text-zinc-600">
                        <div className="flex items-center gap-3">
                          <span>{reply.createdAt}</span>
                          <span className="inline-flex items-center gap-1 font-medium tabular-nums text-zinc-700">
                            <Heart
                              aria-hidden="true"
                              className="h-4 w-4 text-rose-600"
                              strokeWidth={1.5}
                            />
                            {reply.likes}
                          </span>
                        </div>
                        <Link
                          href={`/post/${encodeURIComponent(reply.postId)}?reply=${encodeURIComponent(reply.id)}`}
                          onClick={() => playAsmrSfx("tap")}
                          className="inline-flex min-h-[36px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                        >
                          View thread
                        </Link>
                      </div>
                    </div>
                  </div>
                </article>
              ))
            )}
          </div>
        )}
      </section>

      {/* Photo Lightbox Modal */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {lightboxPhoto && (
              <motion.div
                initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setLightboxPhoto(null)}
                className="fixed inset-0 z-[70] flex items-center justify-center bg-zinc-950/85 p-4 backdrop-blur-sm"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Campus photo preview"
                  initial={
                    prefersReducedMotion
                      ? { opacity: 1 }
                      : { opacity: 0, scale: 0.96 }
                  }
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-md overflow-hidden rounded-3xl border border-white/15 bg-zinc-950 text-white shadow-2xl"
                >
                  <div className="relative aspect-[4/5] w-full bg-black">
                    {lightboxPhoto.mediaUrl &&
                    lightboxPhoto.mediaType === "video" ? (
                      <video
                        src={lightboxPhoto.mediaUrl}
                        controls
                        playsInline
                        className="h-full w-full bg-black object-contain"
                      />
                    ) : lightboxPhoto.mediaUrl ? (
                      <Image
                        src={lightboxPhoto.mediaUrl}
                        alt={lightboxPhoto.caption || "Campus post photo"}
                        fill
                        sizes="(max-width: 640px) 100vw, 448px"
                        unoptimized={shouldUnoptimizeImage(
                          lightboxPhoto.mediaUrl
                        )}
                        className="object-contain"
                      />
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setLightboxPhoto(null)}
                      aria-label="Close photo preview"
                      className="absolute top-3 right-3 flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                      <X
                        aria-hidden="true"
                        className="h-5 w-5"
                        strokeWidth={1.5}
                      />
                    </button>
                  </div>
                  <div className="space-y-2 p-4">
                    {lightboxPhoto.caption && (
                      <p className="text-sm leading-relaxed text-zinc-100">
                        {lightboxPhoto.caption}
                      </p>
                    )}
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span className="inline-flex items-center gap-1">
                        {lightboxPhoto.campusSpot && (
                          <>
                            <MapPin
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                              strokeWidth={1.5}
                            />
                            {lightboxPhoto.campusSpot} ·{" "}
                          </>
                        )}
                        {lightboxPhoto.createdAt}
                      </span>
                      <Link
                        href={`/post/${encodeURIComponent(lightboxPhoto.targetId)}`}
                        onClick={() => setLightboxPhoto(null)}
                        className="font-semibold text-white hover:underline"
                      >
                        View thread
                      </Link>
                    </div>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
}
