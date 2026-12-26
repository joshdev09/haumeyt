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
  clipStartSec?: number;
  clipDurationSec?: number;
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
  | "audio"
  | "session-card"
  | "shared-post";

export type UploadableChatAttachmentType =
  | "image"
  | "video"
  | "audio"
  | "document";

export interface SendMessageAttachmentInput {
  url: string;
  type: UploadableChatAttachmentType;
  name: string;
  sizeLabel?: string;
  durationSec?: number;
}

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
  durationSec?: number;
  sessionCard?: SessionDetailsCard;
  sharedPost?: SharedPostCard;
}

export interface ChatMessageReplyPreview {
  messageId: string;
  senderName: string;
  isMe: boolean;
  text: string;
  attachmentType?: ChatAttachmentType;
}

export interface ChatMessageReaction {
  emoji: string;
  userEmail: string;
  userName: string;
  isMe: boolean;
}

export interface ChatMessage {
  id: string;
  senderId: string;
  text: string;
  sentAt: string;
  attachment?: ChatAttachment;
  replyTo?: ChatMessageReplyPreview;
  reactions?: ChatMessageReaction[];
}

export interface ChatThread {
  id: string;
  participantEmail?: string;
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

export interface MessagingConnection {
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

export type CampusNoteTheme =
  | "classic"
  | "maroon"
  | "obsidian"
  | "emerald"
  | "ocean"
  | "violet"
  | "sunset"
  | "gold";

export interface CampusNoteItem {
  authorEmail: string;
  authorName: string;
  firstName: string;
  handle: string;
  college: HauCollege;
  avatarUrl: string;
  body: string;
  theme: CampusNoteTheme;
  updatedAt: string;
  expiresAt: string;
  isMine: boolean;
}

export interface MessagingInboxPayload {
  threads: ChatThread[];
  connections: MessagingConnection[];
  notes: CampusNoteItem[];
  myNote: string;
  myNoteTheme: CampusNoteTheme;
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

export interface ProfileSearchResult {
  email: string;
  firstName: string;
  lastName: string;
  handle: string;
  college: HauCollege;
  course: string;
  avatarUrl: string;
  bio: string;
  verifiedHau: boolean;
  isFollowing: boolean;
  followsYou: boolean;
  isMe: boolean;
}

export interface PublicProfilePayload {
  profile: UserProfile;
  isOwnProfile: boolean;
  isFollowing: boolean;
  followsYou: boolean;
  stats: {
    postsCount: number;
    followersCount: number;
    followingCount: number;
  };
  posts: FeedPost[];
  photos: ProfilePhotoItem[];
  reposts: FeedPost[];
  replies: ProfileReplyItem[];
  musicMatchPercent: number | null;
}

export type NotificationType =
  | "post_like"
  | "post_reply"
  | "reply_like"
  | "post_repost"
  | "story_react"
  | "follow"
  | "tap_id";

export type NotificationTimeBucket = "New" | "Today" | "This Week" | "Earlier";

export type NotificationFilter = "all" | "likes" | "replies" | "follows";

export interface NotificationActor {
  email: string;
  name: string;
  handle: string;
  avatarUrl: string;
  college?: HauCollege;
}

export interface RawNotificationRecord {
  id: string;
  recipientEmail: string;
  actorEmail: string;
  type: NotificationType;
  entityId?: string | null;
  replyId?: string | null;
  snippet?: string | null;
  mediaThumbUrl?: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface GroupedNotificationItem {
  id: string;
  notificationIds: string[];
  type: NotificationType;
  actors: NotificationActor[];
  actorCount: number;
  entityId?: string;
  replyId?: string;
  snippet?: string;
  mediaThumbUrl?: string;
  isRead: boolean;
  createdAt: string;
  relativeTime: string;
  bucket: NotificationTimeBucket;
  score: number;
  href: string;
  isFollowingActor?: boolean;
}

export interface NotificationsApiResponse {
  ok: boolean;
  unreadCount: number;
  totalCount: number;
  items: GroupedNotificationItem[];
  error?: string;
}
