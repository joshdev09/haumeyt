export type HauCollege =
  | "SEA"
  | "SOC"
  | "SNAMS"
  | "CCJEF"
  | "SHTM"
  | "SBA"
  | "BED";

export type MusicProvider = "spotify" | "apple";

export type MusicCardAccentTheme =
  | "auto"
  | "crimson"
  | "emerald"
  | "violet"
  | "amber"
  | "sky";

export interface UserMusicCardTrack {
  id: string;
  title: string;
  artist: string;
  duration: string;
  albumColor: string;
  artworkUrl?: string;
  previewUrl?: string;
  genre?: string;
  spotifyUrl?: string;
  clipStartSec?: number;
  clipDurationSec?: number;
}

export interface UserMusicCard {
  listeningAura: string;
  topTrack: UserMusicCardTrack;
  favoriteTracks: UserMusicCardTrack[];
  vibeTags: string[];
  accentTheme: MusicCardAccentTheme;
  lastfmUsername?: string;
  topArtists?: string[];
  updatedAt?: string;
}

export interface UserProfile {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  handle: string;
  age: number;
  course: string;
  college: HauCollege;
  avatarUrl: string;
  bio: string;
  interests: string[];
  connectedMusicProviders: MusicProvider[];
  topTracks: string[];
  musicCard?: UserMusicCard | null;
  verifiedHau: boolean;
  rfidTagId?: string;
  createdAt: string;
}

export type AuthMethod = "email-otp";

export interface AuthSession {
  email: string;
  verified: boolean;
  authenticatorCode: string;
  loggedInAt: string;
  method?: AuthMethod;
  name?: string;
}

export interface OnboardingDraft {
  firstName: string;
  lastName: string;
  age: string;
  course: string;
  college: HauCollege;
  avatarUrl: string;
  interests: string[];
}

export interface TapIdStudent {
  id: string;
  email?: string;
  isOwnProfile?: boolean;
  rfidCode: string;
  firstName: string;
  lastName: string;
  handle: string;
  course: string;
  college: HauCollege;
  yearLevel: string;
  avatarUrl: string;
  bio: string;
  interests: string[];
  musicMatchPercent: number;
  musicProvider: MusicProvider;
  sharedArtists: string[];
  sharedTrack: string;
  campusSpot: string;
  verifiedHau: boolean;
}
