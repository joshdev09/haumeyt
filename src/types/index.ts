export * from "./user";

import type {
  HauCollege,
  MusicCardAccentTheme,
  MusicProvider,
  UserProfile,
} from "./user";

export interface StoryItem {
  id: string;
  authorId: string;
  authorName: string;
  handle: string;
  college: HauCollege;
  avatarUrl: string;
  mediaGradient: string;
  mediaUrl?: string;
  caption: string;
  campusSpot: string;
  postedAt: string;
  seen: boolean;
  reactionCount?: number;
  visibility?: PostVisibility;
}

export type PostKind = "feed" | "freedom-wall" | "snap";

export type PostMediaType = "image" | "video";

export type PostVisibility = "public" | "friends" | "only_me";

export type FreedomWallCategory = "confession" | "rant" | "insight" | "lifestyle";

export interface PostReply {
  id: string;
  parentReplyId?: string;
  replyToHandle?: string;
  authorName: string;
  handle: string;
  avatarUrl: string;
  text: string;
  likes: number;
  likedByMe?: boolean;
  createdAt: string;
}

export interface FeedPost {
  id: string;
  kind: PostKind;
  category?: FreedomWallCategory;
  isAnonymous?: boolean;
  authorName: string;
  authorHandle: string;
  authorCollege: HauCollege;
  authorAvatar: string;
  content: string;
  mediaUrl?: string;
  mediaType?: PostMediaType;
  imageGradient?: string;
  imageLabel?: string;
  campusSpot?: string;
  moodTag?: string;
  hashtags?: string[];
  likes: number;
  likedByMe?: boolean;
  reposts: number;
  repostedByMe?: boolean;
  bookmarked?: boolean;
  authoredByMe?: boolean;
  visibility?: PostVisibility;
  replies: PostReply[];
  createdAt: string;
}

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  albumColor: string;
  duration: string;
  artworkUrl?: string;
  previewUrl?: string;
  genre?: string;
}

export interface MusicTwinProfile {
  id: string;
  email?: string;
  name: string;
  handle: string;
  college: HauCollege;
  course: string;
  avatarUrl: string;
  provider: MusicProvider | "lastfm" | "haumeyt";
  matchPercent: number;
  listeningAura: string;
  vibeTags: string[];
  topTrack: MusicTrack;
  sharedTracks: MusicTrack[];
  rfidCode: string;
  connected: boolean;
  accentTheme?: MusicCardAccentTheme;
  lastfmUsername?: string;
  topArtists?: string[];
  sharedArtists?: string[];
  sharedVibes?: string[];
  sharedTrackTitles?: string[];
}

export type ChatAttachmentType =
  | "document"
  | "image"
  | "video"
  | "session-card"
  | "shared-post";

export interface SessionDetailsCard {
  id: string;
  time: string;
  campusSpot: string;
  partnerName: string;
  partnerVerified: boolean;
  createdBy: string;
  issuedAt: string;
}

export interface SharedPostCard {
  postId: string;
  authorName: string;
  authorHandle: string;
  authorCollege: HauCollege;
  isAnonymous?: boolean;
  content: string;
  campusSpot?: string;
}

export interface ShareRecipient {
  email: string;
  firstName: string;
  lastName: string;
  handle: string;
  college: HauCollege;
  avatarUrl: string;
}

export interface ChatAttachment {
  id: string;
  type: ChatAttachmentType;
  name: string;
  sizeLabel?: string;
  mimeLabel?: string;
  previewUrl?: string;
  sessionCard?: SessionDetailsCard;
  sharedPost?: SharedPostCard;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  sentAt: string;
  attachment?: ChatAttachment;
}

export interface ChatThread {
  id: string;
  participantName: string;
  participantHandle: string;
  participantCollege: HauCollege;
  participantAvatar: string;
  online: boolean;
  lastMessagePreview: string;
  lastActive: string;
  unreadCount: number;
  messages: ChatMessage[];
}

export interface CampusEvent {
  id: string;
  title: string;
  organizer: string;
  college: HauCollege;
  dateLabel: string;
  timeLabel: string;
  venue: string;
  description: string;
  goingCount: number;
  isGoing?: boolean;
  bannerGradient: string;
  tags: string[];
}

export interface StudentOrg {
  id: string;
  acronym: string;
  name: string;
  college: HauCollege;
  membersCount: number;
  description: string;
  focus: string;
  accentColor: string;
  joined?: boolean;
}

export interface ProfileReplyItem {
  id: string;
  postId: string;
  postAuthorName: string;
  postExcerpt: string;
  replyToHandle?: string;
  text: string;
  likes: number;
  createdAt: string;
}

export interface ProfilePhotoItem {
  id: string;
  targetId: string;
  source: "story" | "post";
  mediaUrl?: string;
  mediaType?: PostMediaType;
  gradient?: string;
  caption: string;
  campusSpot?: string;
  createdAt: string;
  visibility?: PostVisibility;
}

export interface ProfileConnectionSummary {
  email: string;
  firstName: string;
  lastName: string;
  handle: string;
  college: HauCollege;
  course: string;
  avatarUrl: string;
  isFollowing: boolean;
  followsYou: boolean;
}

export interface ProfileActivityPayload {
  profile: UserProfile;
  stats: {
    postsCount: number;
    followersCount: number;
    followingCount: number;
  };
  posts: FeedPost[];
  photos: ProfilePhotoItem[];
  reposts: FeedPost[];
  replies: ProfileReplyItem[];
  followers: ProfileConnectionSummary[];
  following: ProfileConnectionSummary[];
  suggestedStudents: ProfileConnectionSummary[];
}
