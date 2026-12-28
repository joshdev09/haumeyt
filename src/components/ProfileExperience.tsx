"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  Camera,
  Check,
  EyeOff,
  Heart,
  IdCard,
  Loader2,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  Repeat2,
  Share2,
  ShieldCheck,
  Users,
  Video,
  X,
} from "lucide-react";
import { AvatarGallery } from "@/components/AvatarGallery";
import { CreatePostModal } from "@/components/CreatePostModal";
import { CampusSnapCard } from "@/components/MediaLightbox";
import { PostMediaViewer } from "@/components/PostMediaViewer";
import {
  PhotoOwnerMenu,
  PostOwnerMenu,
  PostVisibilityBadge,
} from "@/components/PostOwnerMenu";
import { SharePostModal } from "@/components/SharePostModal";
import { SkeletonBlock, SkeletonReveal } from "@/components/SkeletonReveal";
import { buildDarkGlassGlow, useAvatarAccent } from "@/lib/avatarColor";
import { HAU_COLLEGES, HAU_COURSES, INTEREST_OPTIONS } from "@/lib/constants";
import { DEMO_USER_PROFILE } from "@/lib/db";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import {
  clearStoredSession,
  cn,
  getStoredProfile,
  playAsmrSfx,
  profileHrefFromHandle,
  saveStoredProfile,
  subscribeStoredProfile,
  tokenizeHashtagText,
} from "@/lib/utils";
import type {
  FeedPost,
  HauCollege,
  PostVisibility,
  ProfileActivityPayload,
  ProfileConnectionSummary,
  ProfilePhotoItem,
  UserProfile,
} from "@/types";

type ProfileTab = "posts" | "photos" | "reposts" | "replies";
type ConnectionsTab = "followers" | "following" | "discover";

const PROFILE_ACTIVITY_CACHE_KEY = "haumeyt_profile_activity_v2";

function readProfileActivityCache(): ProfileActivityPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(PROFILE_ACTIVITY_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ProfileActivityPayload;
    return parsed?.profile?.email ? parsed : null;
  } catch {
    return null;
  }
}

function writeProfileActivityCache(payload: ProfileActivityPayload): void {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(
      PROFILE_ACTIVITY_CACHE_KEY,
      JSON.stringify(payload)
    );
  } catch {
    // Ignore storage quota errors cleanly.
  }
}

export function ProfileExperience() {
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );

  const [activity, setActivity] = useState<ProfileActivityPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [liveAnnouncement, setLiveAnnouncement] = useState("");

  const [activeTab, setActiveTab] = useState<ProfileTab>("posts");
  const [editingPost, setEditingPost] = useState<FeedPost | null>(null);
  const [shareModalPost, setShareModalPost] = useState<FeedPost | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<ProfilePhotoItem | null>(
    null
  );
  const [lightboxLoadedId, setLightboxLoadedId] = useState<string | null>(null);

  // Connections (Followers / Following / Discover) Modal state
  const [connectionsModalTab, setConnectionsModalTab] =
    useState<ConnectionsTab | null>(null);
  const [pendingFollowEmail, setPendingFollowEmail] = useState<string | null>(
    null
  );

  // Edit Profile Modal state
  const [editOpen, setEditOpen] = useState(false);
  const [draftFirstName, setDraftFirstName] = useState("");
  const [draftLastName, setDraftLastName] = useState("");
  const [draftAge, setDraftAge] = useState("20");
  const [draftCourse, setDraftCourse] = useState(HAU_COURSES[0].label);
  const [draftCollege, setDraftCollege] = useState<HauCollege>(
    HAU_COURSES[0].college
  );
  const [draftBio, setDraftBio] = useState("");
  const [draftAvatar, setDraftAvatar] = useState("/images/accountant.svg");
  const [draftInterests, setDraftInterests] = useState<string[]>([]);
  const [customInterestInput, setCustomInterestInput] = useState("");
  const [editError, setEditError] = useState<string | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  const handleCloseEditPost = useCallback(() => {
    setEditingPost(null);
  }, []);

  const handleProfilePostUpdated = useCallback((updatedPost: FeedPost) => {
    setActivity((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        posts: prev.posts.map((p) =>
          p.id === updatedPost.id ? updatedPost : p
        ),
        reposts: prev.reposts.map((p) =>
          p.id === updatedPost.id ? updatedPost : p
        ),
        photos: prev.photos.map((photo) =>
          photo.id === `post-${updatedPost.id}`
            ? {
                ...photo,
                mediaUrl: updatedPost.mediaUrl,
                mediaType: updatedPost.mediaType,
                gradient: updatedPost.imageGradient ?? photo.gradient,
                caption: updatedPost.content,
                campusSpot: updatedPost.campusSpot,
              }
            : photo
        ),
      };
    });
  }, []);

  const handleUpdateVisibility = useCallback(
    async (post: FeedPost, nextVisibility: PostVisibility) => {
      const prevVisibility: PostVisibility = post.visibility ?? "public";
      setActivity((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          posts: prev.posts.map((p) =>
            p.id === post.id ? { ...p, visibility: nextVisibility } : p
          ),
          photos: prev.photos.map((photo) =>
            photo.id === `post-${post.id}`
              ? { ...photo, visibility: nextVisibility }
              : photo
          ),
        };
      });
      setLightboxPhoto((prev) =>
        prev && prev.id === `post-${post.id}`
          ? { ...prev, visibility: nextVisibility }
          : prev
      );
      const label =
        nextVisibility === "only_me"
          ? "Only me"
          : nextVisibility === "friends"
            ? "Friends only"
            : "Public";
      setLiveAnnouncement(`Post visibility updated to ${label}.`);

      try {
        const res = await fetch(`/api/posts/${encodeURIComponent(post.id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visibility: nextVisibility }),
        });
        if (!res.ok) {
          throw new Error("Failed to update post visibility.");
        }
      } catch {
        setActivity((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            posts: prev.posts.map((p) =>
              p.id === post.id ? { ...p, visibility: prevVisibility } : p
            ),
            photos: prev.photos.map((photo) =>
              photo.id === `post-${post.id}`
                ? { ...photo, visibility: prevVisibility }
                : photo
            ),
          };
        });
        setLightboxPhoto((prev) =>
          prev && prev.id === `post-${post.id}`
            ? { ...prev, visibility: prevVisibility }
            : prev
        );
        setLiveAnnouncement("Could not update post visibility.");
      }
    },
    []
  );

  const handleDeletePost = useCallback(async (post: FeedPost) => {
    let snapshot: ProfileActivityPayload | null = null;
    setActivity((prev) => {
      if (!prev) return prev;
      snapshot = prev;
      return {
        ...prev,
        posts: prev.posts.filter((p) => p.id !== post.id),
        photos: prev.photos.filter((photo) => photo.id !== `post-${post.id}`),
        stats: {
          ...prev.stats,
          postsCount: Math.max(0, prev.stats.postsCount - 1),
        },
      };
    });
    setLightboxPhoto((prev) =>
      prev && prev.id === `post-${post.id}` ? null : prev
    );
    setLiveAnnouncement("Post deleted.");

    try {
      const res = await fetch(`/api/posts/${encodeURIComponent(post.id)}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        throw new Error("Failed to delete post.");
      }
    } catch {
      if (snapshot) {
        setActivity(snapshot);
      }
      setLiveAnnouncement("Could not delete post. Please try again.");
    }
  }, []);

  const handlePhotoVisibilityChange = useCallback(
    async (photo: ProfilePhotoItem, nextVisibility: PostVisibility) => {
      const prevVisibility: PostVisibility = photo.visibility ?? "public";
      const isPost = photo.source === "post";

      setActivity((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          photos: prev.photos.map((item) =>
            item.id === photo.id
              ? { ...item, visibility: nextVisibility }
              : item
          ),
          posts: isPost
            ? prev.posts.map((p) =>
                p.id === photo.targetId
                  ? { ...p, visibility: nextVisibility }
                  : p
              )
            : prev.posts,
        };
      });
      setLightboxPhoto((prev) =>
        prev && prev.id === photo.id
          ? { ...prev, visibility: nextVisibility }
          : prev
      );

      const label =
        nextVisibility === "only_me"
          ? "Only me"
          : nextVisibility === "friends"
            ? "Friends only"
            : "Public";
      setLiveAnnouncement(
        `${isPost ? "Post" : "Story"} privacy updated to ${label}.`
      );

      try {
        const endpoint = isPost
          ? `/api/posts/${encodeURIComponent(photo.targetId)}`
          : `/api/stories/${encodeURIComponent(photo.targetId)}`;
        const res = await fetch(endpoint, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ visibility: nextVisibility }),
        });
        if (!res.ok) {
          throw new Error("Failed to update privacy.");
        }
      } catch {
        setActivity((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            photos: prev.photos.map((item) =>
              item.id === photo.id
                ? { ...item, visibility: prevVisibility }
                : item
            ),
            posts: isPost
              ? prev.posts.map((p) =>
                  p.id === photo.targetId
                    ? { ...p, visibility: prevVisibility }
                    : p
                )
              : prev.posts,
          };
        });
        setLightboxPhoto((prev) =>
          prev && prev.id === photo.id
            ? { ...prev, visibility: prevVisibility }
            : prev
        );
        setLiveAnnouncement("Could not update privacy. Please try again.");
      }
    },
    []
  );

  const handleDeletePhoto = useCallback(async (photo: ProfilePhotoItem) => {
    const isPost = photo.source === "post";
    let snapshot: ProfileActivityPayload | null = null;

    setActivity((prev) => {
      if (!prev) return prev;
      snapshot = prev;
      return {
        ...prev,
        photos: prev.photos.filter((item) => item.id !== photo.id),
        posts: isPost
          ? prev.posts.filter((p) => p.id !== photo.targetId)
          : prev.posts,
        stats: isPost
          ? {
              ...prev.stats,
              postsCount: Math.max(0, prev.stats.postsCount - 1),
            }
          : prev.stats,
      };
    });
    setLightboxPhoto((prev) => (prev && prev.id === photo.id ? null : prev));
    setLiveAnnouncement(`${isPost ? "Post" : "Story"} deleted.`);

    try {
      const endpoint = isPost
        ? `/api/posts/${encodeURIComponent(photo.targetId)}`
        : `/api/stories/${encodeURIComponent(photo.targetId)}`;
      const res = await fetch(endpoint, { method: "DELETE" });
      if (!res.ok) {
        throw new Error("Failed to delete item.");
      }
    } catch {
      if (snapshot) {
        setActivity(snapshot);
      }
      setLiveAnnouncement(
        `Could not delete ${isPost ? "post" : "story"}. Please try again.`
      );
    }
  }, []);

  const loadActivity = useCallback(async () => {
    try {
      const res = await fetch("/api/profile/activity", { cache: "no-store" });
      const data = (await res.json()) as {
        ok?: boolean;
        activity?: ProfileActivityPayload;
        error?: string;
      };
      if (res.ok && data.ok && data.activity) {
        setActivity(data.activity);
        saveStoredProfile(data.activity.profile);
        writeProfileActivityCache(data.activity);
        setLoadError(null);
      } else {
        setLoadError(data.error ?? "Unable to load profile activity.");
      }
    } catch {
      setLoadError("Network error while loading profile.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;

    async function hydrateActivity() {
      await Promise.resolve();
      if (cancelled) return;

      const cached = readProfileActivityCache();
      if (cached) {
        setActivity(cached);
        setLoading(false);
      }

      try {
        const res = await fetch("/api/profile/activity", { cache: "no-store" });
        const data = (await res.json()) as {
          ok?: boolean;
          activity?: ProfileActivityPayload;
          error?: string;
        };
        if (cancelled) return;
        if (res.ok && data.ok && data.activity) {
          setActivity(data.activity);
          saveStoredProfile(data.activity.profile);
          writeProfileActivityCache(data.activity);
          setLoadError(null);
        } else if (!cached) {
          setLoadError(data.error ?? "Unable to load profile activity.");
        }
      } catch {
        if (!cancelled && !cached) {
          setLoadError("Network error while loading profile.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    void hydrateActivity();

    return () => {
      cancelled = true;
    };
  }, []);

  // Close open modals on Escape
  useEffect(() => {
    if (!editOpen && !connectionsModalTab && !lightboxPhoto) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (lightboxPhoto) {
        setLightboxPhoto(null);
      } else if (connectionsModalTab) {
        setConnectionsModalTab(null);
      } else if (editOpen) {
        setEditOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [connectionsModalTab, editOpen, lightboxPhoto]);

  const hasInlineModalOpen =
    editOpen || Boolean(connectionsModalTab) || Boolean(lightboxPhoto);

  useEffect(() => {
    if (!hasInlineModalOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [hasInlineModalOpen]);

  const profile: UserProfile =
    activity?.profile ?? storedProfile ?? DEMO_USER_PROFILE;

  const profileAccent = useAvatarAccent(profile.avatarUrl);

  const collegeMeta = useMemo(
    () =>
      HAU_COLLEGES.find((c) => c.code === profile.college) ?? HAU_COLLEGES[1],
    [profile.college]
  );

  const stats = activity?.stats ?? {
    postsCount: 0,
    followersCount: 0,
    followingCount: 0,
  };

  const posts = activity?.posts ?? [];
  const photos = activity?.photos ?? [];
  const reposts = activity?.reposts ?? [];
  const replies = activity?.replies ?? [];

  const openEditModal = () => {
    playAsmrSfx("click");
    setDraftFirstName(profile.firstName);
    setDraftLastName(profile.lastName);
    setDraftAge(String(profile.age || 20));
    setDraftCourse(profile.course || HAU_COURSES[0].label);
    setDraftCollege(profile.college || HAU_COURSES[0].college);
    setDraftBio(profile.bio ?? "");
    setDraftAvatar(profile.avatarUrl || "/images/accountant.svg");
    setDraftInterests(profile.interests ?? []);
    setCustomInterestInput("");
    setEditError(null);
    setEditOpen(true);
  };

  const toggleDraftInterest = (label: string) => {
    playAsmrSfx("tap");
    setDraftInterests((prev) =>
      prev.includes(label)
        ? prev.filter((item) => item !== label)
        : prev.length < 15
          ? [...prev, label]
          : prev
    );
  };

  const handleAddCustomInterest = () => {
    const cleaned = customInterestInput.trim().replace(/\s+/g, " ");
    if (!cleaned) return;
    playAsmrSfx("select");
    if (
      !draftInterests.some(
        (item) => item.toLowerCase() === cleaned.toLowerCase()
      )
    ) {
      setDraftInterests((prev) => [...prev.slice(0, 14), cleaned]);
    }
    setCustomInterestInput("");
  };

  const handleSaveProfile = async (event: React.FormEvent) => {
    event.preventDefault();
    const firstName = draftFirstName.trim();
    const lastName = draftLastName.trim();
    const ageNum = Number(draftAge);

    if (!firstName || !lastName) {
      setEditError("First name and last name are required.");
      return;
    }
    if (!Number.isInteger(ageNum) || ageNum < 15 || ageNum > 99) {
      setEditError("Please enter a valid age between 15 and 99.");
      return;
    }

    setEditError(null);
    setSavingProfile(true);
    playAsmrSfx("click");

    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName,
          age: ageNum,
          course: draftCourse,
          college: draftCollege,
          avatarUrl: draftAvatar,
          bio: draftBio.trim(),
          interests:
            draftInterests.length > 0 ? draftInterests : ["Campus Life"],
          connectedMusicProviders: profile.connectedMusicProviders,
          topTracks: profile.topTracks,
          rfidTagId: profile.rfidTagId,
        }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        profile?: UserProfile;
        error?: string;
      };

      if (!res.ok || !data.ok || !data.profile) {
        setEditError(data.error ?? "Unable to save profile updates.");
        setSavingProfile(false);
        return;
      }

      saveStoredProfile(data.profile);
      setActivity((prev) =>
        prev ? { ...prev, profile: data.profile as UserProfile } : prev
      );
      setEditOpen(false);
      setLiveAnnouncement("Profile updated.");
      playAsmrSfx("select");
      void loadActivity();
    } catch {
      setEditError("Network error while saving profile.");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleToggleFollow = async (target: ProfileConnectionSummary) => {
    if (pendingFollowEmail) return;
    setPendingFollowEmail(target.email);
    playAsmrSfx("tap");

    try {
      const res = await fetch("/api/profile/follow", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetEmail: target.email }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        following?: boolean;
        followersCount?: number;
        followingCount?: number;
        error?: string;
      };
      if (res.ok && data.ok) {
        if (
          typeof data.followersCount === "number" ||
          typeof data.followingCount === "number"
        ) {
          setActivity((prev) =>
            prev
              ? {
                  ...prev,
                  stats: {
                    ...prev.stats,
                    followersCount:
                      typeof data.followersCount === "number"
                        ? data.followersCount
                        : prev.stats.followersCount,
                    followingCount:
                      typeof data.followingCount === "number"
                        ? data.followingCount
                        : prev.stats.followingCount,
                  },
                }
              : prev
          );
        }
        setLiveAnnouncement(
          data.following
            ? `Followed ${target.firstName} ${target.lastName}.`
            : `Unfollowed ${target.firstName} ${target.lastName}.`
        );
        await loadActivity();
      } else {
        setLiveAnnouncement(data.error ?? "Unable to update follow status.");
      }
    } catch {
      setLiveAnnouncement("Network error while updating follow status.");
    } finally {
      setPendingFollowEmail(null);
    }
  };

  const handleToggleRepost = async (postId: string) => {
    playAsmrSfx("tap");
    try {
      const res = await fetch(`/api/posts/${postId}/repost`, {
        method: "POST",
      });
      if (res.ok) {
        setLiveAnnouncement("Updated repost.");
        await loadActivity();
      }
    } catch {
      setLiveAnnouncement("Unable to update repost.");
    }
  };

  const availableInterests = useMemo(() => {
    const base = INTEREST_OPTIONS.map((item) => item.label);
    const customOnly = draftInterests.filter(
      (label) => !base.some((b) => b.toLowerCase() === label.toLowerCase())
    );
    return [...base, ...customOnly];
  }, [draftInterests]);

  const connectionsList = useMemo(() => {
    if (!activity || !connectionsModalTab) return [];
    if (connectionsModalTab === "followers") return activity.followers;
    if (connectionsModalTab === "following") return activity.following;
    return activity.suggestedStudents;
  }, [activity, connectionsModalTab]);

  return (
    <div className="mx-auto w-full max-w-2xl px-3.5 py-4 sm:px-5 sm:py-6">
      <div className="sr-only" aria-live="polite">
        {liveAnnouncement}
      </div>

      {/* Minimal Top Bar */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Link
            href="/"
            onClick={() => playAsmrSfx("tap")}
            aria-label="Back to Feed"
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white text-zinc-800 transition hover:border-zinc-400 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold tracking-tight text-zinc-950 sm:text-lg">
              {profile.handle}
            </h1>
            <p className="truncate text-xs font-medium text-zinc-600">
              {collegeMeta.code} · Holy Angel University
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            aria-label="Sign Out"
            title="Sign Out"
            onClick={async () => {
              playAsmrSfx("click");
              try {
                await fetch("/api/auth/session", { method: "DELETE" });
              } catch {
                // Clear local session regardless of network errors.
              }
              clearStoredSession();
              router.replace("/login");
            }}
            className="inline-flex min-h-[44px] min-w-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-zinc-300 bg-white px-2.5 text-xs font-semibold text-zinc-800 transition hover:border-rose-300 hover:bg-rose-50 hover:text-[#7B1113] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-3.5"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </div>

      {/* A. Unified HAU Student Card with Integrated Stats */}
      <section
        aria-label="Your HAU Student Profile Card"
        style={{
          borderColor: `rgba(${profileAccent.r}, ${profileAccent.g}, ${profileAccent.b}, 0.34)`,
        }}
        className="relative overflow-hidden rounded-3xl border bg-[#121216] p-5 text-white shadow-lg transition sm:p-6"
      >
        <div
          aria-hidden="true"
          style={{ backgroundImage: buildDarkGlassGlow(profileAccent) }}
          className="pointer-events-none absolute inset-0 transition-opacity duration-500"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(255,255,255,0.05),transparent_32%)]"
        />

        <div className="relative space-y-4">
          <div className="flex items-start justify-between gap-3">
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
                  <ShieldCheck
                    aria-label="Verified HAU Student"
                    className="h-4 w-4 shrink-0 text-emerald-400"
                    strokeWidth={1.5}
                  />
                </div>

                <p className="truncate text-sm text-zinc-300">
                  {profile.handle} · {collegeMeta.code}
                </p>
                <p className="truncate text-xs font-medium text-zinc-200 sm:text-sm">
                  {profile.course} · Age {profile.age}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={openEditModal}
              className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-4"
            >
              <Pencil aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Edit Profile</span>
            </button>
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

          {/* Integrated Inline Stats Row */}
          <div
            aria-label="Profile statistics"
            className="flex flex-wrap items-center gap-x-6 gap-y-1 pt-1"
          >
            <button
              type="button"
              onClick={() => {
                playAsmrSfx("tap");
                setActiveTab("posts");
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-baseline gap-1.5 rounded-lg px-1 transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span className="text-base font-bold tabular-nums text-white">
                {stats.postsCount}
              </span>
              <span className="text-xs font-medium text-zinc-300">
                {stats.postsCount === 1 ? "post" : "posts"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                playAsmrSfx("tap");
                setConnectionsModalTab("followers");
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-baseline gap-1.5 rounded-lg px-1 transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span className="text-base font-bold tabular-nums text-white">
                {stats.followersCount}
              </span>
              <span className="text-xs font-medium text-zinc-300">
                {stats.followersCount === 1 ? "follower" : "followers"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                playAsmrSfx("tap");
                setConnectionsModalTab("following");
              }}
              className="inline-flex min-h-[44px] cursor-pointer items-baseline gap-1.5 rounded-lg px-1 transition hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <span className="text-base font-bold tabular-nums text-white">
                {stats.followingCount}
              </span>
              <span className="text-xs font-medium text-zinc-300">following</span>
            </button>
          </div>

          <div className="flex flex-col gap-1.5 border-t border-white/10 pt-3 text-xs text-zinc-300 sm:flex-row sm:items-center sm:justify-between">
            <span className="inline-flex min-w-0 items-center gap-1.5 break-all sm:truncate">
              <ShieldCheck
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-emerald-400"
                strokeWidth={1.5}
              />
              <span>{profile.email}</span>
            </span>
            {profile.rfidTagId &&
            profile.rfidTagId.trim().toLowerCase() !== "hau-2026-0418" ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 font-medium tabular-nums text-zinc-200">
                <IdCard
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-zinc-300"
                  strokeWidth={1.5}
                />
                <span>{profile.rfidTagId}</span>
              </span>
            ) : (
              <Link
                href="/tap-id"
                className="inline-flex min-h-[32px] shrink-0 items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1 font-medium text-white transition hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                <IdCard
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-zinc-200"
                  strokeWidth={1.5}
                />
                <span>Set up RFID ID</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* B. Sleek Underline Activity Tabs */}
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
                id={`profile-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`profile-panel-${tab.id}`}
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
                    layoutId="profile-tab-underline"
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

        {loadError && (
          <div
            role="alert"
            className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-900"
          >
            {loadError}
          </div>
        )}

        {/* Tab Panels */}
        <SkeletonReveal
          loading={loading}
          label="Loading profile activity..."
          skeleton={
            <div className="divide-y divide-zinc-200/80">
              {[0, 1, 2].map((skeleton) => (
                <div key={skeleton} className="flex gap-3 py-5">
                  <SkeletonBlock className="h-10 w-10 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <SkeletonBlock className="h-3.5 w-36 rounded-full" />
                    <SkeletonBlock className="h-3.5 w-full rounded-full" />
                    <SkeletonBlock className="h-3.5 w-3/4 rounded-full" />
                  </div>
                </div>
              ))}
            </div>
          }
        >
          <>
              {/* 1. Posts Timeline */}
              {activeTab === "posts" && (
                <div
                  role="tabpanel"
                  id="profile-panel-posts"
                  aria-labelledby="profile-tab-posts"
                  className="divide-y divide-zinc-200/80"
                >
                  {posts.length === 0 ? (
                    <div className="py-14 text-center">
                      <p className="text-sm font-semibold text-zinc-900">
                        No posts yet
                      </p>
                      <p className="mt-1 text-xs text-zinc-600">
                        Share your first update from the HAUmeyt feed.
                      </p>
                      <Link
                        href="/"
                        className="mt-4 inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#610d0f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                      >
                        Go to Feed
                      </Link>
                    </div>
                  ) : (
                    posts.map((post) => {
                      return (
                        <article key={post.id} className="py-4">
                          <div className="flex items-start gap-3">
                            {post.isAnonymous ? (
                              <span
                                aria-hidden="true"
                                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-zinc-950 text-white"
                              >
                                <EyeOff className="h-4 w-4" strokeWidth={1.5} />
                              </span>
                            ) : (
                              <Image
                                src={profile.avatarUrl}
                                alt={profile.firstName}
                                width={40}
                                height={40}
                                unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
                                className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                              />
                            )}

                            <div className="min-w-0 flex-1">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-0.5 pt-0.5">
                                  <p className="text-sm font-semibold text-zinc-950">
                                    {post.isAnonymous
                                      ? "Anonymous Angelite"
                                      : `${profile.firstName} ${profile.lastName}`}
                                  </p>
                                  <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-zinc-600">
                                    <span>
                                      {post.createdAt}
                                      {post.campusSpot
                                        ? ` · ${post.campusSpot}`
                                        : ""}
                                    </span>
                                    <PostVisibilityBadge
                                      visibility={post.visibility}
                                    />
                                  </p>
                                </div>
                                <PostOwnerMenu
                                  post={post}
                                  onEdit={(target) => setEditingPost(target)}
                                  onChangeVisibility={handleUpdateVisibility}
                                  onDelete={handleDeletePost}
                                />
                              </div>

                              {post.content.trim() && (
                                <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-900">
                                  {tokenizeHashtagText(post.content, false).map(
                                    (seg, segIdx) =>
                                      seg.type === "hashtag" ? (
                                        <span
                                          key={`${post.id}-inline-tag-${segIdx}`}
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
                                <PostMediaViewer
                                  mediaUrl={post.mediaUrl}
                                  mediaType={post.mediaType}
                                  alt={
                                    post.content
                                      ? post.content.slice(0, 120)
                                      : "Campus post photo"
                                  }
                                  className="mt-3"
                                  videoMaxHeightClass="max-h-[420px]"
                                  imageMaxHeightClass="max-h-[460px]"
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
                              )}

                              {post.imageGradient && !post.mediaUrl && (
                                <CampusSnapCard
                                  gradient={post.imageGradient}
                                  label={post.imageLabel ?? "Campus Snap"}
                                  campusSpot={post.campusSpot}
                                  authorLabel={
                                    post.isAnonymous
                                      ? "Anonymous Angelite"
                                      : `${profile.firstName} ${profile.lastName} (${profile.college})`
                                  }
                                  compact
                                  className="mt-3"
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
                              )}

                              <div className="mt-3 flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
                                <div className="flex items-center gap-3.5 text-sm font-medium text-zinc-700 sm:gap-5">
                                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                                    <Heart
                                      aria-hidden="true"
                                      className="h-5 w-5 text-rose-600"
                                      strokeWidth={1.5}
                                    />
                                    {post.likes}
                                  </span>
                                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                                    <MessageCircle
                                      aria-hidden="true"
                                      className="h-5 w-5"
                                      strokeWidth={1.5}
                                    />
                                    {post.replies.length}
                                  </span>
                                  <span className="inline-flex items-center gap-1.5 tabular-nums">
                                    <Repeat2
                                      aria-hidden="true"
                                      className="h-5 w-5 text-emerald-700"
                                      strokeWidth={1.5}
                                    />
                                    {post.reposts}
                                  </span>
                                </div>

                                <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                                  <Link
                                    href={`/post/${encodeURIComponent(post.id)}`}
                                    className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-3 sm:text-sm"
                                  >
                                    View thread
                                  </Link>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      playAsmrSfx("click");
                                      setShareModalPost(post);
                                    }}
                                    className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-3 sm:text-sm"
                                  >
                                    <Share2
                                      aria-hidden="true"
                                      className="h-4.5 w-4.5"
                                      strokeWidth={1.5}
                                    />
                                    <span>Share</span>
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {/* 2. Photos Grid */}
              {activeTab === "photos" && (
                <div
                  role="tabpanel"
                  id="profile-panel-photos"
                  aria-labelledby="profile-tab-photos"
                  className="pt-3"
                >
                  {photos.length === 0 ? (
                    <div className="py-14 text-center">
                      <Camera
                        aria-hidden="true"
                        className="mx-auto mb-2 h-6 w-6 text-zinc-600"
                        strokeWidth={1.5}
                      />
                      <p className="text-sm font-semibold text-zinc-900">
                        No photos yet
                      </p>
                      <p className="mt-1 text-xs text-zinc-600">
                        Photos you share in your posts will appear here.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                      {photos.map((photo) => {
                        const vis: PostVisibility = photo.visibility ?? "public";
                        return (
                          <div
                            key={photo.id}
                            className={cn(
                              "group relative aspect-square overflow-hidden rounded-xl bg-gradient-to-br sm:aspect-[4/5]",
                              photo.gradient ??
                                "from-[#7B1113] via-rose-800 to-amber-700"
                            )}
                          >
                            <button
                              type="button"
                              onClick={() => {
                                playAsmrSfx("click");
                                setLightboxPhoto(photo);
                              }}
                              aria-label={
                                photo.caption
                                  ? `Open photo: ${photo.caption}`
                                  : "Open campus snap photo"
                              }
                              className="absolute inset-0 h-full w-full cursor-pointer text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white"
                            >
                              {photo.mediaUrl && photo.mediaType === "video" ? (
                                <video
                                  src={photo.mediaUrl}
                                  muted
                                  playsInline
                                  preload="none"
                                  className="absolute inset-0 h-full w-full object-cover transition duration-300 group-hover:scale-105"
                                />
                              ) : photo.mediaUrl ? (
                                <Image
                                  src={photo.mediaUrl}
                                  alt={photo.caption || "Campus story photo"}
                                  fill
                                  sizes="(max-width: 640px) 33vw, 220px"
                                  unoptimized={shouldUnoptimizeImage(photo.mediaUrl)}
                                  className="object-cover transition duration-300 group-hover:scale-105"
                                />
                              ) : null}
                              <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                              <div className="absolute inset-x-0 bottom-0 p-2 text-white sm:p-2.5">
                                {photo.campusSpot && (
                                  <p className="inline-flex max-w-full items-center gap-1 truncate text-[11px] font-medium text-zinc-200">
                                    <MapPin
                                      aria-hidden="true"
                                      className="h-3 w-3 shrink-0"
                                      strokeWidth={1.5}
                                    />
                                    <span className="truncate">
                                      {photo.campusSpot}
                                    </span>
                                  </p>
                                )}
                                {photo.caption && (
                                  <p className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-white">
                                    {photo.caption}
                                  </p>
                                )}
                              </div>
                            </button>

                            {/* Top-left compact Video / Privacy badges */}
                            {(photo.mediaType === "video" ||
                              vis !== "public") && (
                              <div className="pointer-events-none absolute top-1.5 left-1.5 z-10 flex items-center gap-1">
                                {photo.mediaType === "video" && (
                                  <span
                                    aria-hidden="true"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs"
                                  >
                                    <Video
                                      className="h-3 w-3"
                                      strokeWidth={1.5}
                                    />
                                  </span>
                                )}
                                {vis !== "public" && (
                                  <span
                                    title={
                                      vis === "only_me"
                                        ? "Only me"
                                        : "Friends only"
                                    }
                                    aria-label={`Privacy: ${vis === "only_me" ? "Only me" : "Friends only"}`}
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs"
                                  >
                                    {vis === "only_me" ? (
                                      <Lock
                                        className="h-3 w-3"
                                        strokeWidth={1.5}
                                      />
                                    ) : (
                                      <Users
                                        className="h-3 w-3"
                                        strokeWidth={1.5}
                                      />
                                    )}
                                  </span>
                                )}
                              </div>
                            )}

                            {/* Top-right 3-dot Owner Menu */}
                            <div className="absolute top-1.5 right-1.5 z-10">
                              <PhotoOwnerMenu
                                visibility={vis}
                                source={photo.source}
                                onChangeVisibility={(nextVisibility) =>
                                  handlePhotoVisibilityChange(
                                    photo,
                                    nextVisibility
                                  )
                                }
                                onDelete={() => handleDeletePhoto(photo)}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* 3. Reposts Timeline */}
              {activeTab === "reposts" && (
                <div
                  role="tabpanel"
                  id="profile-panel-reposts"
                  aria-labelledby="profile-tab-reposts"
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
                        Posts you repost from around HAU will show up here.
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
                          <span>You reposted</span>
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
                                {post.isAnonymous ? (
                                  post.authorHandle
                                ) : (
                                  <Link
                                    href={profileHrefFromHandle(post.authorHandle)}
                                    onClick={() => playAsmrSfx("tap")}
                                    className="hover:text-zinc-950 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                                  >
                                    {post.authorHandle}
                                  </Link>
                                )}{" "}
                                · {post.createdAt}
                              </p>
                            </div>

                            <p className="mt-1.5 whitespace-pre-wrap text-[15px] leading-relaxed text-zinc-900">
                              {tokenizeHashtagText(post.content, false).map(
                                (seg, segIdx) =>
                                  seg.type === "hashtag" ? (
                                    <span
                                      key={`${post.id}-repost-tag-${segIdx}`}
                                      className="font-medium text-[#B91C1C]"
                                    >
                                      {seg.value}
                                    </span>
                                  ) : (
                                    seg.value
                                  )
                              )}
                            </p>

                            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                aria-pressed={true}
                                onClick={() => handleToggleRepost(post.id)}
                                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-900 transition hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                              >
                                <Repeat2
                                  aria-hidden="true"
                                  className="h-4.5 w-4.5"
                                  strokeWidth={1.5}
                                />
                                <span>Reposted ({post.reposts})</span>
                              </button>

                              <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                                <Link
                                  href={`/post/${encodeURIComponent(post.id)}`}
                                  className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-3"
                                >
                                  View thread
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => {
                                    playAsmrSfx("click");
                                    setShareModalPost(post);
                                  }}
                                  className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold text-zinc-800 transition hover:bg-zinc-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] sm:px-3"
                                >
                                  <Share2
                                    aria-hidden="true"
                                    className="h-4.5 w-4.5"
                                    strokeWidth={1.5}
                                  />
                                  <span>Share</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    ))
                  )}
                </div>
              )}

              {/* 4. Replies Timeline (Threads-style connector) */}
              {activeTab === "replies" && (
                <div
                  role="tabpanel"
                  id="profile-panel-replies"
                  aria-labelledby="profile-tab-replies"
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
                        Join a conversation on the feed and your replies will appear here.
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
                                className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center whitespace-nowrap rounded-full px-3 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/8 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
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
            </>
        </SkeletonReveal>
      </section>

      {/* D–F. Inline Modals portaled to document.body */}
      {typeof document !== "undefined" &&
        createPortal(
          <>
            {/* D. Edit Profile Modal */}
            <AnimatePresence>
              {editOpen && (
                <motion.div
                  initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => setEditOpen(false)}
                  className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
                >
                  <motion.form
                    onSubmit={handleSaveProfile}
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="edit-profile-modal-title"
                    initial={
                      prefersReducedMotion
                        ? { opacity: 1 }
                        : { opacity: 0, scale: 0.96, y: 14 }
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
                    transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                    onClick={(e) => e.stopPropagation()}
                    className="flex max-h-[90dvh] w-full max-w-xl flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]"
                  >
                    <div className="flex shrink-0 items-center justify-between border-b border-zinc-100 bg-white px-5 py-4">
                      <div>
                        <h2
                          id="edit-profile-modal-title"
                          className="text-base font-bold text-zinc-950"
                        >
                          Edit Profile
                        </h2>
                        <p className="text-xs text-zinc-700">
                          Update how your card looks across HAUmeyt.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setEditOpen(false)}
                        aria-label="Close edit profile dialog"
                        className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                      >
                        <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                      </button>
                    </div>

                    <div className="subtle-scrollbar min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-5">
                <AvatarGallery
                  selectedAvatar={draftAvatar}
                  onSelect={setDraftAvatar}
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-zinc-800">
                      First Name
                    </span>
                    <input
                      type="text"
                      value={draftFirstName}
                      onChange={(e) => setDraftFirstName(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-base text-zinc-950 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-zinc-800">
                      Last Name
                    </span>
                    <input
                      type="text"
                      value={draftLastName}
                      onChange={(e) => setDraftLastName(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-base text-zinc-950 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-zinc-800">
                      Age
                    </span>
                    <input
                      type="number"
                      min={15}
                      max={99}
                      value={draftAge}
                      onChange={(e) => setDraftAge(e.target.value)}
                      required
                      className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-base tabular-nums text-zinc-950 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
                    />
                  </label>

                  <label className="block sm:col-span-2">
                    <span className="mb-1 block text-xs font-semibold text-zinc-800">
                      Program / Course
                    </span>
                    <select
                      value={draftCourse}
                      onChange={(e) => {
                        const nextCourse = e.target.value;
                        setDraftCourse(nextCourse);
                        const match = HAU_COURSES.find(
                          (item) => item.label === nextCourse
                        );
                        if (match) setDraftCollege(match.college);
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-base text-zinc-950 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
                    >
                      {HAU_COURSES.map((course) => (
                        <option key={course.label} value={course.label}>
                          {course.label} ({course.college})
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="block">
                  <span className="mb-1 flex items-center justify-between text-xs font-semibold text-zinc-800">
                    <span>Bio</span>
                    <span className="font-normal tabular-nums text-zinc-600">
                      {draftBio.length}/160
                    </span>
                  </span>
                  <textarea
                    rows={3}
                    maxLength={160}
                    value={draftBio}
                    onChange={(e) => setDraftBio(e.target.value)}
                    placeholder="Share your campus vibe, go-to study spot, or org..."
                    className="min-h-[44px] w-full resize-none rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-500 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
                  />
                </label>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-zinc-800">
                      Interests
                    </span>
                    <span className="text-xs tabular-nums text-zinc-600">
                      {draftInterests.length} selected
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {availableInterests.map((interest) => {
                      const selected = draftInterests.includes(interest);
                      return (
                        <button
                          key={interest}
                          type="button"
                          aria-pressed={selected}
                          onClick={() => toggleDraftInterest(interest)}
                          className={cn(
                            "inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                            selected
                              ? "border-[#7B1113] bg-[#7B1113] text-white"
                              : "border-zinc-300 bg-white text-zinc-800 hover:border-zinc-500"
                          )}
                        >
                          {selected && (
                            <Check
                              aria-hidden="true"
                              className="h-3.5 w-3.5"
                              strokeWidth={1.5}
                            />
                          )}
                          <span>{interest}</span>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      maxLength={28}
                      value={customInterestInput}
                      onChange={(e) => setCustomInterestInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleAddCustomInterest();
                        }
                      }}
                      placeholder="Add another interest..."
                      className="min-h-[44px] flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-base text-zinc-950 placeholder:text-zinc-500 outline-none focus:border-zinc-950 focus:bg-white sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomInterest}
                      className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-1 rounded-xl bg-zinc-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-zinc-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                    >
                      <Plus aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Add</span>
                    </button>
                  </div>
                </div>

                {editError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-900"
                  >
                    {editError}
                  </p>
                )}
              </div>

              <div className="flex shrink-0 flex-col-reverse gap-2 border-t border-zinc-100 bg-white px-5 py-4 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setEditOpen(false)}
                  className="min-h-[44px] cursor-pointer rounded-2xl border border-zinc-300 bg-white px-5 py-2.5 text-sm font-semibold text-zinc-800 transition hover:bg-zinc-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingProfile}
                  aria-busy={savingProfile}
                  className="min-h-[44px] cursor-pointer rounded-2xl bg-[#7B1113] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#610d0f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60"
                >
                  {savingProfile ? "Saving..." : "Save Changes"}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

      {/* E. Connections Modal (Followers / Following / Discover) */}
      <AnimatePresence>
        {connectionsModalTab && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setConnectionsModalTab(null)}
            className="fixed inset-0 z-[75] flex items-end justify-center bg-zinc-950/55 p-3 backdrop-blur-xs sm:items-center sm:p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="connections-modal-title"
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
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              onClick={(e) => e.stopPropagation()}
              className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl border border-zinc-200 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]"
            >
              <div className="flex shrink-0 items-center justify-between border-b border-zinc-100 px-5 py-4">
                <div className="flex items-center gap-2">
                  <Users
                    aria-hidden="true"
                    className="h-5 w-5 text-[#7B1113]"
                    strokeWidth={1.5}
                  />
                  <h2
                    id="connections-modal-title"
                    className="text-base font-bold text-zinc-950"
                  >
                    HAU Connections
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setConnectionsModalTab(null)}
                  aria-label="Close connections dialog"
                  className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                >
                  <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                </button>
              </div>

              <div className="subtle-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain p-4">
                <div
                  role="tablist"
                  aria-label="Connection categories"
                  className="mb-4 grid grid-cols-3 gap-1 rounded-2xl border border-zinc-200 bg-zinc-50 p-1"
                >
                  {(
                    [
                      { id: "followers", label: `Followers (${stats.followersCount})` },
                      { id: "following", label: `Following (${stats.followingCount})` },
                      { id: "discover", label: "Discover" },
                    ] as const
                  ).map((tab) => {
                    const selected = connectionsModalTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        onClick={() => {
                          playAsmrSfx("tap");
                          setConnectionsModalTab(tab.id);
                        }}
                        className={cn(
                          "min-h-[40px] cursor-pointer rounded-xl px-2 py-1.5 text-xs font-semibold tabular-nums transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                          selected
                            ? "bg-white text-zinc-950 shadow-xs"
                            : "text-zinc-700 hover:text-zinc-950"
                        )}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>

                {connectionsList.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-zinc-300 bg-zinc-50 p-6 text-center">
                    <p className="text-sm font-semibold text-zinc-900">
                      {connectionsModalTab === "followers"
                        ? "No followers yet"
                        : connectionsModalTab === "following"
                          ? "You are not following anyone yet"
                          : "You follow all suggested Angelites"}
                    </p>
                    {connectionsModalTab !== "discover" && (
                      <button
                        type="button"
                        onClick={() => setConnectionsModalTab("discover")}
                        className="mt-3 inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-full bg-[#7B1113] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#610d0f]"
                      >
                        Browse Angelites
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {connectionsList.map((student) => {
                      const isPending = pendingFollowEmail === student.email;
                      return (
                        <div
                          key={student.email}
                          className="flex items-center justify-between gap-3 rounded-2xl border border-zinc-200 p-3"
                        >
                          <Link
                            href={profileHrefFromHandle(student.handle)}
                            onClick={() => {
                              playAsmrSfx("tap");
                              setConnectionsModalTab(null);
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                          >
                            <Image
                              src={student.avatarUrl}
                              alt={`${student.firstName} ${student.lastName}`}
                              width={40}
                              height={40}
                              unoptimized={shouldUnoptimizeImage(student.avatarUrl)}
                              className="h-10 w-10 shrink-0 rounded-full object-cover ring-1 ring-zinc-200"
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-zinc-950 hover:underline">
                                {student.firstName} {student.lastName}
                              </p>
                              <p className="truncate text-xs text-zinc-700">
                                {student.handle} · {student.college}
                              </p>
                            </div>
                          </Link>

                          <button
                            type="button"
                            disabled={isPending}
                            aria-busy={isPending}
                            aria-pressed={student.isFollowing}
                            onClick={() => handleToggleFollow(student)}
                            className={cn(
                              "min-h-[40px] shrink-0 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60",
                              student.isFollowing
                                ? "border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50"
                                : "bg-[#7B1113] text-white hover:bg-[#610d0f]"
                            )}
                          >
                            {isPending
                              ? "Saving..."
                              : student.isFollowing
                                ? "Following"
                                : "Follow"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Photo Lightbox Modal */}
      <AnimatePresence>
        {lightboxPhoto && (
          <motion.div
            initial={prefersReducedMotion ? { opacity: 1 } : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxPhoto(null)}
            className="fixed inset-0 z-[75] flex items-center justify-center bg-zinc-950/80 p-4 backdrop-blur-sm"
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
              <div
                className={cn(
                  "relative aspect-[4/5] w-full bg-gradient-to-br",
                  lightboxPhoto.gradient ??
                    "from-[#7B1113] via-rose-800 to-amber-700"
                )}
              >
                {lightboxPhoto.mediaUrl && lightboxPhoto.mediaType === "video" ? (
                  <video
                    src={lightboxPhoto.mediaUrl}
                    controls
                    playsInline
                    className="h-full w-full bg-black object-contain"
                  />
                ) : lightboxPhoto.mediaUrl ? (
                  <>
                    {lightboxLoadedId !== lightboxPhoto.id && (
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 flex items-center justify-center bg-black/20"
                      >
                        <Loader2
                          className="h-7 w-7 animate-spin text-white/85"
                          strokeWidth={1.5}
                        />
                      </div>
                    )}
                    <Image
                      key={lightboxPhoto.id}
                      src={lightboxPhoto.mediaUrl}
                      alt={lightboxPhoto.caption || "Campus photo preview"}
                      fill
                      sizes="(max-width: 640px) 92vw, 448px"
                      unoptimized={shouldUnoptimizeImage(lightboxPhoto.mediaUrl)}
                      onLoad={() => setLightboxLoadedId(lightboxPhoto.id)}
                      className={cn(
                        "object-contain transition-opacity duration-200",
                        lightboxLoadedId === lightboxPhoto.id
                          ? "opacity-100"
                          : "opacity-0"
                      )}
                    />
                  </>
                ) : null}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/35" />
                <div className="absolute top-3 right-3 flex items-center gap-2">
                  <PhotoOwnerMenu
                    visibility={lightboxPhoto.visibility ?? "public"}
                    source={lightboxPhoto.source}
                    onChangeVisibility={(nextVisibility) =>
                      handlePhotoVisibilityChange(lightboxPhoto, nextVisibility)
                    }
                    onDelete={() => handleDeletePhoto(lightboxPhoto)}
                    triggerClassName="h-11 w-11 sm:h-11 sm:w-11"
                  />
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(null)}
                    aria-label="Close photo preview"
                    className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-xs transition hover:bg-black/75 focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
                  </button>
                </div>
                <div className="absolute inset-x-0 bottom-0 p-4">
                  {lightboxPhoto.campusSpot && (
                    <p className="inline-flex items-center gap-1 text-xs font-medium text-zinc-200">
                      <MapPin aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{lightboxPhoto.campusSpot}</span>
                    </p>
                  )}
                  {lightboxPhoto.caption && (
                    <p className="mt-1 text-sm font-semibold leading-snug text-white">
                      {lightboxPhoto.caption}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-zinc-300">
                    {lightboxPhoto.createdAt}
                  </p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
          </>,
          document.body
        )}

      {/* Edit Post Modal */}
      <CreatePostModal
        key={editingPost ? `edit-${editingPost.id}` : "profile-edit"}
        open={Boolean(editingPost)}
        editingPost={editingPost}
        onClose={handleCloseEditPost}
        currentUser={profile}
        onPostCreated={() => {}}
        onPostUpdated={handleProfilePostUpdated}
        onDraftChange={() => {}}
        onAnnounce={setLiveAnnouncement}
      />

      {/* Share Post Modal */}
      <SharePostModal
        post={shareModalPost}
        isReposted={Boolean(shareModalPost?.repostedByMe)}
        onClose={() => setShareModalPost(null)}
        onToggleRepost={handleToggleRepost}
        onAnnounce={setLiveAnnouncement}
      />
    </div>
  );
}
