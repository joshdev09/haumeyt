import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  buildDefaultMusicCard,
  computeMusicTwinCompatibility,
  isMusicCardSetupComplete,
} from "@/lib/musicCard";
import { groupAndRankNotifications } from "@/lib/notifications";
import {
  extractPostHashtags,
  formatEmailToHandle,
  formatRelativeTime,
} from "@/lib/utils";
import type {
  CampusEvent,
  CampusNoteItem,
  CampusNoteTheme,
  ChatAttachment,
  ChatAttachmentType,
  ChatMessage,
  ChatMessageReaction,
  ChatMessageReplyPreview,
  ChatThread,
  FeedPost,
  FreedomWallCategory,
  GroupedNotificationItem,
  HauCollege,
  MessagingConnection,
  MessagingInboxPayload,
  MusicProvider,
  MusicTwinProfile,
  NotificationActor,
  NotificationType,
  PostKind,
  PostMediaType,
  PostReply,
  PostVisibility,
  ProfileActivityPayload,
  ProfileConnectionSummary,
  ProfilePhotoItem,
  ProfileReplyItem,
  ProfileSearchResult,
  PublicProfilePayload,
  RawNotificationRecord,
  SendMessageAttachmentInput,
  ShareRecipient,
  StoryItem,
  StudentOrg,
  TapIdStudent,
  UploadableChatAttachmentType,
  UserMusicCard,
  UserProfile,
} from "@/types";

export const DEMO_USER_PROFILE: UserProfile = {
  id: "user-joshua",
  email: "hauemail@student.hau.edu.ph",
  firstName: "Joshua",
  lastName: "Halili",
  handle: "@hauemail",
  age: 20,
  course: "BS Computer Science",
  college: "SOC",
  avatarUrl: "/images/accountant.svg",
  bio: "SOC sophomore • Iced matcha & late night builds at SJH",
  interests: ["Basketball", "Matcha", "Gym", "OPM Indie", "Coding"],
  connectedMusicProviders: ["spotify"],
  topTracks: ["Palagi - TJ Monterde", "Uhaw - Dilaw", "Espresso - Sabrina Carpenter"],
  verifiedHau: true,
  rfidTagId: "HAU-2026-0418",
  createdAt: "2026-12-18T08:00:00.000Z",
};

export const SEED_STORIES: StoryItem[] = [
  {
    id: "st-1",
    authorId: "stu-1",
    authorName: "Kyla Santos",
    handle: "@kylasantos",
    college: "SNAMS",
    avatarUrl: "/images/mabait.svg",
    mediaGradient: "from-emerald-700 via-teal-600 to-lime-500",
    caption: "After duty iced matcha run before 4PM microbio lab",
    campusSpot: "Main Cafeteria",
    postedAt: "14m ago",
    seen: false,
  },
  {
    id: "st-2",
    authorId: "stu-2",
    authorName: "Marco Reyes",
    handle: "@marcoreyes",
    college: "SEA",
    avatarUrl: "/images/sabog.svg",
    mediaGradient: "from-amber-700 via-orange-600 to-rose-500",
    caption: "Pickup 5v5 at the Covered Court, pull up!",
    campusSpot: "Covered Court",
    postedAt: "32m ago",
    seen: false,
  },
  {
    id: "st-3",
    authorId: "stu-3",
    authorName: "Bea Mendoza",
    handle: "@beamendoza",
    college: "SOC",
    avatarUrl: "/images/chinita_naka_glasses.svg",
    mediaGradient: "from-indigo-900 via-violet-700 to-fuchsia-600",
    caption: "Anyone else debugging React at GGN Ground Floor right now?",
    campusSpot: "GGN Ground Floor",
    postedAt: "1h ago",
    seen: false,
  },
  {
    id: "st-4",
    authorId: "stu-4",
    authorName: "Liam Cruz",
    handle: "@liamcruz",
    college: "SBA",
    avatarUrl: "/images/stanna.svg",
    mediaGradient: "from-rose-950 via-red-800 to-amber-600",
    caption: "Obligatory sunset shot by HAU Chapel Plaza after midterms.",
    campusSpot: "HAU Chapel Plaza",
    postedAt: "2h ago",
    seen: true,
  },
  {
    id: "st-5",
    authorId: "stu-5",
    authorName: "Trixie Villanueva",
    handle: "@trixiev",
    college: "SHTM",
    avatarUrl: "/images/Stranner.svg",
    mediaGradient: "from-pink-700 via-rose-500 to-orange-400",
    caption: "Culinary expo prep starts tomorrow morning!",
    campusSpot: "PGN Building Lobby",
    postedAt: "3h ago",
    seen: true,
  },
  {
    id: "st-6",
    authorId: "stu-6",
    authorName: "Danica Cruz",
    handle: "@danicacruz",
    college: "CCJEF",
    avatarUrl: "/images/accountant.svg",
    mediaGradient: "from-indigo-950 via-slate-800 to-blue-700",
    caption: "Morning forensics lab walkthrough with the squad.",
    campusSpot: "PGN Building Lobby",
    postedAt: "4h ago",
    seen: false,
  },
  {
    id: "st-7",
    authorId: "stu-7",
    authorName: "Paolo Tan",
    handle: "@paolotan",
    college: "BED",
    avatarUrl: "/images/sabog.svg",
    mediaGradient: "from-violet-800 via-purple-700 to-fuchsia-600",
    caption: "Acoustic rehearsal at the courtyard before dismissal.",
    campusSpot: "Plaza of Martyrs",
    postedAt: "5h ago",
    seen: false,
  },
  {
    id: "st-8",
    authorId: "stu-8",
    authorName: "Miggy Santos",
    handle: "@miggy.santos",
    college: "SOC",
    avatarUrl: "/images/chinita_naka_glasses.svg",
    mediaGradient: "from-zinc-900 via-indigo-900 to-sky-700",
    caption: "Cold aircon + iced coffee = productive library sprint.",
    campusSpot: "University Library",
    postedAt: "6h ago",
    seen: true,
  },
];

export const SEED_POSTS: FeedPost[] = [
  {
    id: "post-1",
    kind: "feed",
    category: "lifestyle",
    authorName: "Bea Mendoza",
    authorHandle: "@beamendoza",
    authorCollege: "SOC",
    authorAvatar: "/images/chinita_naka_glasses.svg",
    content:
      "Tapped IDs with two new friends at GGN Ground Floor and found out we literally have a 94% Music Twin match on Spotify. OPM Indie supremacy is real.",
    campusSpot: "GGN Ground Floor",
    moodTag: "Music Twin",
    likes: 84,
    reposts: 12,
    replies: [
      {
        id: "rep-1",
        authorName: "Kyla Santos",
        handle: "@kylasantos",
        avatarUrl: "/images/mabait.svg",
        text: "Drop the playlist! Need new study tracks for tonight.",
        likes: 4,
        likedByMe: false,
        createdAt: "18m ago",
      },
    ],
    createdAt: "25m ago",
  },
  {
    id: "post-2",
    kind: "freedom-wall",
    category: "confession",
    isAnonymous: true,
    authorName: "Anonymous Angelite",
    authorHandle: "@anon-snams",
    authorCollege: "SNAMS",
    authorAvatar: "/images/mabait.svg",
    content:
      "To the guy in PGN wearing the maroon hoodie holding two matcha lattes: you held the elevator for our whole clinical group even when you were clearly rushing for 7:30 AM class. Hope you aced your quiz today.",
    campusSpot: "PGN Building Lobby",
    moodTag: "Confession",
    likes: 219,
    reposts: 34,
    replies: [
      {
        id: "rep-2",
        authorName: "Marco Reyes",
        handle: "@marcoreyes",
        avatarUrl: "/images/sabog.svg",
        text: "Wholesome PGN elevator lore continues.",
        likes: 2,
        likedByMe: false,
        createdAt: "40m ago",
      },
    ],
    createdAt: "1h ago",
  },
  {
    id: "post-3",
    kind: "snap",
    category: "lifestyle",
    authorName: "Marco Reyes",
    authorHandle: "@marcoreyes",
    authorCollege: "SEA",
    authorAvatar: "/images/sabog.svg",
    content:
      "Golden hour hits different from the 4th floor drafting studio. Taking a 15-minute breather before plates due at midnight.",
    imageGradient: "from-amber-600 via-rose-700 to-slate-900",
    imageLabel: "SEA Drafting Studio • 5:42 PM",
    campusSpot: "SJH Study Hall",
    moodTag: "Campus Snap",
    likes: 142,
    reposts: 9,
    replies: [],
    createdAt: "2h ago",
  },
  {
    id: "post-4",
    kind: "freedom-wall",
    category: "rant",
    isAnonymous: true,
    authorName: "Anonymous Angelite",
    authorHandle: "@anon-sea",
    authorCollege: "SEA",
    authorAvatar: "/images/accountant.svg",
    content:
      "Walked across campus at 1:00 PM in full Pampanga heat and immediately unlocked 'basang kilikili' status before reaching the library aircon. Respect to everyone surviving afternoon classes.",
    campusSpot: "University Library",
    moodTag: "Rant",
    likes: 348,
    reposts: 76,
    replies: [
      {
        id: "rep-3",
        authorName: "Liam Cruz",
        handle: "@liamcruz",
        avatarUrl: "/images/stanna.svg",
        text: "Library 3rd floor cold air saves lives every single afternoon.",
        likes: 6,
        likedByMe: false,
        createdAt: "2h ago",
      },
    ],
    createdAt: "3h ago",
  },
  {
    id: "post-5",
    kind: "freedom-wall",
    category: "insight",
    isAnonymous: false,
    authorName: "Liam Cruz",
    authorHandle: "@liamcruz",
    authorCollege: "SBA",
    authorAvatar: "/images/stanna.svg",
    content:
      "PSA for freshmen: always use Share Session Details when meeting someone new from online for study sessions or org pickups. Takes 2 seconds and keeps everyone chill.",
    campusSpot: "HAU Chapel Plaza",
    moodTag: "Campus Tip",
    likes: 165,
    reposts: 41,
    replies: [],
    createdAt: "5h ago",
  },
];

export const SEED_TAP_STUDENTS: TapIdStudent[] = [
  {
    id: "tap-1",
    rfidCode: "HAU-RFID-8821",
    firstName: "Kyla",
    lastName: "Santos",
    handle: "@kylasantos",
    course: "BS Nursing",
    college: "SNAMS",
    yearLevel: "3rd Year",
    avatarUrl: "/images/mabait.svg",
    bio: "Matcha enthusiast, clinical duty survivor & weekend hiker.",
    interests: ["Matcha", "Nursing", "Outdoors", "OPM Indie"],
    musicMatchPercent: 93,
    musicProvider: "spotify",
    sharedArtists: ["TJ Monterde", "Ben&Ben", "Laufey"],
    sharedTrack: "Palagi by TJ Monterde",
    campusSpot: "PGN Building Lobby",
    verifiedHau: true,
  },
  {
    id: "tap-2",
    rfidCode: "HAU-RFID-3409",
    firstName: "Bea",
    lastName: "Mendoza",
    handle: "@beamendoza",
    course: "BS Computer Science",
    college: "SOC",
    yearLevel: "2nd Year",
    avatarUrl: "/images/chinita_naka_glasses.svg",
    bio: "Full stack builder, late night Valorant & chill playlist curator.",
    interests: ["Coding", "Valorant", "Iced Coffee", "Late Night Sturdy"],
    musicMatchPercent: 96,
    musicProvider: "spotify",
    sharedArtists: ["Dilaw", "NIKI", "Wave to Earth"],
    sharedTrack: "Uhaw by Dilaw",
    campusSpot: "GGN Ground Floor",
    verifiedHau: true,
  },
  {
    id: "tap-3",
    rfidCode: "HAU-RFID-5174",
    firstName: "Marco",
    lastName: "Reyes",
    handle: "@marcoreyes",
    course: "BS Architecture",
    college: "SEA",
    yearLevel: "4th Year",
    avatarUrl: "/images/sabog.svg",
    bio: "Covered court hoop sessions & 2AM model-making.",
    interests: ["Basketball", "Gym", "Biceps", "Street Food"],
    musicMatchPercent: 84,
    musicProvider: "apple",
    sharedArtists: ["Kendrick Lamar", "Frank Ocean", "Al James"],
    sharedTrack: "Nights by Frank Ocean",
    campusSpot: "Covered Court",
    verifiedHau: true,
  },
];

export const SEED_MUSIC_TWINS: MusicTwinProfile[] = [
  {
    id: "mt-1",
    name: "Bea Mendoza",
    handle: "@beamendoza",
    college: "SOC",
    course: "BS Computer Science",
    avatarUrl: "/images/chinita_naka_glasses.svg",
    provider: "spotify",
    matchPercent: 96,
    listeningAura: "Midnight Lo-Fi & OPM Indie",
    vibeTags: ["OPM Indie", "Dream Pop", "Coding Beats"],
    topTrack: {
      id: "trk-1",
      title: "Uhaw (Tayong Lahat)",
      artist: "Dilaw",
      albumColor: "from-indigo-600 to-purple-700",
      duration: "4:01",
    },
    sharedTracks: [
      {
        id: "trk-1b",
        title: "Seasons",
        artist: "wave to earth",
        albumColor: "from-slate-700 to-indigo-800",
        duration: "4:16",
      },
      {
        id: "trk-1c",
        title: "Backburner",
        artist: "NIKI",
        albumColor: "from-rose-700 to-amber-700",
        duration: "3:56",
      },
    ],
    rfidCode: "HAU-RFID-3409",
    connected: false,
  },
  {
    id: "mt-2",
    name: "Kyla Santos",
    handle: "@kylasantos",
    college: "SNAMS",
    course: "BS Nursing",
    avatarUrl: "/images/mabait.svg",
    provider: "spotify",
    matchPercent: 93,
    listeningAura: "Soft Matcha Acoustic",
    vibeTags: ["Acoustic", "Jazz Pop", "Study Calm"],
    topTrack: {
      id: "trk-2",
      title: "Palagi",
      artist: "TJ Monterde",
      albumColor: "from-emerald-600 to-teal-700",
      duration: "3:38",
    },
    sharedTracks: [
      {
        id: "trk-2b",
        title: "From The Start",
        artist: "Laufey",
        albumColor: "from-amber-600 to-emerald-700",
        duration: "2:49",
      },
    ],
    rfidCode: "HAU-RFID-8821",
    connected: true,
  },
  {
    id: "mt-3",
    name: "Marco Reyes",
    handle: "@marcoreyes",
    college: "SEA",
    course: "BS Architecture",
    avatarUrl: "/images/sabog.svg",
    provider: "apple",
    matchPercent: 87,
    listeningAura: "Late Night R&B & Courtside Bounce",
    vibeTags: ["R&B", "Pinoy Hip-Hop", "Gym PR"],
    topTrack: {
      id: "trk-3",
      title: "Nights",
      artist: "Frank Ocean",
      albumColor: "from-orange-600 to-rose-700",
      duration: "5:07",
    },
    sharedTracks: [
      {
        id: "trk-3b",
        title: "Pa-Umaga",
        artist: "Al James",
        albumColor: "from-zinc-800 to-orange-700",
        duration: "3:22",
      },
    ],
    rfidCode: "HAU-RFID-5174",
    connected: false,
  },
  {
    id: "mt-4",
    name: "Trixie Villanueva",
    handle: "@trixiev",
    college: "SHTM",
    course: "BS Hospitality Management",
    avatarUrl: "/images/Stranner.svg",
    provider: "apple",
    matchPercent: 82,
    listeningAura: "Golden Hour Pop & K-R&B",
    vibeTags: ["K-Pop", "Synth Pop", "Roadtrip"],
    topTrack: {
      id: "trk-4",
      title: "Espresso",
      artist: "Sabrina Carpenter",
      albumColor: "from-pink-600 to-fuchsia-700",
      duration: "2:55",
    },
    sharedTracks: [
      {
        id: "trk-4b",
        title: "Supernatural",
        artist: "NewJeans",
        albumColor: "from-blue-600 to-pink-600",
        duration: "3:11",
      },
    ],
    rfidCode: "HAU-RFID-9910",
    connected: false,
  },
];

export const SEED_CHAT_THREADS: ChatThread[] = [
  {
    id: "chat-1",
    participantName: "Bea Mendoza",
    participantHandle: "@beamendoza",
    participantCollege: "SOC",
    participantAvatar: "/images/chinita_naka_glasses.svg",
    online: true,
    lastMessagePreview: "Uploaded the Data Structures reviewer PDF!",
    lastActive: "2m ago",
    unreadCount: 2,
    messages: [
      {
        id: "m-1",
        senderId: "them",
        text: "Hey! Nice tapping IDs earlier at GGN. Here's the reviewer for tomorrow's quiz.",
        sentAt: "4:12 PM",
      },
      {
        id: "m-2",
        senderId: "them",
        text: "Let me know if you want to hop on a quick voice call to review trees & graphs.",
        sentAt: "4:13 PM",
        attachment: {
          id: "att-1",
          type: "document",
          name: "SOC_Data_Structures_Reviewer.pdf",
          sizeLabel: "2.4 MB",
          mimeLabel: "PDF Document",
        },
      },
    ],
  },
  {
    id: "chat-2",
    participantName: "Kyla Santos",
    participantHandle: "@kylasantos",
    participantCollege: "SNAMS",
    participantAvatar: "/images/mabait.svg",
    online: true,
    lastMessagePreview: "Matcha meetup at Main Cafeteria at 5:30?",
    lastActive: "19m ago",
    unreadCount: 0,
    messages: [
      {
        id: "m-3",
        senderId: "me",
        text: "Yo our Music Twin score was 93%?!",
        sentAt: "3:45 PM",
      },
      {
        id: "m-4",
        senderId: "them",
        text: "Matcha meetup at Main Cafeteria at 5:30? Send me a Session Card if you're heading over!",
        sentAt: "3:51 PM",
      },
    ],
  },
  {
    id: "chat-3",
    participantName: "Marco Reyes",
    participantHandle: "@marcoreyes",
    participantCollege: "SEA",
    participantAvatar: "/images/sabog.svg",
    online: false,
    lastMessagePreview: "SEA_CAD_Floorplan_Final.docx",
    lastActive: "1h ago",
    unreadCount: 0,
    messages: [
      {
        id: "m-5",
        senderId: "them",
        text: "Bro check the org booth layout file before tonight's deadline.",
        sentAt: "2:20 PM",
        attachment: {
          id: "att-2",
          type: "document",
          name: "SEA_Booth_Schedule_2026.docx",
          sizeLabel: "840 KB",
          mimeLabel: "Word Document",
        },
      },
    ],
  },
];

export const SEED_CAMPUS_EVENTS: CampusEvent[] = [
  {
    id: "ev-1",
    title: "SOC HackNight & Music Twin Mixer",
    organizer: "CodeGeeks HAU",
    college: "SOC",
    dateLabel: "Dec 20, 2026",
    timeLabel: "5:00 PM to 9:00 PM",
    venue: "GGN Ground Floor Atrium",
    description:
      "Lightning demos, Tap ID icebreakers, and live Music Twin matching with free iced coffee for verified Angelites.",
    goingCount: 148,
    isGoing: false,
    bannerGradient: "from-blue-900 via-indigo-800 to-violet-700",
    tags: ["Tech", "Mixer", "Free Coffee"],
  },
  {
    id: "ev-2",
    title: "Angelites 3x3 Intramural Courtside Jam",
    organizer: "SEA Student Council",
    college: "SEA",
    dateLabel: "Dec 21, 2026",
    timeLabel: "3:30 PM to 7:00 PM",
    venue: "HAU Covered Court",
    description:
      "Inter-college 3x3 basketball showcase plus acoustic sets and campus street food booths.",
    goingCount: 284,
    isGoing: true,
    bannerGradient: "from-amber-800 via-orange-700 to-red-800",
    tags: ["Basketball", "Sports", "Open Court"],
  },
  {
    id: "ev-3",
    title: "SNAMS Wellness & Matcha Pop-Up",
    organizer: "Nursing Student Alliance",
    college: "SNAMS",
    dateLabel: "Dec 22, 2026",
    timeLabel: "10:00 AM to 4:00 PM",
    venue: "PGN Building Lobby",
    description:
      "Free blood pressure checks, mental health decompression corner, and student-crafted ceremonial matcha.",
    goingCount: 192,
    isGoing: false,
    bannerGradient: "from-emerald-800 via-teal-700 to-green-600",
    tags: ["Wellness", "Matcha", "Community"],
  },
  {
    id: "ev-4",
    title: "SBA Founders Pitch & Thrift Fair",
    organizer: "Junior Philippine Institute of Accountants",
    college: "SBA",
    dateLabel: "Dec 23, 2026",
    timeLabel: "1:00 PM to 6:00 PM",
    venue: "HAU Chapel Plaza",
    description:
      "Student-owned brands, curated thrift racks, and 3-minute startup pitches.",
    goingCount: 215,
    isGoing: false,
    bannerGradient: "from-rose-900 via-red-800 to-amber-700",
    tags: ["Business", "Thrift", "Fair"],
  },
  {
    id: "ev-5",
    title: "Forensics & Criminology Crime Lab Open House",
    organizer: "CCJEF Forensics Society",
    college: "CCJEF",
    dateLabel: "Jan 8, 2027",
    timeLabel: "9:00 AM to 3:00 PM",
    venue: "CCJEF Mock Investigation Wing",
    description:
      "Hands-on fingerprint dusting demo, mock crime scene walkthrough, and org recruitment.",
    goingCount: 112,
    isGoing: false,
    bannerGradient: "from-indigo-950 via-slate-800 to-indigo-700",
    tags: ["Forensics", "Workshop"],
  },
  {
    id: "ev-6",
    title: "SHTM Global Flavors Tasting Night",
    organizer: "HAU Culinary Guild",
    college: "SHTM",
    dateLabel: "Jan 10, 2027",
    timeLabel: "4:00 PM to 8:00 PM",
    venue: "SHTM Training Kitchens",
    description:
      "Kapampangan fusion tasting stations curated by SHTM hospitality & culinary seniors.",
    goingCount: 263,
    isGoing: false,
    bannerGradient: "from-pink-800 via-rose-600 to-orange-500",
    tags: ["Food", "Culinary", "Showcase"],
  },
  {
    id: "ev-7",
    title: "BED Senior High Acoustic & Art Courtyard",
    organizer: "HAU BED Student Government",
    college: "BED",
    dateLabel: "Jan 12, 2027",
    timeLabel: "2:00 PM to 5:30 PM",
    venue: "Plaza of Martyrs",
    description:
      "Open mic, zine swap, and senior high org fair welcoming incoming Angelites.",
    goingCount: 174,
    isGoing: false,
    bannerGradient: "from-violet-800 via-purple-700 to-fuchsia-600",
    tags: ["Music", "Arts", "SHS"],
  },
];

export const SEED_STUDENT_ORGS: StudentOrg[] = [
  {
    id: "org-sea",
    acronym: "SEA-CSC",
    name: "Engineering & Architecture Guild",
    college: "SEA",
    membersCount: 640,
    description: "Design reviews, CAD bootcamps, and intramural basketball leagues.",
    focus: "Engineering, Architecture & Design",
    accentColor: "#B45309",
    joined: false,
  },
  {
    id: "org-soc",
    acronym: "CodeGeeks",
    name: "HAU Society of Computing Innovators",
    college: "SOC",
    membersCount: 520,
    description: "Weekly build nights, hackathon squads, AI study groups, and esports.",
    focus: "Software, AI & Cybersecurity",
    accentColor: "#2563EB",
    joined: true,
  },
  {
    id: "org-snams",
    acronym: "SNAMS-Care",
    name: "Allied Health & Nursing Circle",
    college: "SNAMS",
    membersCount: 710,
    description: "Clinical skills mentoring, medical missions, and wellness outreach.",
    focus: "Nursing, MedTech & Public Health",
    accentColor: "#059669",
    joined: false,
  },
  {
    id: "org-ccjef",
    acronym: "CSI-HAU",
    name: "Criminal Justice & Forensics Society",
    college: "CCJEF",
    membersCount: 380,
    description: "Forensic workshops, defense seminars, and campus safety initiatives.",
    focus: "Criminology & Forensic Science",
    accentColor: "#4338CA",
    joined: false,
  },
  {
    id: "org-shtm",
    acronym: "Chefs & Voyagers",
    name: "Hospitality & Tourism Ambassadors",
    college: "SHTM",
    membersCount: 455,
    description: "Culinary pop-ups, events management, and cultural heritage tours.",
    focus: "Culinary, Events & Tourism",
    accentColor: "#DB2777",
    joined: false,
  },
  {
    id: "org-sba",
    acronym: "JPIA-HAU",
    name: "Accountancy & Founders Collective",
    college: "SBA",
    membersCount: 690,
    description: "CPA review circles, student venture incubators, and finance summits.",
    focus: "Accountancy, Finance & Startups",
    accentColor: "#7B1113",
    joined: false,
  },
  {
    id: "org-bed",
    acronym: "BED-Voice",
    name: "Basic Education Creatives & Council",
    college: "BED",
    membersCount: 830,
    description: "Senior high leadership, campus journalism, debates, and acoustic clubs.",
    focus: "Leadership, Arts & SHS Community",
    accentColor: "#7C3AED",
    joined: false,
  },
];

// In-memory store for API Route Handlers during runtime
const runtimePosts: FeedPost[] = [...SEED_POSTS];

export function getAllPosts(): FeedPost[] {
  return runtimePosts;
}

export function addPost(post: FeedPost): FeedPost {
  runtimePosts.unshift(post);
  return post;
}

// ============================================================================
// Supabase Server-Side Postgres Client & Live Persistence Layer
// ============================================================================

const globalForSupabase = globalThis as unknown as {
  __haumeytSupabaseAdmin?: SupabaseClient;
  __haumeytProfilesFallback?: Map<string, UserProfile>;
  __haumeytLikesFallback?: Map<string, Set<string>>;
  __haumeytRepostsFallback?: Map<string, Set<string>>;
  __haumeytBookmarksFallback?: Map<string, Set<string>>;
  __haumeytStoriesFallback?: StoryItem[];
  __haumeytStoryReactionsFallback?: Map<string, number>;
  __haumeytReplyLikesFallback?: Map<string, Set<string>>;
  __haumeytFollowsFallback?: Map<string, Set<string>>;
  __haumeytDirectMessagesFallback?: FallbackDirectMessage[];
  __haumeytCampusNotesFallback?: Map<string, CampusNoteRow>;
  __haumeytNotificationsFallback?: RawNotificationRecord[];
};

interface FallbackDirectMessage {
  id: string;
  senderEmail: string;
  recipientEmail: string;
  body: string;
  sharedPostId: string | null;
  replyToMessageId?: string | null;
  attachmentUrl?: string | null;
  attachmentType?: UploadableChatAttachmentType | null;
  attachmentName?: string | null;
  attachmentSize?: string | null;
  attachmentDurationSec?: number | null;
  createdAt: string;
}

const fallbackDirectMessageReactions = new Map<string, Map<string, string>>();

const fallbackProfiles =
  globalForSupabase.__haumeytProfilesFallback ?? new Map<string, UserProfile>();
if (!globalForSupabase.__haumeytProfilesFallback) {
  globalForSupabase.__haumeytProfilesFallback = fallbackProfiles;
}

const fallbackLikes =
  globalForSupabase.__haumeytLikesFallback ?? new Map<string, Set<string>>();
if (!globalForSupabase.__haumeytLikesFallback) {
  globalForSupabase.__haumeytLikesFallback = fallbackLikes;
}

const fallbackReposts =
  globalForSupabase.__haumeytRepostsFallback ?? new Map<string, Set<string>>();
if (!globalForSupabase.__haumeytRepostsFallback) {
  globalForSupabase.__haumeytRepostsFallback = fallbackReposts;
}

const fallbackBookmarks =
  globalForSupabase.__haumeytBookmarksFallback ?? new Map<string, Set<string>>();
if (!globalForSupabase.__haumeytBookmarksFallback) {
  globalForSupabase.__haumeytBookmarksFallback = fallbackBookmarks;
}

const fallbackPostAuthors = new Map<string, string>();

const fallbackStories =
  globalForSupabase.__haumeytStoriesFallback ?? [...SEED_STORIES];
if (!globalForSupabase.__haumeytStoriesFallback) {
  globalForSupabase.__haumeytStoriesFallback = fallbackStories;
}

const fallbackStoryReactions =
  globalForSupabase.__haumeytStoryReactionsFallback ??
  new Map<string, number>();
if (!globalForSupabase.__haumeytStoryReactionsFallback) {
  globalForSupabase.__haumeytStoryReactionsFallback = fallbackStoryReactions;
}

const fallbackReplyLikes =
  globalForSupabase.__haumeytReplyLikesFallback ??
  new Map<string, Set<string>>();
if (!globalForSupabase.__haumeytReplyLikesFallback) {
  globalForSupabase.__haumeytReplyLikesFallback = fallbackReplyLikes;
}

const fallbackFollows =
  globalForSupabase.__haumeytFollowsFallback ??
  new Map<string, Set<string>>();
if (!globalForSupabase.__haumeytFollowsFallback) {
  globalForSupabase.__haumeytFollowsFallback = fallbackFollows;
}

const fallbackDirectMessages =
  globalForSupabase.__haumeytDirectMessagesFallback ?? [];
if (!globalForSupabase.__haumeytDirectMessagesFallback) {
  globalForSupabase.__haumeytDirectMessagesFallback = fallbackDirectMessages;
}

interface DirectMessageRow {
  id: string;
  sender_email: string;
  recipient_email: string;
  body: string;
  shared_post_id: string | null;
  reply_to_message_id?: string | null;
  attachment_url?: string | null;
  attachment_type?: UploadableChatAttachmentType | null;
  attachment_name?: string | null;
  attachment_size?: string | null;
  attachment_duration_sec?: number | null;
  is_read?: boolean | null;
  created_at: string;
}

interface DirectMessageReactionRow {
  message_id: string;
  user_email: string;
  emoji: string;
  created_at: string;
}

interface CampusNoteRow {
  author_email: string;
  body: string;
  theme?: string | null;
  updated_at: string;
  expires_at: string;
}

const VALID_NOTE_THEMES = new Set<CampusNoteTheme>([
  "classic",
  "maroon",
  "obsidian",
  "emerald",
  "ocean",
  "violet",
  "sunset",
  "gold",
]);

function normalizeCampusNoteTheme(raw?: unknown): CampusNoteTheme {
  if (typeof raw === "string" && VALID_NOTE_THEMES.has(raw as CampusNoteTheme)) {
    return raw as CampusNoteTheme;
  }
  return "classic";
}

const fallbackCampusNotes =
  globalForSupabase.__haumeytCampusNotesFallback ??
  new Map<string, CampusNoteRow>();
if (!globalForSupabase.__haumeytCampusNotesFallback) {
  globalForSupabase.__haumeytCampusNotesFallback = fallbackCampusNotes;
}

// Seeded demo accounts remain active on the feed/stories, but are strictly
// excluded from the real Angelite messaging inbox, notes, and chat search.
const SEEDED_BOT_EMAILS = new Set<string>([
  "beamendoza@student.hau.edu.ph",
  "kylasantos@student.hau.edu.ph",
  "marcoreyes@student.hau.edu.ph",
  "liamcruz@student.hau.edu.ph",
  "trixiev@student.hau.edu.ph",
  "danicacruz@student.hau.edu.ph",
  "paolotan@student.hau.edu.ph",
  "miggysantos@student.hau.edu.ph",
]);

function isSeededBotEmail(email: string): boolean {
  return SEEDED_BOT_EMAILS.has(email.trim().toLowerCase());
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isSupabaseConfigured(): boolean {
  if (typeof window !== "undefined") return false;
  const url = process.env.SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && key);
}

export function getSupabaseAdmin(): SupabaseClient | null {
  if (typeof window !== "undefined") return null;
  const url = process.env.SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;

  if (!globalForSupabase.__haumeytSupabaseAdmin) {
    globalForSupabase.__haumeytSupabaseAdmin = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }
  return globalForSupabase.__haumeytSupabaseAdmin;
}

interface ProfileRow {
  id: string;
  email: string;
  first_name: string;
  last_name: string;
  handle: string;
  age: number;
  course: string;
  college: HauCollege;
  avatar_url: string;
  bio: string;
  interests: string[] | null;
  connected_music_providers: string[] | null;
  top_tracks: string[] | null;
  music_card?: UserMusicCard | null;
  verified_hau: boolean;
  rfid_tag_id: string | null;
  created_at: string;
}

interface PostRow {
  id: string;
  author_email: string;
  kind: PostKind;
  category: FreedomWallCategory;
  is_anonymous: boolean;
  content: string;
  campus_spot: string | null;
  mood_tag: string | null;
  hashtags: string[] | null;
  media_url: string | null;
  media_type: PostMediaType | null;
  image_gradient: string | null;
  image_label: string | null;
  visibility?: PostVisibility | null;
  seed_likes: number | null;
  seed_reposts: number | null;
  created_at: string;
}

interface ReplyRow {
  id: string;
  post_id: string;
  parent_reply_id: string | null;
  author_email: string;
  text: string;
  created_at: string;
}

interface StoryRow {
  id: string;
  author_email: string;
  media_gradient: string;
  media_url: string | null;
  caption: string;
  campus_spot: string;
  visibility?: PostVisibility | null;
  created_at: string;
  expires_at: string;
}

function mapProfileRow(row: ProfileRow): UserProfile {
  const providers = (row.connected_music_providers ?? []).filter(
    (p): p is MusicProvider => p === "spotify" || p === "apple"
  );
  return {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    handle: row.handle,
    age: row.age,
    course: row.course,
    college: row.college,
    avatarUrl: row.avatar_url,
    bio: row.bio ?? "",
    interests: row.interests ?? [],
    connectedMusicProviders: providers,
    topTracks: row.top_tracks ?? [],
    musicCard: row.music_card ?? undefined,
    verifiedHau: Boolean(row.verified_hau),
    rfidTagId: row.rfid_tag_id ?? undefined,
    createdAt: row.created_at,
  };
}

function buildDefaultProfile(
  email: string,
  fallback?: Partial<UserProfile>
): UserProfile {
  const normalized = email.trim().toLowerCase();
  const handle = fallback?.handle?.trim() || formatEmailToHandle(normalized);
  const local = normalized.split("@")[0] ?? "angelite";
  const firstFallback =
    fallback?.firstName?.trim() ||
    local.charAt(0).toUpperCase() + local.slice(1, 16);
  const lastFallback = fallback?.lastName?.trim() || "Angelite";

  return {
    id: fallback?.id ?? `user-${local}`,
    email: normalized,
    firstName: firstFallback,
    lastName: lastFallback,
    handle,
    age:
      typeof fallback?.age === "number" &&
      fallback.age >= 15 &&
      fallback.age <= 99
        ? fallback.age
        : 20,
    course: fallback?.course?.trim() || "BS Computer Science",
    college: fallback?.college ?? "SOC",
    avatarUrl: fallback?.avatarUrl?.trim() || "/images/accountant.svg",
    bio: fallback?.bio ?? "",
    interests: fallback?.interests ?? ["Campus Life"],
    connectedMusicProviders: fallback?.connectedMusicProviders ?? [],
    topTracks: fallback?.topTracks ?? [],
    musicCard: fallback?.musicCard,
    verifiedHau: true,
    rfidTagId: fallback?.rfidTagId ?? "HAU-2026-0418",
    createdAt: fallback?.createdAt ?? new Date().toISOString(),
  };
}

interface AuthorProfileRow {
  id?: string;
  email: string;
  first_name: string;
  last_name: string;
  handle: string;
  college: HauCollege;
  avatar_url: string;
}

const PROFILE_CACHE_TTL_MS = 60_000;
const knownProfileCache = new Map<
  string,
  { profile: UserProfile; cachedAt: number }
>();

function cacheProfile(profile: UserProfile): void {
  knownProfileCache.set(profile.email.trim().toLowerCase(), {
    profile,
    cachedAt: Date.now(),
  });
}

function getCachedProfile(email: string): UserProfile | null {
  const normalized = email.trim().toLowerCase();
  const entry = knownProfileCache.get(normalized);
  if (!entry) return null;
  if (Date.now() - entry.cachedAt > PROFILE_CACHE_TTL_MS) {
    knownProfileCache.delete(normalized);
    return null;
  }
  return entry.profile;
}

export async function getProfileByEmail(
  email: string
): Promise<UserProfile | null> {
  const normalized = email.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return fallbackProfiles.get(normalized) ?? null;
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("email", normalized)
    .maybeSingle<ProfileRow>();

  if (error) {
    throw new Error(`Failed to fetch profile: ${error.message}`);
  }
  if (!data) {
    knownProfileCache.delete(normalized);
    return null;
  }
  const mapped = mapProfileRow(data);
  cacheProfile(mapped);
  return mapped;
}

export async function upsertProfile(profile: UserProfile): Promise<UserProfile> {
  const normalized = profile.email.trim().toLowerCase();
  const clean: UserProfile = {
    ...profile,
    email: normalized,
    handle: profile.handle?.trim() || formatEmailToHandle(normalized),
    verifiedHau: true,
  };

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    fallbackProfiles.set(normalized, clean);
    cacheProfile(clean);
    return clean;
  }

  const { data, error } = await supabase
    .from("profiles")
    .upsert(
      {
        email: clean.email,
        first_name: clean.firstName,
        last_name: clean.lastName,
        handle: clean.handle,
        age: clean.age,
        course: clean.course,
        college: clean.college,
        avatar_url: clean.avatarUrl,
        bio: clean.bio,
        interests: clean.interests,
        connected_music_providers: clean.connectedMusicProviders,
        top_tracks: clean.topTracks,
        music_card: clean.musicCard ?? null,
        verified_hau: clean.verifiedHau,
        rfid_tag_id: clean.rfidTagId ?? null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "email" }
    )
    .select("*")
    .single<ProfileRow>();

  if (error || !data) {
    throw new Error(
      `Failed to save profile: ${error?.message ?? "No data returned"}`
    );
  }
  const mapped = mapProfileRow(data);
  cacheProfile(mapped);
  return mapped;
}

export async function ensureProfileExists(
  email: string,
  fallback?: Partial<UserProfile>
): Promise<UserProfile> {
  const existing = await getProfileByEmail(email);
  if (existing) return existing;
  return upsertProfile(buildDefaultProfile(email, fallback));
}

async function ensureProfileExistsFast(
  email: string,
  fallback?: Partial<UserProfile>
): Promise<UserProfile> {
  const cached = getCachedProfile(email);
  if (cached) return cached;
  return ensureProfileExists(email, fallback);
}

export async function listFeedPostsPage(
  viewerEmail?: string | null,
  options?: { limit?: number; before?: string | null }
): Promise<{ posts: FeedPost[]; nextCursor: string | null; hasMore: boolean }> {
  const normalizedViewer = viewerEmail?.trim().toLowerCase() ?? null;
  const pageSize = Math.max(1, Math.min(50, options?.limit ?? 20));
  const rawBefore = options?.before?.trim() ?? "";
  const validBefore =
    rawBefore && !Number.isNaN(Date.parse(rawBefore)) ? rawBefore : null;
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const visible = runtimePosts
      .filter((post) => {
        const vis: PostVisibility = post.visibility ?? "public";
        if (vis === "public") return true;
        const owner = fallbackPostAuthors.get(post.id);
        if (normalizedViewer && owner === normalizedViewer) return true;
        if (vis === "only_me") return false;
        if (!normalizedViewer || !owner) return false;
        return Boolean(fallbackFollows.get(owner)?.has(normalizedViewer));
      })
      .map((post) => {
        const likeSet = fallbackLikes.get(post.id);
        const repostSet = fallbackReposts.get(post.id);
        const bookmarkSet = fallbackBookmarks.get(post.id);
        return {
          ...post,
          visibility: post.visibility ?? "public",
          likes: post.likes + (likeSet?.size ?? 0),
          likedByMe: normalizedViewer
            ? Boolean(likeSet?.has(normalizedViewer))
            : Boolean(post.likedByMe),
          reposts: post.reposts + (repostSet?.size ?? 0),
          repostedByMe: normalizedViewer
            ? Boolean(repostSet?.has(normalizedViewer))
            : Boolean(post.repostedByMe),
          bookmarked: normalizedViewer
            ? Boolean(bookmarkSet?.has(normalizedViewer))
            : Boolean(post.bookmarked),
          authoredByMe: normalizedViewer
            ? fallbackPostAuthors.get(post.id) === normalizedViewer
            : false,
          replies: post.replies.map((reply) => {
            const replyLikeSet = fallbackReplyLikes.get(reply.id);
            return {
              ...reply,
              likes: (reply.likes ?? 0) + (replyLikeSet?.size ?? 0),
              likedByMe: normalizedViewer
                ? Boolean(replyLikeSet?.has(normalizedViewer))
                : Boolean(reply.likedByMe),
            };
          }),
        };
      });
    return {
      posts: visible.slice(0, pageSize),
      nextCursor: null,
      hasMore: false,
    };
  }

  let query = supabase
    .from("posts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(pageSize + 1);

  if (validBefore) {
    query = query.lt("created_at", validBefore);
  }

  const { data: fetchedRows, error: postsError } = await query.returns<PostRow[]>();

  if (postsError) {
    throw new Error(`Failed to fetch posts: ${postsError.message}`);
  }

  if (!fetchedRows || fetchedRows.length === 0) {
    return { posts: [], nextCursor: null, hasMore: false };
  }

  const hasMore = fetchedRows.length > pageSize;
  const rawPostRows = hasMore ? fetchedRows.slice(0, pageSize) : fetchedRows;
  const nextCursor = hasMore
    ? (rawPostRows[rawPostRows.length - 1]?.created_at ?? null)
    : null;

  // Enforce server-side post visibility ('public' | 'friends' | 'only_me').
  const friendsAuthorEmails = normalizedViewer
    ? Array.from(
        new Set(
          rawPostRows
            .filter(
              (row) =>
                (row.visibility ?? "public") === "friends" &&
                row.author_email.toLowerCase() !== normalizedViewer
            )
            .map((row) => row.author_email.toLowerCase())
        )
      )
    : [];

  const authorsWhoFollowViewer = new Set<string>();
  if (normalizedViewer && friendsAuthorEmails.length > 0) {
    const { data: followRows, error: followsError } = await supabase
      .from("profile_follows")
      .select("follower_email")
      .eq("following_email", normalizedViewer)
      .in("follower_email", friendsAuthorEmails)
      .returns<Array<{ follower_email: string }>>();

    if (!followsError && followRows) {
      followRows.forEach((f) =>
        authorsWhoFollowViewer.add(f.follower_email.toLowerCase())
      );
    }
  }

  const postRows = rawPostRows.filter((row) => {
    const vis: PostVisibility = row.visibility ?? "public";
    if (vis === "public") return true;
    const authorEmail = row.author_email.toLowerCase();
    if (normalizedViewer && authorEmail === normalizedViewer) return true;
    if (vis === "only_me") return false;
    return Boolean(
      normalizedViewer && authorsWhoFollowViewer.has(authorEmail)
    );
  });

  if (postRows.length === 0) {
    return { posts: [], nextCursor, hasMore };
  }

  const postIds = postRows.map((row) => row.id);

  const [likesRes, repostsRes, bookmarksRes, repliesRes] = await Promise.all([
    supabase
      .from("post_likes")
      .select("post_id, user_email")
      .in("post_id", postIds)
      .returns<Array<{ post_id: string; user_email: string }>>(),
    supabase
      .from("post_reposts")
      .select("post_id, user_email")
      .in("post_id", postIds)
      .returns<Array<{ post_id: string; user_email: string }>>(),
    normalizedViewer
      ? supabase
          .from("post_bookmarks")
          .select("post_id")
          .eq("user_email", normalizedViewer)
          .in("post_id", postIds)
          .returns<Array<{ post_id: string }>>()
      : Promise.resolve({
          data: [] as Array<{ post_id: string }>,
          error: null,
        }),
    supabase
      .from("post_replies")
      .select("*")
      .in("post_id", postIds)
      .order("created_at", { ascending: true })
      .returns<ReplyRow[]>(),
  ]);

  if (likesRes.error) {
    throw new Error(`Failed to load post likes: ${likesRes.error.message}`);
  }
  if (repostsRes.error) {
    throw new Error(`Failed to load post reposts: ${repostsRes.error.message}`);
  }
  if (bookmarksRes.error) {
    throw new Error(
      `Failed to load post bookmarks: ${bookmarksRes.error.message}`
    );
  }
  if (repliesRes.error) {
    throw new Error(`Failed to load post replies: ${repliesRes.error.message}`);
  }

  const replyRows = repliesRes.data ?? [];
  const replyIds = replyRows.map((r) => r.id);

  const emailSet = new Set<string>();
  postRows.forEach((p) => emailSet.add(p.author_email));
  replyRows.forEach((r) => emailSet.add(r.author_email));

  // Fetch narrowed author profiles and reply likes in parallel (saves 1 full RTT).
  const [profilesRes, replyLikesRes] = await Promise.all([
    emailSet.size > 0
      ? supabase
          .from("profiles")
          .select("email, first_name, last_name, handle, college, avatar_url")
          .in("email", Array.from(emailSet))
          .returns<AuthorProfileRow[]>()
      : Promise.resolve({ data: [] as AuthorProfileRow[], error: null }),
    replyIds.length > 0
      ? supabase
          .from("post_reply_likes")
          .select("reply_id, user_email")
          .in("reply_id", replyIds)
          .returns<Array<{ reply_id: string; user_email: string }>>()
      : Promise.resolve({
          data: [] as Array<{ reply_id: string; user_email: string }>,
          error: null,
        }),
  ]);

  if (profilesRes.error) {
    throw new Error(
      `Failed to load author profiles: ${profilesRes.error.message}`
    );
  }
  if (replyLikesRes.error) {
    throw new Error(
      `Failed to load comment likes: ${replyLikesRes.error.message}`
    );
  }

  const profileMap = new Map<string, AuthorProfileRow>();
  (profilesRes.data ?? []).forEach((prof) => {
    profileMap.set(prof.email, prof);
  });

  const likesByPost = new Map<string, Set<string>>();
  (likesRes.data ?? []).forEach((row) => {
    const set = likesByPost.get(row.post_id) ?? new Set<string>();
    set.add(row.user_email);
    likesByPost.set(row.post_id, set);
  });

  const repostsByPost = new Map<string, Set<string>>();
  (repostsRes.data ?? []).forEach((row) => {
    const set = repostsByPost.get(row.post_id) ?? new Set<string>();
    set.add(row.user_email);
    repostsByPost.set(row.post_id, set);
  });

  const bookmarkedPosts = new Set<string>(
    (bookmarksRes.data ?? []).map((row) => row.post_id)
  );

  const replyLikesByReply = new Map<string, Set<string>>();
  (replyLikesRes.data ?? []).forEach((row) => {
    const set = replyLikesByReply.get(row.reply_id) ?? new Set<string>();
    set.add(row.user_email);
    replyLikesByReply.set(row.reply_id, set);
  });

  const replyHandleById = new Map<string, string>();
  replyRows.forEach((row) => {
    const author = profileMap.get(row.author_email);
    replyHandleById.set(
      row.id,
      author?.handle ?? formatEmailToHandle(row.author_email)
    );
  });

  const repliesByPost = new Map<string, PostReply[]>();
  replyRows.forEach((row) => {
    const author = profileMap.get(row.author_email);
    const replyLikeSet = replyLikesByReply.get(row.id);
    const list = repliesByPost.get(row.post_id) ?? [];
    list.push({
      id: row.id,
      parentReplyId: row.parent_reply_id ?? undefined,
      replyToHandle: row.parent_reply_id
        ? replyHandleById.get(row.parent_reply_id)
        : undefined,
      authorName: author
        ? `${author.first_name} ${author.last_name}`
        : "Verified Angelite",
      handle: author?.handle ?? formatEmailToHandle(row.author_email),
      avatarUrl: author?.avatar_url ?? "/images/accountant.svg",
      text: row.text,
      likes: replyLikeSet?.size ?? 0,
      likedByMe: normalizedViewer
        ? Boolean(replyLikeSet?.has(normalizedViewer))
        : false,
      createdAt: formatRelativeTime(row.created_at),
    });
    repliesByPost.set(row.post_id, list);
  });

  const mappedPosts: FeedPost[] = postRows.map((row) => {
    const author = profileMap.get(row.author_email);
    const college: HauCollege = author?.college ?? "SOC";
    const isAnon = Boolean(row.is_anonymous);
    const likeSet = likesByPost.get(row.id);
    const repostSet = repostsByPost.get(row.id);

    return {
      id: row.id,
      kind: row.kind,
      category: row.category,
      isAnonymous: isAnon,
      authorName: isAnon
        ? "Anonymous Angelite"
        : author
          ? `${author.first_name} ${author.last_name}`
          : "Verified Angelite",
      authorHandle: isAnon
        ? `@anon-${college.toLowerCase()}`
        : author?.handle ?? formatEmailToHandle(row.author_email),
      authorCollege: college,
      authorAvatar: author?.avatar_url ?? "/images/accountant.svg",
      content: row.content,
      campusSpot: row.campus_spot ?? undefined,
      moodTag: row.mood_tag ?? undefined,
      hashtags:
        Array.isArray(row.hashtags) && row.hashtags.length > 0
          ? row.hashtags
          : undefined,
      mediaUrl: row.media_url ?? undefined,
      mediaType: row.media_type ?? undefined,
      imageGradient: row.image_gradient ?? undefined,
      imageLabel: row.image_label ?? undefined,
      likes: (row.seed_likes ?? 0) + (likeSet?.size ?? 0),
      likedByMe: normalizedViewer ? Boolean(likeSet?.has(normalizedViewer)) : false,
      reposts: (row.seed_reposts ?? 0) + (repostSet?.size ?? 0),
      repostedByMe: normalizedViewer
        ? Boolean(repostSet?.has(normalizedViewer))
        : false,
      bookmarked: bookmarkedPosts.has(row.id),
      authoredByMe: normalizedViewer
        ? row.author_email.toLowerCase() === normalizedViewer
        : false,
      visibility: row.visibility ?? "public",
      replies: repliesByPost.get(row.id) ?? [],
      createdAt: formatRelativeTime(row.created_at),
    };
  });

  return { posts: mappedPosts, nextCursor, hasMore };
}

export async function listFeedPosts(
  viewerEmail?: string | null
): Promise<FeedPost[]> {
  const page = await listFeedPostsPage(viewerEmail, { limit: 50 });
  return page.posts;
}

export async function getFeedPostById(
  postId: string,
  viewerEmail?: string | null
): Promise<
  | { status: "ok"; post: FeedPost }
  | { status: "not_found" }
  | { status: "forbidden" }
> {
  const normalizedViewer = viewerEmail?.trim().toLowerCase() ?? null;
  const supabase = getSupabaseAdmin();

  if (!supabase || !UUID_REGEX.test(postId)) {
    const found = runtimePosts.find((p) => p.id === postId);
    if (!found) {
      return { status: "not_found" };
    }
    const vis: PostVisibility = found.visibility ?? "public";
    const owner = fallbackPostAuthors.get(found.id);
    if (vis === "only_me" && (!normalizedViewer || owner !== normalizedViewer)) {
      return { status: "forbidden" };
    }
    if (
      vis === "friends" &&
      (!normalizedViewer ||
        (owner !== normalizedViewer &&
          (!owner || !fallbackFollows.get(owner)?.has(normalizedViewer))))
    ) {
      return { status: "forbidden" };
    }

    const likeSet = fallbackLikes.get(found.id);
    const repostSet = fallbackReposts.get(found.id);
    const bookmarkSet = fallbackBookmarks.get(found.id);
    return {
      status: "ok",
      post: {
        ...found,
        visibility: vis,
        likes: found.likes + (likeSet?.size ?? 0),
        likedByMe: normalizedViewer
          ? Boolean(likeSet?.has(normalizedViewer))
          : Boolean(found.likedByMe),
        reposts: found.reposts + (repostSet?.size ?? 0),
        repostedByMe: normalizedViewer
          ? Boolean(repostSet?.has(normalizedViewer))
          : Boolean(found.repostedByMe),
        bookmarked: normalizedViewer
          ? Boolean(bookmarkSet?.has(normalizedViewer))
          : Boolean(found.bookmarked),
        authoredByMe: normalizedViewer
          ? fallbackPostAuthors.get(found.id) === normalizedViewer
          : false,
        replies: found.replies.map((reply) => {
          const replyLikeSet = fallbackReplyLikes.get(reply.id);
          return {
            ...reply,
            likes: (reply.likes ?? 0) + (replyLikeSet?.size ?? 0),
            likedByMe: normalizedViewer
              ? Boolean(replyLikeSet?.has(normalizedViewer))
              : Boolean(reply.likedByMe),
          };
        }),
      },
    };
  }

  const { data: row, error: postError } = await supabase
    .from("posts")
    .select("*")
    .eq("id", postId)
    .maybeSingle<PostRow>();

  if (postError) {
    throw new Error(`Failed to fetch post: ${postError.message}`);
  }
  if (!row) {
    return { status: "not_found" };
  }

  const vis: PostVisibility = row.visibility ?? "public";
  const authorEmailLower = row.author_email.toLowerCase();
  if (vis === "only_me") {
    if (!normalizedViewer || authorEmailLower !== normalizedViewer) {
      return { status: "forbidden" };
    }
  } else if (vis === "friends" && authorEmailLower !== normalizedViewer) {
    if (!normalizedViewer) {
      return { status: "forbidden" };
    }
    const { data: followRow, error: followError } = await supabase
      .from("profile_follows")
      .select("follower_email")
      .eq("following_email", normalizedViewer)
      .eq("follower_email", authorEmailLower)
      .maybeSingle<{ follower_email: string }>();

    if (followError) {
      throw new Error(`Failed to verify post visibility: ${followError.message}`);
    }
    if (!followRow) {
      return { status: "forbidden" };
    }
  }

  const [likesRes, repostsRes, bookmarksRes, repliesRes] = await Promise.all([
    supabase
      .from("post_likes")
      .select("user_email")
      .eq("post_id", row.id)
      .returns<Array<{ user_email: string }>>(),
    supabase
      .from("post_reposts")
      .select("user_email")
      .eq("post_id", row.id)
      .returns<Array<{ user_email: string }>>(),
    normalizedViewer
      ? supabase
          .from("post_bookmarks")
          .select("post_id")
          .eq("user_email", normalizedViewer)
          .eq("post_id", row.id)
          .maybeSingle<{ post_id: string }>()
      : Promise.resolve({ data: null as { post_id: string } | null, error: null }),
    supabase
      .from("post_replies")
      .select("*")
      .eq("post_id", row.id)
      .order("created_at", { ascending: true })
      .returns<ReplyRow[]>(),
  ]);

  if (likesRes.error) {
    throw new Error(`Failed to load post likes: ${likesRes.error.message}`);
  }
  if (repostsRes.error) {
    throw new Error(`Failed to load post reposts: ${repostsRes.error.message}`);
  }
  if (bookmarksRes.error) {
    throw new Error(
      `Failed to load post bookmark: ${bookmarksRes.error.message}`
    );
  }
  if (repliesRes.error) {
    throw new Error(`Failed to load post replies: ${repliesRes.error.message}`);
  }

  const replyRows = repliesRes.data ?? [];
  const replyIds = replyRows.map((r) => r.id);

  const emailSet = new Set<string>();
  emailSet.add(row.author_email);
  replyRows.forEach((r) => emailSet.add(r.author_email));

  const [profilesRes, replyLikesRes] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .in("email", Array.from(emailSet))
      .returns<ProfileRow[]>(),
    replyIds.length > 0
      ? supabase
          .from("post_reply_likes")
          .select("reply_id, user_email")
          .in("reply_id", replyIds)
          .returns<Array<{ reply_id: string; user_email: string }>>()
      : Promise.resolve({
          data: [] as Array<{ reply_id: string; user_email: string }>,
          error: null,
        }),
  ]);

  if (profilesRes.error) {
    throw new Error(
      `Failed to load author profiles: ${profilesRes.error.message}`
    );
  }
  if (replyLikesRes.error) {
    throw new Error(
      `Failed to load comment likes: ${replyLikesRes.error.message}`
    );
  }

  const profileMap = new Map<string, ProfileRow>();
  (profilesRes.data ?? []).forEach((prof) => {
    profileMap.set(prof.email, prof);
  });

  const likeSet = new Set<string>(
    (likesRes.data ?? []).map((item) => item.user_email)
  );
  const repostSet = new Set<string>(
    (repostsRes.data ?? []).map((item) => item.user_email)
  );

  const replyLikesByReply = new Map<string, Set<string>>();
  (replyLikesRes.data ?? []).forEach((item) => {
    const set = replyLikesByReply.get(item.reply_id) ?? new Set<string>();
    set.add(item.user_email);
    replyLikesByReply.set(item.reply_id, set);
  });

  const replyHandleById = new Map<string, string>();
  replyRows.forEach((r) => {
    const prof = profileMap.get(r.author_email);
    replyHandleById.set(r.id, prof?.handle ?? formatEmailToHandle(r.author_email));
  });

  const replies: PostReply[] = replyRows.map((r) => {
    const prof = profileMap.get(r.author_email);
    const rLikes = replyLikesByReply.get(r.id);
    return {
      id: r.id,
      parentReplyId: r.parent_reply_id ?? undefined,
      replyToHandle: r.parent_reply_id
        ? replyHandleById.get(r.parent_reply_id)
        : undefined,
      authorName: prof
        ? `${prof.first_name} ${prof.last_name}`
        : "Verified Angelite",
      handle: prof?.handle ?? formatEmailToHandle(r.author_email),
      avatarUrl: prof?.avatar_url ?? "/images/accountant.svg",
      text: r.text,
      likes: rLikes?.size ?? 0,
      likedByMe: normalizedViewer
        ? Boolean(rLikes?.has(normalizedViewer))
        : false,
      createdAt: formatRelativeTime(r.created_at),
    };
  });

  const author = profileMap.get(row.author_email);
  const college: HauCollege = author?.college ?? "SOC";
  const isAnon = Boolean(row.is_anonymous);

  return {
    status: "ok",
    post: {
      id: row.id,
      kind: row.kind,
      category: row.category,
      isAnonymous: isAnon,
      authorName: isAnon
        ? "Anonymous Angelite"
        : author
          ? `${author.first_name} ${author.last_name}`
          : "Verified Angelite",
      authorHandle: isAnon
        ? `@anon-${college.toLowerCase()}`
        : author?.handle ?? formatEmailToHandle(row.author_email),
      authorCollege: college,
      authorAvatar: author?.avatar_url ?? "/images/accountant.svg",
      content: row.content,
      campusSpot: row.campus_spot ?? undefined,
      moodTag: row.mood_tag ?? undefined,
      hashtags:
        Array.isArray(row.hashtags) && row.hashtags.length > 0
          ? row.hashtags
          : undefined,
      mediaUrl: row.media_url ?? undefined,
      mediaType: row.media_type ?? undefined,
      imageGradient: row.image_gradient ?? undefined,
      imageLabel: row.image_label ?? undefined,
      likes: (row.seed_likes ?? 0) + likeSet.size,
      likedByMe: normalizedViewer ? likeSet.has(normalizedViewer) : false,
      reposts: (row.seed_reposts ?? 0) + repostSet.size,
      repostedByMe: normalizedViewer ? repostSet.has(normalizedViewer) : false,
      bookmarked: Boolean(bookmarksRes.data),
      authoredByMe: normalizedViewer
        ? authorEmailLower === normalizedViewer
        : false,
      visibility: vis,
      replies,
      createdAt: formatRelativeTime(row.created_at),
    },
  };
}

export async function createFeedPost(
  authorEmail: string,
  input: {
    kind?: PostKind;
    category?: FreedomWallCategory;
    isAnonymous?: boolean;
    content: string;
    campusSpot?: string;
    moodTag?: string;
    hashtags?: string[];
    mediaUrl?: string;
    mediaType?: PostMediaType;
    imageGradient?: string;
    imageLabel?: string;
    visibility?: PostVisibility;
    authorSnapshot?: Partial<UserProfile>;
  }
): Promise<FeedPost> {
  const normalized = authorEmail.trim().toLowerCase();
  let profile = await ensureProfileExistsFast(normalized, input.authorSnapshot);
  const isAnon = Boolean(input.isAnonymous);
  const kind: PostKind = input.kind ?? "feed";
  const category: FreedomWallCategory = input.category ?? "lifestyle";
  const visibility: PostVisibility = input.visibility ?? "public";
  const cleanHashtags = extractPostHashtags({
    content: input.content,
    hashtags: input.hashtags,
    moodTag: undefined,
  }).slice(0, 5);
  const effectiveMoodTag = input.moodTag ?? cleanHashtags[0] ?? undefined;

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    const fallbackPost: FeedPost = {
      id: `post-${Date.now()}`,
      kind,
      category,
      isAnonymous: isAnon,
      authorName: isAnon
        ? "Anonymous Angelite"
        : `${profile.firstName} ${profile.lastName}`,
      authorHandle: isAnon
        ? `@anon-${profile.college.toLowerCase()}`
        : profile.handle,
      authorCollege: profile.college,
      authorAvatar: profile.avatarUrl,
      content: input.content,
      campusSpot: input.campusSpot,
      moodTag: effectiveMoodTag,
      hashtags: cleanHashtags.length > 0 ? cleanHashtags : undefined,
      mediaUrl: input.mediaUrl,
      mediaType: input.mediaUrl ? (input.mediaType ?? "image") : undefined,
      imageGradient: input.imageGradient,
      imageLabel: input.imageLabel,
      likes: 0,
      likedByMe: false,
      reposts: 0,
      repostedByMe: false,
      bookmarked: false,
      authoredByMe: true,
      visibility,
      replies: [],
      createdAt: "Just now",
    };
    fallbackPostAuthors.set(fallbackPost.id, normalized);
    return addPost(fallbackPost);
  }

  const insertPostPayload = {
    author_email: normalized,
    kind,
    category,
    is_anonymous: isAnon,
    content: input.content,
    campus_spot: input.campusSpot ?? null,
    mood_tag: effectiveMoodTag ?? null,
    hashtags: cleanHashtags,
    media_url: input.mediaUrl ?? null,
    media_type: input.mediaUrl ? (input.mediaType ?? "image") : null,
    image_gradient: input.imageGradient ?? null,
    image_label: input.imageLabel ?? null,
    visibility,
    seed_likes: 0,
    seed_reposts: 0,
  };

  let { data, error } = await supabase
    .from("posts")
    .insert(insertPostPayload)
    .select("*")
    .single<PostRow>();

  if (error?.code === "23503") {
    knownProfileCache.delete(normalized);
    profile = await ensureProfileExists(normalized, input.authorSnapshot);
    const retry = await supabase
      .from("posts")
      .insert(insertPostPayload)
      .select("*")
      .single<PostRow>();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(
      `Failed to create post: ${error?.message ?? "No data returned"}`
    );
  }

  return {
    id: data.id,
    kind: data.kind,
    category: data.category,
    isAnonymous: isAnon,
    authorName: isAnon
      ? "Anonymous Angelite"
      : `${profile.firstName} ${profile.lastName}`,
    authorHandle: isAnon
      ? `@anon-${profile.college.toLowerCase()}`
      : profile.handle,
    authorCollege: profile.college,
    authorAvatar: profile.avatarUrl,
    content: data.content,
    campusSpot: data.campus_spot ?? undefined,
    moodTag: data.mood_tag ?? undefined,
    hashtags:
      Array.isArray(data.hashtags) && data.hashtags.length > 0
        ? data.hashtags
        : cleanHashtags.length > 0
          ? cleanHashtags
          : undefined,
    mediaUrl: data.media_url ?? undefined,
    mediaType: data.media_type ?? undefined,
    imageGradient: data.image_gradient ?? undefined,
    imageLabel: data.image_label ?? undefined,
    authoredByMe: true,
    visibility: data.visibility ?? visibility,
    likes: 0,
    likedByMe: false,
    reposts: 0,
    repostedByMe: false,
    bookmarked: false,
    replies: [],
    createdAt: formatRelativeTime(data.created_at),
  };
}

export async function updateFeedPost(
  postId: string,
  editorEmail: string,
  input: {
    content?: string;
    campusSpot?: string;
    visibility?: PostVisibility;
    mediaUrl?: string | null;
    mediaType?: PostMediaType | null;
    imageGradient?: string | null;
    imageLabel?: string | null;
  }
): Promise<{ status: "not_found" | "forbidden" | "ok"; post?: FeedPost }> {
  const normalized = editorEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const idx = runtimePosts.findIndex((p) => p.id === postId);
    if (idx === -1) return { status: "not_found" };
    const existing = runtimePosts[idx];
    const owner = fallbackPostAuthors.get(postId);
    if (owner && owner !== normalized) return { status: "forbidden" };

    const nextContent =
      input.content !== undefined ? input.content : existing.content;
    const nextHashtags = extractPostHashtags({
      content: nextContent,
      hashtags: undefined,
      moodTag: undefined,
    }).slice(0, 5);
    const updated: FeedPost = {
      ...existing,
      content: nextContent,
      campusSpot:
        input.campusSpot !== undefined
          ? input.campusSpot || undefined
          : existing.campusSpot,
      visibility: input.visibility ?? existing.visibility ?? "public",
      moodTag: nextHashtags[0],
      hashtags: nextHashtags.length > 0 ? nextHashtags : undefined,
      mediaUrl:
        input.mediaUrl !== undefined
          ? input.mediaUrl || undefined
          : existing.mediaUrl,
      mediaType:
        input.mediaUrl === null
          ? undefined
          : input.mediaType !== undefined
            ? input.mediaType || undefined
            : existing.mediaType,
      imageGradient:
        input.imageGradient !== undefined
          ? input.imageGradient || undefined
          : existing.imageGradient,
      imageLabel:
        input.imageLabel !== undefined
          ? input.imageLabel || undefined
          : existing.imageLabel,
      authoredByMe: true,
    };
    runtimePosts[idx] = updated;
    return { status: "ok", post: updated };
  }

  const { data: existingRow, error: fetchError } = await supabase
    .from("posts")
    .select("*")
    .eq("id", postId)
    .maybeSingle<PostRow>();

  if (fetchError) {
    throw new Error(`Failed to find post: ${fetchError.message}`);
  }
  if (!existingRow) {
    return { status: "not_found" };
  }
  if (existingRow.author_email.toLowerCase() !== normalized) {
    return { status: "forbidden" };
  }

  const updates: Record<string, unknown> = {};
  if (input.content !== undefined) {
    updates.content = input.content;
    const nextHashtags = extractPostHashtags({
      content: input.content,
      hashtags: undefined,
      moodTag: undefined,
    }).slice(0, 5);
    updates.hashtags = nextHashtags;
    updates.mood_tag = nextHashtags[0] ?? null;
  }
  if (input.campusSpot !== undefined) {
    updates.campus_spot = input.campusSpot || null;
  }
  if (input.visibility !== undefined) {
    updates.visibility = input.visibility;
  }
  if (input.mediaUrl !== undefined) {
    updates.media_url = input.mediaUrl || null;
    updates.media_type = input.mediaUrl
      ? (input.mediaType ?? "image")
      : null;
  } else if (input.mediaType !== undefined) {
    updates.media_type = input.mediaType || null;
  }
  if (input.imageGradient !== undefined) {
    updates.image_gradient = input.imageGradient || null;
  }
  if (input.imageLabel !== undefined) {
    updates.image_label = input.imageLabel || null;
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from("posts")
    .update(updates)
    .eq("id", postId)
    .eq("author_email", existingRow.author_email)
    .select("*")
    .single<PostRow>();

  if (updateError || !updatedRow) {
    throw new Error(
      `Failed to update post: ${updateError?.message ?? "No data returned"}`
    );
  }

  const [postsWithMeta] = await Promise.all([listFeedPosts(normalized)]);
  const enriched = postsWithMeta.find((p) => p.id === updatedRow.id);
  if (enriched) {
    return { status: "ok", post: enriched };
  }

  const profile = await ensureProfileExists(normalized);
  const isAnon = Boolean(updatedRow.is_anonymous);
  return {
    status: "ok",
    post: {
      id: updatedRow.id,
      kind: updatedRow.kind,
      category: updatedRow.category,
      isAnonymous: isAnon,
      authorName: isAnon
        ? "Anonymous Angelite"
        : `${profile.firstName} ${profile.lastName}`,
      authorHandle: isAnon
        ? `@anon-${profile.college.toLowerCase()}`
        : profile.handle,
      authorCollege: profile.college,
      authorAvatar: profile.avatarUrl,
      content: updatedRow.content,
      campusSpot: updatedRow.campus_spot ?? undefined,
      moodTag: updatedRow.mood_tag ?? undefined,
      hashtags:
        Array.isArray(updatedRow.hashtags) && updatedRow.hashtags.length > 0
          ? updatedRow.hashtags
          : undefined,
      mediaUrl: updatedRow.media_url ?? undefined,
      mediaType: updatedRow.media_type ?? undefined,
      imageGradient: updatedRow.image_gradient ?? undefined,
      imageLabel: updatedRow.image_label ?? undefined,
      visibility: updatedRow.visibility ?? "public",
      authoredByMe: true,
      likes: updatedRow.seed_likes ?? 0,
      reposts: updatedRow.seed_reposts ?? 0,
      replies: [],
      createdAt: formatRelativeTime(updatedRow.created_at),
    },
  };
}

export async function deleteFeedPost(
  postId: string,
  requesterEmail: string
): Promise<{ status: "not_found" | "forbidden" | "ok" }> {
  const normalized = requesterEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const idx = runtimePosts.findIndex((p) => p.id === postId);
    if (idx === -1) return { status: "not_found" };
    const owner = fallbackPostAuthors.get(postId);
    if (owner && owner !== normalized) return { status: "forbidden" };
    runtimePosts.splice(idx, 1);
    fallbackPostAuthors.delete(postId);
    fallbackLikes.delete(postId);
    fallbackReposts.delete(postId);
    fallbackBookmarks.delete(postId);
    return { status: "ok" };
  }

  const { data: existingRow, error: fetchError } = await supabase
    .from("posts")
    .select("id, author_email")
    .eq("id", postId)
    .maybeSingle<{ id: string; author_email: string }>();

  if (fetchError) {
    throw new Error(`Failed to find post: ${fetchError.message}`);
  }
  if (!existingRow) {
    return { status: "not_found" };
  }
  if (existingRow.author_email.toLowerCase() !== normalized) {
    return { status: "forbidden" };
  }

  const { error: deleteError } = await supabase
    .from("posts")
    .delete()
    .eq("id", postId)
    .eq("author_email", existingRow.author_email);

  if (deleteError) {
    throw new Error(`Failed to delete post: ${deleteError.message}`);
  }

  return { status: "ok" };
}

export async function togglePostLike(
  postId: string,
  userEmail: string
): Promise<{ liked: boolean; likes: number }> {
  const normalized = userEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const post = runtimePosts.find((p) => p.id === postId);
    const set = fallbackLikes.get(postId) ?? new Set<string>();
    const existed = set.has(normalized);
    if (existed) {
      set.delete(normalized);
    } else {
      set.add(normalized);
    }
    fallbackLikes.set(postId, set);
    return { liked: !existed, likes: (post?.likes ?? 0) + set.size };
  }

  await ensureProfileExistsFast(normalized);

  const { data: postRow, error: postError } = await supabase
    .from("posts")
    .select("id, author_email, content, media_url, seed_likes")
    .eq("id", postId)
    .maybeSingle<{
      id: string;
      author_email: string;
      content: string;
      media_url: string | null;
      seed_likes: number | null;
    }>();

  if (postError) {
    throw new Error(`Failed to load post: ${postError.message}`);
  }
  if (!postRow) {
    throw new Error("Post not found.");
  }

  const { data: existing, error: checkError } = await supabase
    .from("post_likes")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_email", normalized)
    .maybeSingle();

  if (checkError) {
    throw new Error(`Failed to check like: ${checkError.message}`);
  }

  let liked = false;
  if (existing) {
    const { error: deleteError } = await supabase
      .from("post_likes")
      .delete()
      .eq("post_id", postId)
      .eq("user_email", normalized);
    if (deleteError) {
      throw new Error(`Failed to remove like: ${deleteError.message}`);
    }
    liked = false;
  } else {
    const { error: insertError } = await supabase
      .from("post_likes")
      .insert({ post_id: postId, user_email: normalized });
    if (insertError) {
      throw new Error(`Failed to add like: ${insertError.message}`);
    }
    liked = true;
  }

  const { count, error: countError } = await supabase
    .from("post_likes")
    .select("*", { count: "exact", head: true })
    .eq("post_id", postId);

  if (countError) {
    throw new Error(`Failed to count likes: ${countError.message}`);
  }

  if (liked) {
    void createNotification({
      recipientEmail: postRow.author_email,
      actorEmail: normalized,
      type: "post_like",
      entityId: postId,
      snippet: postRow.content,
      mediaThumbUrl: postRow.media_url,
    }).catch(() => {});
  } else {
    void removeNotification({
      recipientEmail: postRow.author_email,
      actorEmail: normalized,
      type: "post_like",
      entityId: postId,
    }).catch(() => {});
  }

  return {
    liked,
    likes: (postRow.seed_likes ?? 0) + (count ?? 0),
  };
}

export async function togglePostRepost(
  postId: string,
  userEmail: string
): Promise<{ reposted: boolean; reposts: number }> {
  const normalized = userEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const post = runtimePosts.find((p) => p.id === postId);
    const set = fallbackReposts.get(postId) ?? new Set<string>();
    const existed = set.has(normalized);
    if (existed) {
      set.delete(normalized);
    } else {
      set.add(normalized);
    }
    fallbackReposts.set(postId, set);
    return { reposted: !existed, reposts: (post?.reposts ?? 0) + set.size };
  }

  await ensureProfileExistsFast(normalized);

  const { data: postRow, error: postError } = await supabase
    .from("posts")
    .select("id, author_email, content, media_url, seed_reposts")
    .eq("id", postId)
    .maybeSingle<{
      id: string;
      author_email: string;
      content: string;
      media_url: string | null;
      seed_reposts: number | null;
    }>();

  if (postError) {
    throw new Error(`Failed to load post: ${postError.message}`);
  }
  if (!postRow) {
    throw new Error("Post not found.");
  }

  const { data: existing, error: checkError } = await supabase
    .from("post_reposts")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_email", normalized)
    .maybeSingle();

  if (checkError) {
    throw new Error(`Failed to check repost: ${checkError.message}`);
  }

  let reposted = false;
  if (existing) {
    const { error: deleteError } = await supabase
      .from("post_reposts")
      .delete()
      .eq("post_id", postId)
      .eq("user_email", normalized);
    if (deleteError) {
      throw new Error(`Failed to remove repost: ${deleteError.message}`);
    }
    reposted = false;
  } else {
    const { error: insertError } = await supabase
      .from("post_reposts")
      .insert({ post_id: postId, user_email: normalized });
    if (insertError) {
      throw new Error(`Failed to add repost: ${insertError.message}`);
    }
    reposted = true;
  }

  const { count, error: countError } = await supabase
    .from("post_reposts")
    .select("*", { count: "exact", head: true })
    .eq("post_id", postId);

  if (countError) {
    throw new Error(`Failed to count reposts: ${countError.message}`);
  }

  if (reposted) {
    void createNotification({
      recipientEmail: postRow.author_email,
      actorEmail: normalized,
      type: "post_repost",
      entityId: postId,
      snippet: postRow.content,
      mediaThumbUrl: postRow.media_url,
    }).catch(() => {});
  } else {
    void removeNotification({
      recipientEmail: postRow.author_email,
      actorEmail: normalized,
      type: "post_repost",
      entityId: postId,
    }).catch(() => {});
  }

  return {
    reposted,
    reposts: (postRow.seed_reposts ?? 0) + (count ?? 0),
  };
}

export async function togglePostBookmark(
  postId: string,
  userEmail: string
): Promise<{ bookmarked: boolean }> {
  const normalized = userEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const set = fallbackBookmarks.get(postId) ?? new Set<string>();
    const existed = set.has(normalized);
    if (existed) {
      set.delete(normalized);
    } else {
      set.add(normalized);
    }
    fallbackBookmarks.set(postId, set);
    return { bookmarked: !existed };
  }

  await ensureProfileExistsFast(normalized);

  const { data: existing, error: checkError } = await supabase
    .from("post_bookmarks")
    .select("post_id")
    .eq("post_id", postId)
    .eq("user_email", normalized)
    .maybeSingle();

  if (checkError) {
    throw new Error(`Failed to check bookmark: ${checkError.message}`);
  }

  if (existing) {
    const { error: deleteError } = await supabase
      .from("post_bookmarks")
      .delete()
      .eq("post_id", postId)
      .eq("user_email", normalized);
    if (deleteError) {
      throw new Error(`Failed to remove bookmark: ${deleteError.message}`);
    }
    return { bookmarked: false };
  }

  const { error: insertError } = await supabase
    .from("post_bookmarks")
    .insert({ post_id: postId, user_email: normalized });
  if (insertError) {
    throw new Error(`Failed to add bookmark: ${insertError.message}`);
  }

  return { bookmarked: true };
}

export async function createPostReply(
  postId: string,
  authorEmail: string,
  text: string,
  options?: {
    parentReplyId?: string;
    replyToHandle?: string;
    authorSnapshot?: Partial<UserProfile>;
  }
): Promise<PostReply> {
  const normalized = authorEmail.trim().toLowerCase();
  const profile = await ensureProfileExistsFast(normalized, options?.authorSnapshot);
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const reply: PostReply = {
      id: `rep-${Date.now()}`,
      parentReplyId: options?.parentReplyId,
      replyToHandle: options?.replyToHandle,
      authorName: `${profile.firstName} ${profile.lastName}`,
      handle: profile.handle,
      avatarUrl: profile.avatarUrl,
      text,
      likes: 0,
      likedByMe: false,
      createdAt: "Just now",
    };
    const post = runtimePosts.find((p) => p.id === postId);
    if (post) {
      post.replies.push(reply);
    }
    return reply;
  }

  const validParentId =
    options?.parentReplyId && UUID_REGEX.test(options.parentReplyId)
      ? options.parentReplyId
      : null;

  let resolvedReplyToHandle = options?.replyToHandle;
  let parentAuthorEmail: string | null = null;
  if (validParentId) {
    const { data: parentRow } = await supabase
      .from("post_replies")
      .select("author_email")
      .eq("id", validParentId)
      .maybeSingle<{ author_email: string }>();
    if (parentRow?.author_email) {
      parentAuthorEmail = parentRow.author_email.trim().toLowerCase();
      if (!resolvedReplyToHandle) {
        resolvedReplyToHandle = formatEmailToHandle(parentRow.author_email);
      }
    }
  }

  const { data: postMeta } = await supabase
    .from("posts")
    .select("author_email, media_url")
    .eq("id", postId)
    .maybeSingle<{ author_email: string; media_url: string | null }>();

  const { data, error } = await supabase
    .from("post_replies")
    .insert({
      post_id: postId,
      parent_reply_id: validParentId,
      author_email: normalized,
      text,
    })
    .select("*")
    .single<ReplyRow>();

  if (error || !data) {
    throw new Error(
      `Failed to add reply: ${error?.message ?? "No data returned"}`
    );
  }

  if (postMeta?.author_email) {
    void createNotification({
      recipientEmail: postMeta.author_email,
      actorEmail: normalized,
      type: "post_reply",
      entityId: postId,
      replyId: data.id,
      snippet: text,
      mediaThumbUrl: postMeta.media_url,
    }).catch(() => {});
  }
  if (
    parentAuthorEmail &&
    parentAuthorEmail !== postMeta?.author_email?.trim().toLowerCase()
  ) {
    void createNotification({
      recipientEmail: parentAuthorEmail,
      actorEmail: normalized,
      type: "post_reply",
      entityId: postId,
      replyId: data.id,
      snippet: text,
      mediaThumbUrl: postMeta?.media_url ?? null,
    }).catch(() => {});
  }

  return {
    id: data.id,
    parentReplyId: data.parent_reply_id ?? undefined,
    replyToHandle: data.parent_reply_id ? resolvedReplyToHandle : undefined,
    authorName: `${profile.firstName} ${profile.lastName}`,
    handle: profile.handle,
    avatarUrl: profile.avatarUrl,
    text: data.text,
    likes: 0,
    likedByMe: false,
    createdAt: formatRelativeTime(data.created_at),
  };
}

export async function toggleReplyLike(
  replyId: string,
  userEmail: string
): Promise<{ liked: boolean; likes: number }> {
  const normalized = userEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    let baseLikes = 0;
    for (const post of runtimePosts) {
      const found = post.replies.find((r) => r.id === replyId);
      if (found) {
        baseLikes = found.likes ?? 0;
        break;
      }
    }
    const set = fallbackReplyLikes.get(replyId) ?? new Set<string>();
    const existed = set.has(normalized);
    if (existed) {
      set.delete(normalized);
    } else {
      set.add(normalized);
    }
    fallbackReplyLikes.set(replyId, set);
    return { liked: !existed, likes: baseLikes + set.size };
  }

  await ensureProfileExistsFast(normalized);

  const { data: replyRow, error: replyError } = await supabase
    .from("post_replies")
    .select("id, author_email, post_id, text")
    .eq("id", replyId)
    .maybeSingle<{
      id: string;
      author_email: string;
      post_id: string;
      text: string;
    }>();

  if (replyError) {
    throw new Error(`Failed to load comment: ${replyError.message}`);
  }
  if (!replyRow) {
    throw new Error("Comment not found.");
  }

  const { data: existing, error: checkError } = await supabase
    .from("post_reply_likes")
    .select("reply_id")
    .eq("reply_id", replyId)
    .eq("user_email", normalized)
    .maybeSingle();

  if (checkError) {
    throw new Error(`Failed to check comment like: ${checkError.message}`);
  }

  let liked = false;
  if (existing) {
    const { error: deleteError } = await supabase
      .from("post_reply_likes")
      .delete()
      .eq("reply_id", replyId)
      .eq("user_email", normalized);
    if (deleteError) {
      throw new Error(`Failed to remove comment like: ${deleteError.message}`);
    }
    liked = false;
  } else {
    const { error: insertError } = await supabase
      .from("post_reply_likes")
      .insert({ reply_id: replyId, user_email: normalized });
    if (insertError) {
      throw new Error(`Failed to add comment like: ${insertError.message}`);
    }
    liked = true;
  }

  const { count, error: countError } = await supabase
    .from("post_reply_likes")
    .select("*", { count: "exact", head: true })
    .eq("reply_id", replyId);

  if (countError) {
    throw new Error(`Failed to count comment likes: ${countError.message}`);
  }

  if (liked) {
    void createNotification({
      recipientEmail: replyRow.author_email,
      actorEmail: normalized,
      type: "reply_like",
      entityId: replyRow.post_id,
      replyId,
      snippet: replyRow.text,
    }).catch(() => {});
  } else {
    void removeNotification({
      recipientEmail: replyRow.author_email,
      actorEmail: normalized,
      type: "reply_like",
      entityId: replyRow.post_id,
    }).catch(() => {});
  }

  return {
    liked,
    likes: count ?? 0,
  };
}

export async function listActiveStories(
  viewerEmail?: string | null
): Promise<StoryItem[]> {
  const normalizedViewer = viewerEmail?.trim().toLowerCase() ?? null;
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    return fallbackStories
      .filter((story) => {
        const vis: PostVisibility = story.visibility ?? "public";
        if (vis === "public") return true;
        const ownerEmail = `${story.handle.replace(/^@/, "")}@student.hau.edu.ph`.toLowerCase();
        if (normalizedViewer && ownerEmail === normalizedViewer) return true;
        if (vis === "only_me") return false;
        if (!normalizedViewer) return false;
        return Boolean(fallbackFollows.get(ownerEmail)?.has(normalizedViewer));
      })
      .map((story) => ({
        ...story,
        visibility: story.visibility ?? "public",
        reactionCount: fallbackStoryReactions.get(story.id) ?? 0,
      }));
  }

  const nowIso = new Date().toISOString();
  const { data: rawStoryRows, error: storyError } = await supabase
    .from("stories")
    .select("*")
    .gt("expires_at", nowIso)
    .order("created_at", { ascending: false })
    .limit(40)
    .returns<StoryRow[]>();

  if (storyError) {
    throw new Error(`Failed to fetch stories: ${storyError.message}`);
  }
  if (!rawStoryRows || rawStoryRows.length === 0) {
    return [];
  }

  const friendsAuthorEmails = normalizedViewer
    ? Array.from(
        new Set(
          rawStoryRows
            .filter(
              (row) =>
                (row.visibility ?? "public") === "friends" &&
                row.author_email.toLowerCase() !== normalizedViewer
            )
            .map((row) => row.author_email.toLowerCase())
        )
      )
    : [];

  const authorsWhoFollowViewer = new Set<string>();
  if (normalizedViewer && friendsAuthorEmails.length > 0) {
    const { data: followRows, error: followsError } = await supabase
      .from("profile_follows")
      .select("follower_email")
      .eq("following_email", normalizedViewer)
      .in("follower_email", friendsAuthorEmails)
      .returns<Array<{ follower_email: string }>>();

    if (!followsError && followRows) {
      followRows.forEach((f) =>
        authorsWhoFollowViewer.add(f.follower_email.toLowerCase())
      );
    }
  }

  const storyRows = rawStoryRows.filter((row) => {
    const vis: PostVisibility = row.visibility ?? "public";
    if (vis === "public") return true;
    const authorEmail = row.author_email.toLowerCase();
    if (normalizedViewer && authorEmail === normalizedViewer) return true;
    if (vis === "only_me") return false;
    return Boolean(
      normalizedViewer && authorsWhoFollowViewer.has(authorEmail)
    );
  });

  if (storyRows.length === 0) {
    return [];
  }

  const storyIds = storyRows.map((s) => s.id);
  const emails = Array.from(new Set(storyRows.map((s) => s.author_email)));
  const profileMap = new Map<string, AuthorProfileRow>();

  const [profilesRes, reactionsRes] = await Promise.all([
    emails.length > 0
      ? supabase
          .from("profiles")
          .select("id, email, first_name, last_name, handle, college, avatar_url")
          .in("email", emails)
          .returns<AuthorProfileRow[]>()
      : Promise.resolve({ data: [] as AuthorProfileRow[], error: null }),
    supabase
      .from("story_reactions")
      .select("story_id")
      .in("story_id", storyIds)
      .returns<Array<{ story_id: string }>>(),
  ]);

  if (profilesRes.error) {
    throw new Error(
      `Failed to fetch story authors: ${profilesRes.error.message}`
    );
  }
  if (reactionsRes.error) {
    throw new Error(
      `Failed to fetch story reactions: ${reactionsRes.error.message}`
    );
  }

  (profilesRes.data ?? []).forEach((prof) => {
    profileMap.set(prof.email, prof);
  });

  const reactionCountMap = new Map<string, number>();
  (reactionsRes.data ?? []).forEach((r) => {
    reactionCountMap.set(
      r.story_id,
      (reactionCountMap.get(r.story_id) ?? 0) + 1
    );
  });

  return storyRows.map((row) => {
    const author = profileMap.get(row.author_email);
    return {
      id: row.id,
      authorId: author?.id ?? row.author_email,
      authorName: author
        ? `${author.first_name} ${author.last_name}`
        : "Verified Angelite",
      handle: author?.handle ?? formatEmailToHandle(row.author_email),
      college: author?.college ?? "SOC",
      avatarUrl: author?.avatar_url ?? "/images/accountant.svg",
      mediaGradient: row.media_gradient,
      mediaUrl: row.media_url ?? undefined,
      caption: row.caption,
      campusSpot: row.campus_spot,
      postedAt: formatRelativeTime(row.created_at),
      seen: false,
      visibility: row.visibility ?? "public",
      reactionCount: reactionCountMap.get(row.id) ?? 0,
    };
  });
}

export async function updateStoryVisibility(
  storyId: string,
  actorEmail: string,
  visibility: PostVisibility
): Promise<
  | { status: "ok"; story: StoryItem }
  | { status: "not_found" }
  | { status: "forbidden" }
> {
  const normalized = actorEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase || !UUID_REGEX.test(storyId)) {
    const idx = fallbackStories.findIndex((s) => s.id === storyId);
    if (idx === -1) return { status: "not_found" };
    const existing = fallbackStories[idx];
    const ownerEmail = `${existing.handle.replace(/^@/, "")}@student.hau.edu.ph`.toLowerCase();
    if (ownerEmail !== normalized) return { status: "forbidden" };
    const updated: StoryItem = { ...existing, visibility };
    fallbackStories[idx] = updated;
    return { status: "ok", story: updated };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("stories")
    .select("*")
    .eq("id", storyId)
    .maybeSingle<StoryRow>();

  if (fetchError) {
    throw new Error(`Failed to fetch story: ${fetchError.message}`);
  }
  if (!existing) {
    return { status: "not_found" };
  }
  if (existing.author_email.toLowerCase() !== normalized) {
    return { status: "forbidden" };
  }

  const { data: updated, error: updateError } = await supabase
    .from("stories")
    .update({ visibility })
    .eq("id", storyId)
    .select("*")
    .single<StoryRow>();

  if (updateError || !updated) {
    throw new Error(
      `Failed to update story privacy: ${updateError?.message ?? "No data returned"}`
    );
  }

  const profile = await ensureProfileExists(normalized);
  return {
    status: "ok",
    story: {
      id: updated.id,
      authorId: profile.id,
      authorName: `${profile.firstName} ${profile.lastName}`,
      handle: profile.handle,
      college: profile.college,
      avatarUrl: profile.avatarUrl,
      mediaGradient: updated.media_gradient,
      mediaUrl: updated.media_url ?? undefined,
      caption: updated.caption,
      campusSpot: updated.campus_spot,
      postedAt: formatRelativeTime(updated.created_at),
      seen: false,
      visibility: updated.visibility ?? "public",
      reactionCount: 0,
    },
  };
}

export async function deleteStory(
  storyId: string,
  actorEmail: string
): Promise<{ status: "ok" } | { status: "not_found" } | { status: "forbidden" }> {
  const normalized = actorEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase || !UUID_REGEX.test(storyId)) {
    const idx = fallbackStories.findIndex((s) => s.id === storyId);
    if (idx === -1) return { status: "not_found" };
    const existing = fallbackStories[idx];
    const ownerEmail = `${existing.handle.replace(/^@/, "")}@student.hau.edu.ph`.toLowerCase();
    if (ownerEmail !== normalized) return { status: "forbidden" };
    fallbackStories.splice(idx, 1);
    fallbackStoryReactions.delete(storyId);
    return { status: "ok" };
  }

  const { data: existing, error: fetchError } = await supabase
    .from("stories")
    .select("id, author_email")
    .eq("id", storyId)
    .maybeSingle<{ id: string; author_email: string }>();

  if (fetchError) {
    throw new Error(`Failed to fetch story: ${fetchError.message}`);
  }
  if (!existing) {
    return { status: "not_found" };
  }
  if (existing.author_email.toLowerCase() !== normalized) {
    return { status: "forbidden" };
  }

  const { error: deleteError } = await supabase
    .from("stories")
    .delete()
    .eq("id", storyId);

  if (deleteError) {
    throw new Error(`Failed to delete story: ${deleteError.message}`);
  }

  return { status: "ok" };
}

export async function createStory(
  authorEmail: string,
  input: {
    caption: string;
    campusSpot: string;
    mediaGradient: string;
    mediaUrl?: string;
    authorSnapshot?: Partial<UserProfile>;
  }
): Promise<StoryItem> {
  const normalized = authorEmail.trim().toLowerCase();
  let profile = await ensureProfileExistsFast(normalized, input.authorSnapshot);
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const story: StoryItem = {
      id: `st-${Date.now()}`,
      authorId: profile.id,
      authorName: `${profile.firstName} ${profile.lastName}`,
      handle: profile.handle,
      college: profile.college,
      avatarUrl: profile.avatarUrl,
      mediaGradient: input.mediaGradient,
      mediaUrl: input.mediaUrl,
      caption: input.caption,
      campusSpot: input.campusSpot,
      postedAt: "Just now",
      seen: false,
      reactionCount: 0,
    };
    fallbackStories.unshift(story);
    return story;
  }

  const storyInsertPayload = {
    author_email: normalized,
    media_gradient: input.mediaGradient,
    media_url: input.mediaUrl ?? null,
    caption: input.caption,
    campus_spot: input.campusSpot,
  };

  let { data, error } = await supabase
    .from("stories")
    .insert(storyInsertPayload)
    .select("*")
    .single<StoryRow>();

  if (error?.code === "23503") {
    knownProfileCache.delete(normalized);
    profile = await ensureProfileExists(normalized, input.authorSnapshot);
    const retry = await supabase
      .from("stories")
      .insert(storyInsertPayload)
      .select("*")
      .single<StoryRow>();
    data = retry.data;
    error = retry.error;
  }

  if (error || !data) {
    throw new Error(
      `Failed to create story: ${error?.message ?? "No data returned"}`
    );
  }

  return {
    id: data.id,
    authorId: profile.id,
    authorName: `${profile.firstName} ${profile.lastName}`,
    handle: profile.handle,
    college: profile.college,
    avatarUrl: profile.avatarUrl,
    mediaGradient: data.media_gradient,
    mediaUrl: data.media_url ?? undefined,
    caption: data.caption,
    campusSpot: data.campus_spot,
    postedAt: formatRelativeTime(data.created_at),
    seen: false,
    reactionCount: 0,
  };
}

export async function addStoryReaction(
  storyId: string,
  userEmail: string,
  reactionType: "heart" | "flame" | "coffee" | "star" | "cheer"
): Promise<{ reactionCount: number }> {
  const normalized = userEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const next = (fallbackStoryReactions.get(storyId) ?? 0) + 1;
    fallbackStoryReactions.set(storyId, next);
    return { reactionCount: next };
  }

  await ensureProfileExistsFast(normalized);

  const { data: storyRow } = await supabase
    .from("stories")
    .select("author_email, caption, media_url")
    .eq("id", storyId)
    .maybeSingle<{
      author_email: string;
      caption: string;
      media_url: string | null;
    }>();

  const { error: insertError } = await supabase
    .from("story_reactions")
    .insert({
      story_id: storyId,
      user_email: normalized,
      reaction_type: reactionType,
    });

  if (insertError) {
    throw new Error(`Failed to add story reaction: ${insertError.message}`);
  }

  if (storyRow?.author_email) {
    void createNotification({
      recipientEmail: storyRow.author_email,
      actorEmail: normalized,
      type: "story_react",
      entityId: storyId,
      snippet: storyRow.caption,
      mediaThumbUrl: storyRow.media_url,
    }).catch(() => {});
  }

  const { count, error: countError } = await supabase
    .from("story_reactions")
    .select("*", { count: "exact", head: true })
    .eq("story_id", storyId);

  if (countError) {
    throw new Error(`Failed to count story reactions: ${countError.message}`);
  }

  return { reactionCount: count ?? 0 };
}

const AVATAR_EXT_MAP: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
};

export async function uploadAvatarToStorage(
  userEmail: string,
  bytes: Uint8Array,
  contentType: string
): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const ext = AVATAR_EXT_MAP[contentType];
  if (!ext) {
    throw new Error("Unsupported avatar image format.");
  }

  const safeKey = userEmail
    .trim()
    .toLowerCase()
    .split("@")[0]
    .replace(/[^a-z0-9_-]/g, "_");
  const objectPath = `${safeKey || "angelite"}/avatar-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("avatars")
    .upload(objectPath, bytes, {
      contentType,
      cacheControl: "31536000",
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Failed to upload avatar: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from("avatars").getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function uploadStoryPhotoToStorage(
  userEmail: string,
  bytes: Uint8Array,
  contentType: string
): Promise<string | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const ext = AVATAR_EXT_MAP[contentType];
  if (!ext) {
    throw new Error("Unsupported story image format.");
  }

  const safeKey = userEmail
    .trim()
    .toLowerCase()
    .split("@")[0]
    .replace(/[^a-z0-9_-]/g, "_");
  const objectPath = `${safeKey || "angelite"}/story-${Date.now()}.${ext}`;

  const { error: uploadError } = await supabase.storage
    .from("stories")
    .upload(objectPath, bytes, {
      contentType,
      cacheControl: "31536000",
      upsert: false,
    });

  if (uploadError) {
    throw new Error(`Failed to upload story photo: ${uploadError.message}`);
  }

  const { data } = supabase.storage.from("stories").getPublicUrl(objectPath);
  return data.publicUrl;
}

export async function createStoryMediaSignedUpload(
  userEmail: string,
  contentType: string
): Promise<{
  signedUrl: string;
  publicUrl: string;
} | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const normalizedType = contentType.trim().toLowerCase();
  const ext = AVATAR_EXT_MAP[normalizedType];
  if (!ext) {
    throw new Error("Unsupported story image format.");
  }

  const safeKey = userEmail
    .trim()
    .toLowerCase()
    .split("@")[0]
    .replace(/[^a-z0-9_-]/g, "_");
  const objectPath = `${safeKey || "angelite"}/story-${Date.now()}.${ext}`;

  const { data: signedData, error: signedError } = await supabase.storage
    .from("stories")
    .createSignedUploadUrl(objectPath);

  if (signedError || !signedData?.signedUrl) {
    throw new Error(
      `Failed to prepare story upload: ${signedError?.message ?? "No upload URL returned"}`
    );
  }

  const { data: publicData } = supabase.storage
    .from("stories")
    .getPublicUrl(objectPath);

  return {
    signedUrl: signedData.signedUrl,
    publicUrl: publicData.publicUrl,
  };
}

const POST_MEDIA_EXT_MAP: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

const MESSAGE_MEDIA_EXT_MAP: Record<
  string,
  { ext: string; type: UploadableChatAttachmentType }
> = {
  "image/png": { ext: "png", type: "image" },
  "image/jpeg": { ext: "jpg", type: "image" },
  "image/jpg": { ext: "jpg", type: "image" },
  "image/webp": { ext: "webp", type: "image" },
  "image/gif": { ext: "gif", type: "image" },
  "video/mp4": { ext: "mp4", type: "video" },
  "video/x-m4v": { ext: "mp4", type: "video" },
  "video/webm": { ext: "webm", type: "video" },
  "video/quicktime": { ext: "mov", type: "video" },
  "audio/webm": { ext: "webm", type: "audio" },
  "audio/mp4": { ext: "m4a", type: "audio" },
  "audio/x-m4a": { ext: "m4a", type: "audio" },
  "audio/mpeg": { ext: "mp3", type: "audio" },
  "audio/ogg": { ext: "ogg", type: "audio" },
  "audio/wav": { ext: "wav", type: "audio" },
  "audio/aac": { ext: "aac", type: "audio" },
  "application/pdf": { ext: "pdf", type: "document" },
  "application/msword": { ext: "doc", type: "document" },
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {
    ext: "docx",
    type: "document",
  },
  "application/vnd.openxmlformats-officedocument.presentationml.presentation": {
    ext: "pptx",
    type: "document",
  },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": {
    ext: "xlsx",
    type: "document",
  },
  "text/plain": { ext: "txt", type: "document" },
};

const VALID_UPLOADABLE_ATTACHMENT_TYPES = new Set<UploadableChatAttachmentType>([
  "image",
  "video",
  "audio",
  "document",
]);

function summarizeReplyTarget(
  body: string,
  attachmentType?: ChatAttachmentType | null,
  attachmentName?: string | null,
  hasSharedPost = false
): string {
  const trimmed = body.trim();
  if (trimmed) return trimmed.slice(0, 120);
  if (attachmentType === "image") return "Photo";
  if (attachmentType === "video") return "Video";
  if (attachmentType === "audio") return "Voice message";
  if (attachmentType === "document") {
    return attachmentName ? `File: ${attachmentName}` : "Document";
  }
  if (hasSharedPost || attachmentType === "shared-post") return "Shared post";
  return "Message";
}

function formatLatestMessagePreview(msg?: ChatMessage): string {
  if (!msg) return "Message";
  if (msg.text) return msg.text;
  const att = msg.attachment;
  if (!att) return "Message";
  if (att.type === "image") return "Sent a photo";
  if (att.type === "video") return "Sent a video";
  if (att.type === "audio") return "Sent a voice message";
  if (att.type === "document") return `Sent a file: ${att.name}`;
  if (att.sharedPost) {
    return `Shared a post from ${att.sharedPost.isAnonymous ? "Anonymous Angelite" : att.sharedPost.authorName}`;
  }
  return "Shared a HAUmeyt post";
}

function hydrateMessageRowAttachment(
  row: DirectMessageRow,
  sharedPostRow?: {
    id: string;
    author_email: string;
    is_anonymous: boolean | null;
    content: string;
    campus_spot: string | null;
  } | null,
  sharedAuthor?: {
    first_name: string;
    last_name: string;
    handle: string;
    college: HauCollege;
  } | null
): ChatAttachment | undefined {
  if (row.attachment_url && row.attachment_type) {
    return {
      id: `att-${row.id}`,
      type: row.attachment_type,
      name: row.attachment_name || "Attachment",
      sizeLabel: row.attachment_size || undefined,
      previewUrl: row.attachment_url,
      durationSec:
        typeof row.attachment_duration_sec === "number"
          ? row.attachment_duration_sec
          : undefined,
    };
  }
  if (!sharedPostRow) return undefined;
  const sharedIsAnon = Boolean(sharedPostRow.is_anonymous);
  const sharedCollege: HauCollege = sharedAuthor?.college ?? "SOC";
  return {
    id: `att-shared-${row.id}`,
    type: "shared-post",
    name: "Shared HAUmeyt Post",
    sharedPost: {
      postId: sharedPostRow.id,
      authorName: sharedIsAnon
        ? "Anonymous Angelite"
        : sharedAuthor
          ? `${sharedAuthor.first_name} ${sharedAuthor.last_name}`
          : "Verified Angelite",
      authorHandle: sharedIsAnon
        ? `@anon-${sharedCollege.toLowerCase()}`
        : sharedAuthor?.handle ??
          formatEmailToHandle(sharedPostRow.author_email),
      authorCollege: sharedCollege,
      isAnonymous: sharedIsAnon,
      content: sharedPostRow.content,
      campusSpot: sharedPostRow.campus_spot ?? undefined,
    },
  };
}

export async function createMessageMediaSignedUpload(
  userEmail: string,
  contentType: string
): Promise<{
  signedUrl: string;
  publicUrl: string;
  attachmentType: UploadableChatAttachmentType;
} | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const baseMime = contentType.split(";")[0]?.trim().toLowerCase() ?? "";
  const mapping = MESSAGE_MEDIA_EXT_MAP[baseMime];
  if (!mapping) {
    throw new Error("Unsupported message media format.");
  }

  const safeKey = userEmail
    .trim()
    .toLowerCase()
    .split("@")[0]
    .replace(/[^a-z0-9_-]/g, "_");
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const objectPath = `${safeKey || "angelite"}/msg-${uniqueSuffix}.${mapping.ext}`;

  const { data: signedData, error: signedError } = await supabase.storage
    .from("message-media")
    .createSignedUploadUrl(objectPath);

  if (signedError || !signedData?.signedUrl) {
    throw new Error(
      `Failed to prepare message media upload: ${signedError?.message ?? "No upload URL returned"}`
    );
  }

  const { data: publicData } = supabase.storage
    .from("message-media")
    .getPublicUrl(objectPath);

  return {
    signedUrl: signedData.signedUrl,
    publicUrl: publicData.publicUrl,
    attachmentType: mapping.type,
  };
}

export async function createPostMediaSignedUpload(
  userEmail: string,
  contentType: string
): Promise<{
  signedUrl: string;
  publicUrl: string;
  mediaType: PostMediaType;
} | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const normalizedType = contentType.trim().toLowerCase();
  const ext = POST_MEDIA_EXT_MAP[normalizedType];
  if (!ext) {
    throw new Error("Unsupported post media format.");
  }

  const mediaType: PostMediaType = normalizedType.startsWith("video/")
    ? "video"
    : "image";
  const safeKey = userEmail
    .trim()
    .toLowerCase()
    .split("@")[0]
    .replace(/[^a-z0-9_-]/g, "_");
  const objectPath = `${safeKey || "angelite"}/post-${Date.now()}.${ext}`;

  const { data: signedData, error: signedError } = await supabase.storage
    .from("post-media")
    .createSignedUploadUrl(objectPath);

  if (signedError || !signedData?.signedUrl) {
    throw new Error(
      `Failed to prepare media upload: ${signedError?.message ?? "No upload URL returned"}`
    );
  }

  const { data: publicData } = supabase.storage
    .from("post-media")
    .getPublicUrl(objectPath);

  return {
    signedUrl: signedData.signedUrl,
    publicUrl: publicData.publicUrl,
    mediaType,
  };
}

export async function getProfileActivity(
  viewerEmail: string
): Promise<ProfileActivityPayload> {
  const normalized = viewerEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const [profile, allPosts] = await Promise.all([
      ensureProfileExists(normalized),
      listFeedPosts(normalized),
    ]);
    const handleLower = profile.handle.toLowerCase();
    const myPosts = allPosts.filter(
      (post) => post.authorHandle.toLowerCase() === handleLower
    );
    const reposts = allPosts.filter((post) => Boolean(post.repostedByMe));

    const replies: ProfileReplyItem[] = [];
    for (const post of allPosts) {
      for (const reply of post.replies) {
        if (reply.handle.toLowerCase() === handleLower) {
          replies.push({
            id: reply.id,
            postId: post.id,
            postAuthorName: post.isAnonymous
              ? "Anonymous Angelite"
              : post.authorName,
            postExcerpt: post.content,
            replyToHandle: reply.replyToHandle,
            text: reply.text,
            likes: reply.likes,
            createdAt: reply.createdAt,
          });
        }
      }
    }

    const photos: ProfilePhotoItem[] = [];
    for (const post of myPosts) {
      if (post.mediaUrl) {
        photos.push({
          id: `post-${post.id}`,
          targetId: post.id,
          source: "post",
          mediaUrl: post.mediaUrl,
          mediaType: post.mediaType,
          gradient: post.imageGradient ?? "from-[#7B1113] via-rose-800 to-amber-700",
          caption: post.content,
          campusSpot: post.campusSpot,
          createdAt: post.createdAt,
          visibility: post.visibility ?? "public",
        });
      }
    }

    const followingSet = fallbackFollows.get(normalized) ?? new Set<string>();
    const seedSummaries: ProfileConnectionSummary[] = SEED_TAP_STUDENTS.map(
      (stu) => {
        const stuEmail = `${stu.handle.replace(/^@/, "")}@student.hau.edu.ph`.toLowerCase();
        const stuFollows = fallbackFollows.get(stuEmail);
        return {
          email: stuEmail,
          firstName: stu.firstName,
          lastName: stu.lastName,
          handle: stu.handle,
          college: stu.college,
          course: stu.course,
          avatarUrl: stu.avatarUrl,
          isFollowing: followingSet.has(stuEmail),
          followsYou: Boolean(stuFollows?.has(normalized)),
        };
      }
    );

    const followers = seedSummaries.filter((s) => s.followsYou);
    const following = seedSummaries.filter((s) => s.isFollowing);
    const suggestedStudents = seedSummaries.filter((s) => !s.isFollowing);

    return {
      profile,
      stats: {
        postsCount: myPosts.length,
        followersCount: followers.length,
        followingCount: following.length,
      },
      posts: myPosts,
      photos,
      reposts,
      replies,
      followers,
      following,
      suggestedStudents,
    };
  }

  const [
    profile,
    allPosts,
    myPostIdsRes,
    myRepliesRes,
    followsRes,
    profilesRes,
  ] = await Promise.all([
    ensureProfileExists(normalized),
    listFeedPosts(normalized),
    supabase
      .from("posts")
      .select("id")
      .eq("author_email", normalized)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<Array<{ id: string }>>(),
    supabase
      .from("post_replies")
      .select("*")
      .eq("author_email", normalized)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<ReplyRow[]>(),
    supabase
      .from("profile_follows")
      .select("follower_email, following_email")
      .or(`follower_email.eq.${normalized},following_email.eq.${normalized}`)
      .returns<Array<{ follower_email: string; following_email: string }>>(),
    supabase
      .from("profiles")
      .select("*")
      .limit(200)
      .returns<ProfileRow[]>(),
  ]);

  if (myPostIdsRes.error) {
    throw new Error(
      `Failed to load authored posts: ${myPostIdsRes.error.message}`
    );
  }
  if (myRepliesRes.error) {
    throw new Error(
      `Failed to load user replies: ${myRepliesRes.error.message}`
    );
  }
  if (followsRes.error) {
    throw new Error(
      `Failed to load follow relationships: ${followsRes.error.message}`
    );
  }
  if (profilesRes.error) {
    throw new Error(
      `Failed to load student profiles: ${profilesRes.error.message}`
    );
  }

  const myPostIdSet = new Set((myPostIdsRes.data ?? []).map((row) => row.id));
  const myPosts = allPosts.filter((post) => myPostIdSet.has(post.id));
  const reposts = allPosts.filter((post) => Boolean(post.repostedByMe));

  const postById = new Map<string, FeedPost>();
  allPosts.forEach((post) => postById.set(post.id, post));

  const myReplyRows = myRepliesRes.data ?? [];
  const replyLikeCounts = new Map<string, number>();
  const missingReplyIds: string[] = [];

  for (const row of myReplyRows) {
    const parentPost = postById.get(row.post_id);
    const matchingReply = parentPost?.replies.find((r) => r.id === row.id);
    if (matchingReply) {
      replyLikeCounts.set(row.id, matchingReply.likes);
    } else {
      missingReplyIds.push(row.id);
    }
  }

  if (missingReplyIds.length > 0) {
    const { data: replyLikesData, error: replyLikesErr } = await supabase
      .from("post_reply_likes")
      .select("reply_id")
      .in("reply_id", missingReplyIds)
      .returns<Array<{ reply_id: string }>>();

    if (replyLikesErr) {
      throw new Error(
        `Failed to count reply likes: ${replyLikesErr.message}`
      );
    }

    (replyLikesData ?? []).forEach((row) => {
      replyLikeCounts.set(
        row.reply_id,
        (replyLikeCounts.get(row.reply_id) ?? 0) + 1
      );
    });
  }

  const replies: ProfileReplyItem[] = myReplyRows.map((row) => {
    const parentPost = postById.get(row.post_id);
    const matchingReply = parentPost?.replies.find((r) => r.id === row.id);
    return {
      id: row.id,
      postId: row.post_id,
      postAuthorName: parentPost
        ? parentPost.isAnonymous
          ? "Anonymous Angelite"
          : parentPost.authorName
        : "HAUmeyt Post",
      postExcerpt: parentPost?.content ?? "Campus discussion post",
      replyToHandle: matchingReply?.replyToHandle,
      text: row.text,
      likes: replyLikeCounts.get(row.id) ?? 0,
      createdAt: formatRelativeTime(row.created_at),
    };
  });

  const photos: ProfilePhotoItem[] = [];
  myPosts.forEach((post) => {
    if (post.mediaUrl) {
      photos.push({
        id: `post-${post.id}`,
        targetId: post.id,
        source: "post",
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
        gradient:
          post.imageGradient ?? "from-[#7B1113] via-rose-800 to-amber-700",
        caption: post.content,
        campusSpot: post.campusSpot,
        createdAt: post.createdAt,
        visibility: post.visibility ?? "public",
      });
    }
  });

  const followerSet = new Set<string>();
  const followingSet = new Set<string>();
  (followsRes.data ?? []).forEach((row) => {
    const f = row.follower_email.trim().toLowerCase();
    const t = row.following_email.trim().toLowerCase();
    if (!f || !t || f === t) return;
    if (t === normalized) {
      followerSet.add(f);
    }
    if (f === normalized) {
      followingSet.add(t);
    }
  });

  const otherProfiles = (profilesRes.data ?? [])
    .filter((row) => row.email.trim().toLowerCase() !== normalized)
    .map((row): ProfileConnectionSummary => {
      const email = row.email.trim().toLowerCase();
      return {
        email,
        firstName: row.first_name,
        lastName: row.last_name,
        handle: row.handle,
        college: row.college,
        course: row.course,
        avatarUrl: row.avatar_url,
        isFollowing: followingSet.has(email),
        followsYou: followerSet.has(email),
      };
    });

  const followers = otherProfiles.filter((item) => item.followsYou);
  const following = otherProfiles.filter((item) => item.isFollowing);
  const suggestedStudents = otherProfiles
    .filter((item) => !item.isFollowing)
    .slice(0, 15);

  return {
    profile,
    stats: {
      postsCount: myPosts.length,
      followersCount: followerSet.size,
      followingCount: followingSet.size,
    },
    posts: myPosts,
    photos,
    reposts,
    replies,
    followers,
    following,
    suggestedStudents,
  };
}

export async function toggleProfileFollow(
  followerEmail: string,
  targetEmail: string
): Promise<{
  following: boolean;
  followersCount: number;
  followingCount: number;
  targetFollowersCount: number;
  targetFollowingCount: number;
}> {
  const normalizedFollower = followerEmail.trim().toLowerCase();
  const normalizedTarget = targetEmail.trim().toLowerCase();

  if (!normalizedFollower || !normalizedTarget || normalizedFollower === normalizedTarget) {
    throw new Error("You cannot follow yourself.");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    const existingSet =
      fallbackFollows.get(normalizedFollower) ?? new Set<string>();
    let following: boolean;
    if (existingSet.has(normalizedTarget)) {
      existingSet.delete(normalizedTarget);
      following = false;
    } else {
      existingSet.add(normalizedTarget);
      following = true;
    }
    fallbackFollows.set(normalizedFollower, existingSet);

    let followersCount = 0;
    let targetFollowersCount = 0;
    fallbackFollows.forEach((set) => {
      if (set.has(normalizedFollower)) followersCount += 1;
      if (set.has(normalizedTarget)) targetFollowersCount += 1;
    });

    const targetFollowingCount = fallbackFollows.get(normalizedTarget)?.size ?? 0;

    return {
      following,
      followersCount,
      followingCount: existingSet.size,
      targetFollowersCount,
      targetFollowingCount,
    };
  }

  await ensureProfileExists(normalizedFollower);
  const targetProfile = await getProfileByEmail(normalizedTarget);
  if (!targetProfile) {
    throw new Error("Student profile not found.");
  }

  const { data: existingRow, error: lookupError } = await supabase
    .from("profile_follows")
    .select("follower_email")
    .eq("follower_email", normalizedFollower)
    .eq("following_email", normalizedTarget)
    .maybeSingle();

  if (lookupError) {
    throw new Error(`Failed to check follow state: ${lookupError.message}`);
  }

  let following: boolean;
  if (existingRow) {
    const { error: deleteError } = await supabase
      .from("profile_follows")
      .delete()
      .eq("follower_email", normalizedFollower)
      .eq("following_email", normalizedTarget);

    if (deleteError) {
      throw new Error(`Failed to unfollow student: ${deleteError.message}`);
    }
    following = false;
  } else {
    const { error: insertError } = await supabase
      .from("profile_follows")
      .insert({
        follower_email: normalizedFollower,
        following_email: normalizedTarget,
      });

    if (insertError && insertError.code !== "23505") {
      throw new Error(`Failed to follow student: ${insertError.message}`);
    }
    following = true;
  }

  const [
    viewerFollowersRes,
    viewerFollowingRes,
    targetFollowersRes,
    targetFollowingRes,
  ] = await Promise.all([
    supabase
      .from("profile_follows")
      .select("*", { count: "exact", head: true })
      .eq("following_email", normalizedFollower),
    supabase
      .from("profile_follows")
      .select("*", { count: "exact", head: true })
      .eq("follower_email", normalizedFollower),
    supabase
      .from("profile_follows")
      .select("*", { count: "exact", head: true })
      .eq("following_email", normalizedTarget),
    supabase
      .from("profile_follows")
      .select("*", { count: "exact", head: true })
      .eq("follower_email", normalizedTarget),
  ]);

  if (
    viewerFollowersRes.error ||
    viewerFollowingRes.error ||
    targetFollowersRes.error ||
    targetFollowingRes.error
  ) {
    throw new Error("Failed to recount follow metrics.");
  }

  if (following) {
    void createNotification({
      recipientEmail: normalizedTarget,
      actorEmail: normalizedFollower,
      type: "follow",
    }).catch(() => {});
  } else {
    void removeNotification({
      recipientEmail: normalizedTarget,
      actorEmail: normalizedFollower,
      type: "follow",
    }).catch(() => {});
  }

  return {
    following,
    followersCount: viewerFollowersRes.count ?? 0,
    followingCount: viewerFollowingRes.count ?? 0,
    targetFollowersCount: targetFollowersRes.count ?? 0,
    targetFollowingCount: targetFollowingRes.count ?? 0,
  };
}

export async function listShareRecipientsAndThreads(
  viewerEmail: string
): Promise<{ recipients: ShareRecipient[]; threads: ChatThread[] }> {
  const normalized = viewerEmail.trim().toLowerCase();
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const recipients: ShareRecipient[] = SEED_TAP_STUDENTS.map((stu) => ({
      email: `${stu.handle.replace(/^@/, "")}@student.hau.edu.ph`.toLowerCase(),
      firstName: stu.firstName,
      lastName: stu.lastName,
      handle: stu.handle,
      college: stu.college,
      avatarUrl: stu.avatarUrl,
    }));

    const recipientByEmail = new Map<string, ShareRecipient>();
    recipients.forEach((r) => recipientByEmail.set(r.email, r));

    const postById = new Map<string, FeedPost>();
    runtimePosts.forEach((p) => postById.set(p.id, p));

    const grouped = new Map<string, ChatMessage[]>();
    const lastTimestamp = new Map<string, string>();

    fallbackDirectMessages.forEach((msg) => {
      if (msg.senderEmail !== normalized && msg.recipientEmail !== normalized) {
        return;
      }
      const otherEmail =
        msg.senderEmail === normalized ? msg.recipientEmail : msg.senderEmail;
      const other = recipientByEmail.get(otherEmail);
      const sharedPost = msg.sharedPostId ? postById.get(msg.sharedPostId) : undefined;
      const attachment: ChatAttachment | undefined = sharedPost
        ? {
            id: `att-shared-${msg.id}`,
            type: "shared-post",
            name: "Shared HAUmeyt Post",
            sharedPost: {
              postId: sharedPost.id,
              authorName: sharedPost.authorName,
              authorHandle: sharedPost.authorHandle,
              authorCollege: sharedPost.authorCollege,
              isAnonymous: sharedPost.isAnonymous,
              content: sharedPost.content,
              campusSpot: sharedPost.campusSpot,
            },
          }
        : undefined;

      const chatMsg: ChatMessage = {
        id: msg.id,
        senderId: msg.senderEmail === normalized ? "me" : (other?.handle ?? otherEmail),
        text: msg.body,
        sentAt: formatRelativeTime(msg.createdAt),
        attachment,
      };
      const existing = grouped.get(otherEmail) ?? [];
      existing.push(chatMsg);
      grouped.set(otherEmail, existing);
      lastTimestamp.set(otherEmail, msg.createdAt);
    });

    const threads: ChatThread[] = [];
    grouped.forEach((messages, otherEmail) => {
      const other = recipientByEmail.get(otherEmail);
      const latest = messages[messages.length - 1];
      threads.push({
        id: `dm-${otherEmail}`,
        participantName: other
          ? `${other.firstName} ${other.lastName}`
          : otherEmail.split("@")[0] || "Angelite",
        participantHandle: other?.handle ?? formatEmailToHandle(otherEmail),
        participantCollege: other?.college ?? "SOC",
        participantAvatar: other?.avatarUrl ?? "/images/accountant.svg",
        online: true,
        lastMessagePreview:
          latest?.text ||
          (latest?.attachment?.sharedPost
            ? `Shared a post from ${latest.attachment.sharedPost.isAnonymous ? "Anonymous Angelite" : latest.attachment.sharedPost.authorName}`
            : "Shared a HAUmeyt post"),
        lastActive: formatRelativeTime(
          lastTimestamp.get(otherEmail) ?? new Date().toISOString()
        ),
        unreadCount: 0,
        messages,
      });
    });

    return { recipients, threads };
  }

  const [profilesRes, messagesRes, allPosts] = await Promise.all([
    supabase
      .from("profiles")
      .select("*")
      .neq("email", normalized)
      .order("first_name", { ascending: true })
      .limit(50)
      .returns<ProfileRow[]>(),
    supabase
      .from("direct_messages")
      .select("*")
      .or(`sender_email.eq.${normalized},recipient_email.eq.${normalized}`)
      .order("created_at", { ascending: true })
      .limit(200)
      .returns<DirectMessageRow[]>(),
    listFeedPosts(normalized),
  ]);

  if (profilesRes.error) {
    throw new Error(`Failed to fetch classmates: ${profilesRes.error.message}`);
  }
  if (messagesRes.error) {
    throw new Error(`Failed to load direct messages: ${messagesRes.error.message}`);
  }

  const profileByEmail = new Map<string, ProfileRow>();
  const recipients: ShareRecipient[] = (profilesRes.data ?? []).map((row) => {
    profileByEmail.set(row.email, row);
    return {
      email: row.email,
      firstName: row.first_name,
      lastName: row.last_name,
      handle: row.handle,
      college: row.college,
      avatarUrl: row.avatar_url,
    };
  });

  const postById = new Map<string, FeedPost>();
  allPosts.forEach((p) => postById.set(p.id, p));

  const grouped = new Map<string, { messages: ChatMessage[]; lastIso: string }>();
  (messagesRes.data ?? []).forEach((row) => {
    const otherEmail =
      row.sender_email === normalized ? row.recipient_email : row.sender_email;
    const other = profileByEmail.get(otherEmail);
    const sharedPost = row.shared_post_id
      ? postById.get(row.shared_post_id)
      : undefined;

    const attachment: ChatAttachment | undefined =
      row.attachment_url && row.attachment_type
        ? {
            id: `att-${row.id}`,
            type: row.attachment_type,
            name: row.attachment_name || "Attachment",
            sizeLabel: row.attachment_size || undefined,
            previewUrl: row.attachment_url,
            durationSec:
              typeof row.attachment_duration_sec === "number"
                ? row.attachment_duration_sec
                : undefined,
          }
        : sharedPost
          ? {
              id: `att-shared-${row.id}`,
              type: "shared-post",
              name: "Shared HAUmeyt Post",
              sharedPost: {
                postId: sharedPost.id,
                authorName: sharedPost.authorName,
                authorHandle: sharedPost.authorHandle,
                authorCollege: sharedPost.authorCollege,
                isAnonymous: sharedPost.isAnonymous,
                content: sharedPost.content,
                campusSpot: sharedPost.campusSpot,
              },
            }
          : undefined;

    const chatMessage: ChatMessage = {
      id: row.id,
      senderId:
        row.sender_email === normalized ? "me" : (other?.id ?? otherEmail),
      text: row.body,
      sentAt: formatRelativeTime(row.created_at),
      attachment,
    };

    const bucket = grouped.get(otherEmail) ?? {
      messages: [],
      lastIso: row.created_at,
    };
    bucket.messages.push(chatMessage);
    bucket.lastIso = row.created_at;
    grouped.set(otherEmail, bucket);
  });

  const threads: ChatThread[] = Array.from(grouped.entries())
    .sort((a, b) => b[1].lastIso.localeCompare(a[1].lastIso))
    .map(([otherEmail, bucket]) => {
      const other = profileByEmail.get(otherEmail);
      const latest = bucket.messages[bucket.messages.length - 1];
      return {
        id: `dm-${otherEmail}`,
        participantName: other
          ? `${other.first_name} ${other.last_name}`
          : otherEmail.split("@")[0] || "Angelite",
        participantHandle: other?.handle ?? formatEmailToHandle(otherEmail),
        participantCollege: other?.college ?? "SOC",
        participantAvatar: other?.avatar_url ?? "/images/accountant.svg",
        online: true,
        lastMessagePreview: formatLatestMessagePreview(latest),
        lastActive: formatRelativeTime(bucket.lastIso),
        unreadCount: 0,
        messages: bucket.messages,
      };
    });

  return { recipients, threads };
}

export async function getMessagingInbox(
  viewerEmail: string,
  targetHandle?: string | null
): Promise<MessagingInboxPayload & { targetConnection: MessagingConnection | null }> {
  const normalized = viewerEmail.trim().toLowerCase();
  const normalizedTargetSlug = targetHandle
    ? normalizeHandleSlug(targetHandle)
    : "";
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const followingSet = new Set<string>();
    const followerSet = new Set<string>();
    fallbackFollows.forEach((targets, follower) => {
      const f = follower.trim().toLowerCase();
      if (f === normalized) {
        targets.forEach((t) => {
          const tt = t.trim().toLowerCase();
          if (tt !== normalized && !isSeededBotEmail(tt)) followingSet.add(tt);
        });
      } else if (targets.has(normalized) && !isSeededBotEmail(f)) {
        followerSet.add(f);
      }
    });

    const connectedSet = new Set<string>([...followingSet, ...followerSet]);
    const connections: MessagingConnection[] = [];
    const profileByEmail = new Map<string, UserProfile>();

    fallbackProfiles.forEach((p, e) => {
      profileByEmail.set(e.trim().toLowerCase(), p);
    });

    connectedSet.forEach((email) => {
      const p = profileByEmail.get(email);
      if (!p) return;
      connections.push({
        email,
        firstName: p.firstName,
        lastName: p.lastName,
        handle: p.handle,
        college: p.college,
        course: p.course,
        avatarUrl: p.avatarUrl,
        isFollowing: followingSet.has(email),
        followsYou: followerSet.has(email),
      });
    });

    connections.sort((a, b) =>
      `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
    );

    const fallbackMsgById = new Map<string, FallbackDirectMessage>();
    fallbackDirectMessages.forEach((m) => fallbackMsgById.set(m.id, m));

    const grouped = new Map<string, { messages: ChatMessage[]; lastIso: string }>();
    fallbackDirectMessages.forEach((msg) => {
      const s = msg.senderEmail.trim().toLowerCase();
      const r = msg.recipientEmail.trim().toLowerCase();
      if (s !== normalized && r !== normalized) return;
      const otherEmail = s === normalized ? r : s;
      if (isSeededBotEmail(otherEmail)) return;
      const bucket = grouped.get(otherEmail) ?? {
        messages: [],
        lastIso: msg.createdAt,
      };
      const replyTarget = msg.replyToMessageId
        ? fallbackMsgById.get(msg.replyToMessageId)
        : undefined;
      const replyTargetSenderEmail = replyTarget?.senderEmail
        .trim()
        .toLowerCase();
      const replySenderProfile = replyTargetSenderEmail
        ? profileByEmail.get(replyTargetSenderEmail)
        : undefined;
      const replyTo: ChatMessageReplyPreview | undefined = replyTarget
        ? {
            messageId: replyTarget.id,
            senderName:
              replyTargetSenderEmail === normalized
                ? "You"
                : replySenderProfile
                  ? `${replySenderProfile.firstName} ${replySenderProfile.lastName}`.trim()
                  : replyTargetSenderEmail?.split("@")[0] || "Angelite",
            isMe: replyTargetSenderEmail === normalized,
            text: summarizeReplyTarget(
              replyTarget.body,
              replyTarget.attachmentType,
              replyTarget.attachmentName,
              Boolean(replyTarget.sharedPostId)
            ),
            attachmentType: replyTarget.attachmentType ?? undefined,
          }
        : undefined;
      const reactionMap = fallbackDirectMessageReactions.get(msg.id);
      const reactions: ChatMessageReaction[] | undefined =
        reactionMap && reactionMap.size > 0
          ? Array.from(reactionMap.entries()).map(([uEmail, emoji]) => {
              const p = profileByEmail.get(uEmail);
              return {
                emoji,
                userEmail: uEmail,
                userName:
                  uEmail === normalized
                    ? "You"
                    : p
                      ? `${p.firstName} ${p.lastName}`.trim()
                      : uEmail.split("@")[0] || "Angelite",
                isMe: uEmail === normalized,
              };
            })
          : undefined;
      bucket.messages.push({
        id: msg.id,
        senderId: s === normalized ? "me" : otherEmail,
        text: msg.body,
        sentAt: formatRelativeTime(msg.createdAt),
        attachment:
          msg.attachmentUrl && msg.attachmentType
            ? {
                id: `att-${msg.id}`,
                type: msg.attachmentType,
                name: msg.attachmentName || "Attachment",
                sizeLabel: msg.attachmentSize || undefined,
                previewUrl: msg.attachmentUrl,
                durationSec:
                  typeof msg.attachmentDurationSec === "number"
                    ? msg.attachmentDurationSec
                    : undefined,
              }
            : undefined,
        replyTo,
        reactions,
      });
      bucket.lastIso = msg.createdAt;
      grouped.set(otherEmail, bucket);
    });

    const threads: ChatThread[] = Array.from(grouped.entries())
      .sort((a, b) => b[1].lastIso.localeCompare(a[1].lastIso))
      .map(([otherEmail, bucket]) => {
        const other = profileByEmail.get(otherEmail);
        const latest = bucket.messages[bucket.messages.length - 1];
        return {
          id: `dm-${otherEmail}`,
          participantEmail: otherEmail,
          participantName: other
            ? `${other.firstName} ${other.lastName}`
            : otherEmail.split("@")[0] || "Angelite",
          participantHandle: other?.handle ?? formatEmailToHandle(otherEmail),
          participantCollege: other?.college ?? "SOC",
          participantAvatar: other?.avatarUrl ?? "/images/accountant.svg",
          online: false,
          lastMessagePreview: formatLatestMessagePreview(latest),
          lastActive: formatRelativeTime(bucket.lastIso),
          unreadCount: 0,
          messages: bucket.messages,
        };
      });

    const nowMs = Date.now();
    const myNoteRow = fallbackCampusNotes.get(normalized);
    const hasMyNote = Boolean(
      myNoteRow && new Date(myNoteRow.expires_at).getTime() > nowMs
    );
    const myNote = hasMyNote && myNoteRow ? myNoteRow.body : "";
    const myNoteTheme: CampusNoteTheme =
      hasMyNote && myNoteRow
        ? normalizeCampusNoteTheme(myNoteRow.theme)
        : "classic";

    const notes: CampusNoteItem[] = [];
    connectedSet.forEach((email) => {
      const noteRow = fallbackCampusNotes.get(email);
      if (!noteRow || new Date(noteRow.expires_at).getTime() <= nowMs) return;
      const p = profileByEmail.get(email);
      if (!p) return;
      notes.push({
        authorEmail: email,
        authorName: `${p.firstName} ${p.lastName}`,
        firstName: p.firstName,
        handle: p.handle,
        college: p.college,
        avatarUrl: p.avatarUrl,
        body: noteRow.body,
        theme: normalizeCampusNoteTheme(noteRow.theme),
        updatedAt: noteRow.updated_at,
        expiresAt: noteRow.expires_at,
        isMine: false,
      });
    });
    notes.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    let targetConnection: MessagingConnection | null = null;
    if (normalizedTargetSlug) {
      for (const p of profileByEmail.values()) {
        const email = p.email.trim().toLowerCase();
        if (email === normalized || isSeededBotEmail(email)) continue;
        if (normalizeHandleSlug(p.handle) === normalizedTargetSlug) {
          targetConnection = {
            email,
            firstName: p.firstName,
            lastName: p.lastName,
            handle: p.handle,
            college: p.college,
            course: p.course,
            avatarUrl: p.avatarUrl,
            isFollowing: followingSet.has(email),
            followsYou: followerSet.has(email),
          };
          break;
        }
      }
    }

    return { threads, connections, notes, myNote, myNoteTheme, targetConnection };
  }

  const nowIso = new Date().toISOString();

  const [followsRes, messagesRes] = await Promise.all([
    supabase
      .from("profile_follows")
      .select("follower_email, following_email")
      .or(`follower_email.eq.${normalized},following_email.eq.${normalized}`)
      .returns<Array<{ follower_email: string; following_email: string }>>(),
    supabase
      .from("direct_messages")
      .select("id, sender_email, recipient_email, body, shared_post_id, is_read, created_at")
      .or(`sender_email.eq.${normalized},recipient_email.eq.${normalized}`)
      .order("created_at", { ascending: true })
      .limit(300)
      .returns<DirectMessageRow[]>(),
  ]);

  if (followsRes.error) {
    throw new Error(`Failed to load connections: ${followsRes.error.message}`);
  }
  if (messagesRes.error) {
    throw new Error(`Failed to load messages: ${messagesRes.error.message}`);
  }

  const followingSet = new Set<string>();
  const followerSet = new Set<string>();
  for (const row of followsRes.data ?? []) {
    const f = row.follower_email.trim().toLowerCase();
    const t = row.following_email.trim().toLowerCase();
    if (!f || !t || f === t) continue;
    if (f === normalized && !isSeededBotEmail(t)) followingSet.add(t);
    if (t === normalized && !isSeededBotEmail(f)) followerSet.add(f);
  }

  const connectedSet = new Set<string>([...followingSet, ...followerSet]);
  const realMessages = (messagesRes.data ?? []).filter((row) => {
    const s = row.sender_email.trim().toLowerCase();
    const r = row.recipient_email.trim().toLowerCase();
    const other = s === normalized ? r : s;
    return Boolean(other) && other !== normalized && !isSeededBotEmail(other);
  });

  // Only fetch the specific shared posts referenced in this user's DMs.
  const sharedPostIds = Array.from(
    new Set(
      realMessages
        .map((row) => row.shared_post_id)
        .filter((id): id is string => Boolean(id && UUID_REGEX.test(id)))
    )
  );

  interface SharedPostMiniRow {
    id: string;
    author_email: string;
    is_anonymous: boolean | null;
    content: string;
    campus_spot: string | null;
  }

  const realMessageIds = realMessages
    .map((row) => row.id)
    .filter((id) => Boolean(id && UUID_REGEX.test(id)));

  const [sharedPostsRes, reactionsRes] = await Promise.all([
    sharedPostIds.length > 0
      ? supabase
          .from("posts")
          .select("id, author_email, is_anonymous, content, campus_spot")
          .in("id", sharedPostIds)
          .returns<SharedPostMiniRow[]>()
      : Promise.resolve({ data: [] as SharedPostMiniRow[], error: null }),
    realMessageIds.length > 0
      ? supabase
          .from("direct_message_reactions")
          .select("message_id, user_email, emoji, created_at")
          .in("message_id", realMessageIds)
          .order("created_at", { ascending: true })
          .returns<DirectMessageReactionRow[]>()
      : Promise.resolve({
          data: [] as DirectMessageReactionRow[],
          error: null,
        }),
  ]);

  const sharedPostRowById = new Map<string, SharedPostMiniRow>();
  const rowById = new Map<string, DirectMessageRow>();
  const profileEmailsSet = new Set<string>([normalized, ...connectedSet]);
  realMessages.forEach((row) => {
    rowById.set(row.id, row);
    const s = row.sender_email.trim().toLowerCase();
    const r = row.recipient_email.trim().toLowerCase();
    profileEmailsSet.add(s === normalized ? r : s);
  });
  (sharedPostsRes.data ?? []).forEach((p) => {
    sharedPostRowById.set(p.id, p);
    if (p.author_email) {
      profileEmailsSet.add(p.author_email.trim().toLowerCase());
    }
  });
  (reactionsRes.data ?? []).forEach((rx) => {
    if (rx.user_email) {
      profileEmailsSet.add(rx.user_email.trim().toLowerCase());
    }
  });

  interface LightProfileRow {
    id: string;
    email: string;
    first_name: string;
    last_name: string;
    handle: string;
    college: HauCollege;
    course: string;
    avatar_url: string;
  }

  const LIGHT_PROFILE_COLS =
    "id, email, first_name, last_name, handle, college, course, avatar_url";
  const profileEmails = Array.from(profileEmailsSet);
  const noteEmails = Array.from(new Set<string>([normalized, ...connectedSet]));

  const [profilesRes, notesRes, targetLookupRes] = await Promise.all([
    profileEmails.length > 0
      ? supabase
          .from("profiles")
          .select(LIGHT_PROFILE_COLS)
          .in("email", profileEmails)
          .returns<LightProfileRow[]>()
      : Promise.resolve({ data: [] as LightProfileRow[], error: null }),
    noteEmails.length > 0
      ? supabase
          .from("campus_notes")
          .select("author_email, body, theme, updated_at, expires_at")
          .in("author_email", noteEmails)
          .gt("expires_at", nowIso)
          .order("updated_at", { ascending: false })
          .returns<CampusNoteRow[]>()
      : Promise.resolve({ data: [] as CampusNoteRow[], error: null }),
    normalizedTargetSlug && /^[a-z0-9._-]+$/.test(normalizedTargetSlug)
      ? supabase
          .from("profiles")
          .select(LIGHT_PROFILE_COLS)
          .ilike("handle", `@${normalizedTargetSlug}`)
          .maybeSingle<LightProfileRow>()
      : Promise.resolve({ data: null as LightProfileRow | null, error: null }),
  ]);

  if (profilesRes.error) {
    throw new Error(`Failed to load Angelite profiles: ${profilesRes.error.message}`);
  }
  if (notesRes.error) {
    throw new Error(`Failed to load Campus Notes: ${notesRes.error.message}`);
  }

  const profileByEmail = new Map<string, LightProfileRow>();
  for (const row of profilesRes.data ?? []) {
    profileByEmail.set(row.email.trim().toLowerCase(), row);
  }

  const connections: MessagingConnection[] = [];
  connectedSet.forEach((email) => {
    const row = profileByEmail.get(email);
    if (!row || isSeededBotEmail(email)) return;
    connections.push({
      email,
      firstName: row.first_name,
      lastName: row.last_name,
      handle: row.handle,
      college: row.college,
      course: row.course,
      avatarUrl: row.avatar_url,
      isFollowing: followingSet.has(email),
      followsYou: followerSet.has(email),
    });
  });

  connections.sort((a, b) =>
    `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`)
  );

  const reactionsByMessageId = new Map<string, ChatMessageReaction[]>();
  for (const rx of reactionsRes.data ?? []) {
    const uEmail = rx.user_email.trim().toLowerCase();
    const reactor = profileByEmail.get(uEmail);
    const list = reactionsByMessageId.get(rx.message_id) ?? [];
    list.push({
      emoji: rx.emoji,
      userEmail: uEmail,
      userName:
        uEmail === normalized
          ? "You"
          : reactor
            ? `${reactor.first_name} ${reactor.last_name}`.trim()
            : uEmail.split("@")[0] || "Angelite",
      isMe: uEmail === normalized,
    });
    reactionsByMessageId.set(rx.message_id, list);
  }

  const grouped = new Map<
    string,
    { messages: ChatMessage[]; lastIso: string; unreadCount: number }
  >();

  for (const row of realMessages) {
    const s = row.sender_email.trim().toLowerCase();
    const r = row.recipient_email.trim().toLowerCase();
    const otherEmail = s === normalized ? r : s;
    const other = profileByEmail.get(otherEmail);
    const sharedPostRow = row.shared_post_id
      ? sharedPostRowById.get(row.shared_post_id)
      : undefined;
    const sharedAuthor = sharedPostRow
      ? profileByEmail.get(sharedPostRow.author_email.trim().toLowerCase())
      : undefined;

    const attachment = hydrateMessageRowAttachment(
      row,
      sharedPostRow,
      sharedAuthor
    );

    const replyTarget = row.reply_to_message_id
      ? rowById.get(row.reply_to_message_id)
      : undefined;
    const replySenderEmail = replyTarget?.sender_email.trim().toLowerCase();
    const replySender = replySenderEmail
      ? profileByEmail.get(replySenderEmail)
      : undefined;
    const replyTo: ChatMessageReplyPreview | undefined = replyTarget
      ? {
          messageId: replyTarget.id,
          senderName:
            replySenderEmail === normalized
              ? "You"
              : replySender
                ? `${replySender.first_name} ${replySender.last_name}`.trim()
                : replySenderEmail?.split("@")[0] || "Angelite",
          isMe: replySenderEmail === normalized,
          text: summarizeReplyTarget(
            replyTarget.body,
            replyTarget.attachment_type,
            replyTarget.attachment_name,
            Boolean(replyTarget.shared_post_id)
          ),
          attachmentType:
            replyTarget.attachment_type ??
            (replyTarget.shared_post_id ? "shared-post" : undefined),
        }
      : undefined;
    const reactions = reactionsByMessageId.get(row.id);

    const chatMessage: ChatMessage = {
      id: row.id,
      senderId: s === normalized ? "me" : (other?.id ?? otherEmail),
      text: row.body,
      sentAt: formatRelativeTime(row.created_at),
      attachment,
      replyTo,
      reactions: reactions && reactions.length > 0 ? reactions : undefined,
    };

    const bucket = grouped.get(otherEmail) ?? {
      messages: [],
      lastIso: row.created_at,
      unreadCount: 0,
    };
    bucket.messages.push(chatMessage);
    bucket.lastIso = row.created_at;
    if (r === normalized && !row.is_read) {
      bucket.unreadCount += 1;
    }
    grouped.set(otherEmail, bucket);
  }

  const threads: ChatThread[] = Array.from(grouped.entries())
    .sort((a, b) => b[1].lastIso.localeCompare(a[1].lastIso))
    .map(([otherEmail, bucket]) => {
      const other = profileByEmail.get(otherEmail);
      const latest = bucket.messages[bucket.messages.length - 1];
      return {
        id: `dm-${otherEmail}`,
        participantEmail: otherEmail,
        participantName: other
          ? `${other.first_name} ${other.last_name}`
          : otherEmail.split("@")[0] || "Angelite",
        participantHandle: other?.handle ?? formatEmailToHandle(otherEmail),
        participantCollege: other?.college ?? "SOC",
        participantAvatar: other?.avatar_url ?? "/images/accountant.svg",
        online: false,
        lastMessagePreview: formatLatestMessagePreview(latest),
        lastActive: formatRelativeTime(bucket.lastIso),
        unreadCount: bucket.unreadCount,
        messages: bucket.messages,
      };
    });

  let myNote = "";
  let myNoteTheme: CampusNoteTheme = "classic";
  const notes: CampusNoteItem[] = [];
  for (const noteRow of notesRes.data ?? []) {
    const email = noteRow.author_email.trim().toLowerCase();
    if (email === normalized) {
      myNote = noteRow.body;
      myNoteTheme = normalizeCampusNoteTheme(noteRow.theme);
      continue;
    }
    if (isSeededBotEmail(email) || !connectedSet.has(email)) continue;
    const author = profileByEmail.get(email);
    if (!author) continue;
    notes.push({
      authorEmail: email,
      authorName: `${author.first_name} ${author.last_name}`,
      firstName: author.first_name,
      handle: author.handle,
      college: author.college,
      avatarUrl: author.avatar_url,
      body: noteRow.body,
      theme: normalizeCampusNoteTheme(noteRow.theme),
      updatedAt: noteRow.updated_at,
      expiresAt: noteRow.expires_at,
      isMine: false,
    });
  }

  let targetConnection: MessagingConnection | null = null;
  if (normalizedTargetSlug) {
    let targetRow = targetLookupRes.data;
    if (!targetRow && /^[a-z0-9._-]+$/.test(normalizedTargetSlug)) {
      const retry = await supabase
        .from("profiles")
        .select("*")
        .ilike("handle", normalizedTargetSlug)
        .maybeSingle<ProfileRow>();
      targetRow = retry.data;
    }
    if (targetRow) {
      const email = targetRow.email.trim().toLowerCase();
      if (email !== normalized && !isSeededBotEmail(email)) {
        targetConnection = {
          email,
          firstName: targetRow.first_name,
          lastName: targetRow.last_name,
          handle: targetRow.handle,
          college: targetRow.college,
          course: targetRow.course,
          avatarUrl: targetRow.avatar_url,
          isFollowing: followingSet.has(email),
          followsYou: followerSet.has(email),
        };
      }
    }
  }

  return { threads, connections, notes, myNote, myNoteTheme, targetConnection };
}

export async function sendDirectMessage(input: {
  senderEmail: string;
  recipientEmail: string;
  body: string;
  attachment?: SendMessageAttachmentInput | null;
  replyToMessageId?: string | null;
}): Promise<{ message: ChatMessage; participantEmail: string }> {
  const sender = input.senderEmail.trim().toLowerCase();
  const recipient = input.recipientEmail.trim().toLowerCase();
  const body = input.body.trim().slice(0, 1000);
  const rawAtt = input.attachment ?? null;
  const rawReplyId = input.replyToMessageId?.trim() || null;

  if (!sender || !recipient) {
    throw new Error("Sender and recipient are required.");
  }
  if (sender === recipient) {
    throw new Error("You cannot message your own account.");
  }
  if (isSeededBotEmail(recipient)) {
    throw new Error("Messaging is only available for real Angelite accounts.");
  }

  const supabase = getSupabaseAdmin();

  let cleanAtt: {
    url: string;
    type: UploadableChatAttachmentType;
    name: string;
    sizeLabel?: string;
    durationSec?: number;
  } | null = null;

  if (rawAtt && rawAtt.url) {
    const trimmedUrl = rawAtt.url.trim();
    if (!VALID_UPLOADABLE_ATTACHMENT_TYPES.has(rawAtt.type)) {
      throw new Error("Unsupported attachment type.");
    }
    const isHttps = trimmedUrl.startsWith("https://");
    const isAllowedDataUrl = !supabase && trimmedUrl.startsWith("data:");
    if (!isHttps && !isAllowedDataUrl) {
      throw new Error("Invalid attachment URL.");
    }
    const safeName = (rawAtt.name || "Attachment").trim().slice(0, 140);
    const safeSize = rawAtt.sizeLabel
      ? rawAtt.sizeLabel.trim().slice(0, 32)
      : undefined;
    const safeDuration =
      typeof rawAtt.durationSec === "number" &&
      Number.isFinite(rawAtt.durationSec)
        ? Math.min(300, Math.max(0, Math.round(rawAtt.durationSec)))
        : undefined;

    cleanAtt = {
      url: trimmedUrl,
      type: rawAtt.type,
      name: safeName || "Attachment",
      sizeLabel: safeSize,
      durationSec: safeDuration,
    };
  }

  if (!body && !cleanAtt) {
    throw new Error("Message or attachment is required.");
  }

  if (!supabase) {
    const nowIso = new Date().toISOString();
    const id = `dm-msg-${Date.now()}-${fallbackDirectMessages.length + 1}`;
    const replyTarget = rawReplyId
      ? fallbackDirectMessages.find(
          (m) =>
            m.id === rawReplyId &&
            ((m.senderEmail.toLowerCase() === sender &&
              m.recipientEmail.toLowerCase() === recipient) ||
              (m.senderEmail.toLowerCase() === recipient &&
                m.recipientEmail.toLowerCase() === sender))
        )
      : undefined;
    fallbackDirectMessages.push({
      id,
      senderEmail: sender,
      recipientEmail: recipient,
      body,
      sharedPostId: null,
      replyToMessageId: replyTarget?.id ?? null,
      attachmentUrl: cleanAtt?.url ?? null,
      attachmentType: cleanAtt?.type ?? null,
      attachmentName: cleanAtt?.name ?? null,
      attachmentSize: cleanAtt?.sizeLabel ?? null,
      attachmentDurationSec: cleanAtt?.durationSec ?? null,
      createdAt: nowIso,
    });
    const replyProfile = replyTarget
      ? fallbackProfiles.get(replyTarget.senderEmail.toLowerCase())
      : undefined;
    const replyTo: ChatMessageReplyPreview | undefined = replyTarget
      ? {
          messageId: replyTarget.id,
          senderName:
            replyTarget.senderEmail.toLowerCase() === sender
              ? "You"
              : replyProfile
                ? `${replyProfile.firstName} ${replyProfile.lastName}`.trim()
                : replyTarget.senderEmail.split("@")[0] || "Angelite",
          isMe: replyTarget.senderEmail.toLowerCase() === sender,
          text: summarizeReplyTarget(
            replyTarget.body,
            replyTarget.attachmentType,
            replyTarget.attachmentName,
            Boolean(replyTarget.sharedPostId)
          ),
          attachmentType: replyTarget.attachmentType ?? undefined,
        }
      : undefined;
    return {
      participantEmail: recipient,
      message: {
        id,
        senderId: "me",
        text: body,
        sentAt: formatRelativeTime(nowIso),
        attachment: cleanAtt
          ? {
              id: `att-${id}`,
              type: cleanAtt.type,
              name: cleanAtt.name,
              sizeLabel: cleanAtt.sizeLabel,
              previewUrl: cleanAtt.url,
              durationSec: cleanAtt.durationSec,
            }
          : undefined,
        replyTo,
      },
    };
  }

  await ensureProfileExists(sender);
  const recipientProfile = await getProfileByEmail(recipient);
  if (!recipientProfile) {
    throw new Error("Recipient Angelite profile not found.");
  }

  let validatedReplyTarget: DirectMessageRow | null = null;
  if (rawReplyId && UUID_REGEX.test(rawReplyId)) {
    const { data: targetRow } = await supabase
      .from("direct_messages")
      .select(
        "id, sender_email, recipient_email, body, shared_post_id, attachment_type, attachment_name"
      )
      .eq("id", rawReplyId)
      .maybeSingle<DirectMessageRow>();

    if (targetRow) {
      const ts = targetRow.sender_email.trim().toLowerCase();
      const tr = targetRow.recipient_email.trim().toLowerCase();
      const belongsToPair =
        (ts === sender && tr === recipient) ||
        (ts === recipient && tr === sender);
      if (belongsToPair) {
        validatedReplyTarget = targetRow;
      }
    }
  }

  const { data, error } = await supabase
    .from("direct_messages")
    .insert({
      sender_email: sender,
      recipient_email: recipient,
      body,
      shared_post_id: null,
      reply_to_message_id: validatedReplyTarget?.id ?? null,
      attachment_url: cleanAtt?.url ?? null,
      attachment_type: cleanAtt?.type ?? null,
      attachment_name: cleanAtt?.name ?? null,
      attachment_size: cleanAtt?.sizeLabel ?? null,
      attachment_duration_sec: cleanAtt?.durationSec ?? null,
      is_read: false,
    })
    .select("*")
    .single<DirectMessageRow>();

  if (error || !data) {
    throw new Error(error?.message || "Failed to send message.");
  }

  const replyTo: ChatMessageReplyPreview | undefined = validatedReplyTarget
    ? {
        messageId: validatedReplyTarget.id,
        senderName:
          validatedReplyTarget.sender_email.trim().toLowerCase() === sender
            ? "You"
            : `${recipientProfile.firstName} ${recipientProfile.lastName}`.trim(),
        isMe:
          validatedReplyTarget.sender_email.trim().toLowerCase() === sender,
        text: summarizeReplyTarget(
          validatedReplyTarget.body,
          validatedReplyTarget.attachment_type,
          validatedReplyTarget.attachment_name,
          Boolean(validatedReplyTarget.shared_post_id)
        ),
        attachmentType:
          validatedReplyTarget.attachment_type ??
          (validatedReplyTarget.shared_post_id ? "shared-post" : undefined),
      }
    : undefined;

  const senderProfileForPush = await getProfileByEmail(sender).catch(() => null);
  const pushSenderName = senderProfileForPush
    ? `${senderProfileForPush.firstName} ${senderProfileForPush.lastName}`.trim()
    : sender.split("@")[0] || "Angelite";
  const pushSenderHandle =
    senderProfileForPush?.handle ?? formatEmailToHandle(sender);
  const pushBody =
    body ||
    (cleanAtt?.type === "image"
      ? "Sent a photo"
      : cleanAtt?.type === "video"
        ? "Sent a video"
        : cleanAtt?.type === "audio"
          ? "Sent a voice message"
          : cleanAtt?.type === "document"
            ? `Sent a file: ${cleanAtt.name}`
            : "Sent you a message");

  void dispatchPushToUser(recipient, {
    title: pushSenderName,
    body: pushBody,
    url: `/messages?to=${encodeURIComponent(pushSenderHandle)}`,
    tag: `dm-${sender}`,
  }).catch(() => undefined);

  return {
    participantEmail: recipient,
    message: {
      id: data.id,
      senderId: "me",
      text: data.body,
      sentAt: formatRelativeTime(data.created_at),
      attachment: hydrateMessageRowAttachment(data),
      replyTo,
    },
  };
}

export async function toggleDirectMessageReaction(input: {
  userEmail: string;
  messageId: string;
  emoji: string;
}): Promise<{ messageId: string; reactions: ChatMessageReaction[] }> {
  const userEmail = input.userEmail.trim().toLowerCase();
  const messageId = input.messageId.trim();
  const emoji = input.emoji.trim();

  if (!userEmail || !messageId) {
    throw new Error("User and message ID are required.");
  }
  if (!emoji || emoji.length > 16) {
    throw new Error("Please choose a valid reaction emoji.");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    const target = fallbackDirectMessages.find((m) => m.id === messageId);
    if (!target) {
      throw new Error("Message not found.");
    }
    const ts = target.senderEmail.trim().toLowerCase();
    const tr = target.recipientEmail.trim().toLowerCase();
    if (ts !== userEmail && tr !== userEmail) {
      throw new Error("You cannot react to this message.");
    }
    const rxMap =
      fallbackDirectMessageReactions.get(messageId) ??
      new Map<string, string>();
    if (rxMap.get(userEmail) === emoji) {
      rxMap.delete(userEmail);
    } else {
      rxMap.set(userEmail, emoji);
    }
    fallbackDirectMessageReactions.set(messageId, rxMap);

    const reactions: ChatMessageReaction[] = Array.from(rxMap.entries()).map(
      ([uEmail, e]) => {
        const p = fallbackProfiles.get(uEmail);
        return {
          emoji: e,
          userEmail: uEmail,
          userName:
            uEmail === userEmail
              ? "You"
              : p
                ? `${p.firstName} ${p.lastName}`.trim()
                : uEmail.split("@")[0] || "Angelite",
          isMe: uEmail === userEmail,
        };
      }
    );
    return { messageId, reactions };
  }

  if (!UUID_REGEX.test(messageId)) {
    throw new Error("Invalid message ID.");
  }

  const { data: messageRow, error: msgErr } = await supabase
    .from("direct_messages")
    .select("id, sender_email, recipient_email")
    .eq("id", messageId)
    .maybeSingle<{
      id: string;
      sender_email: string;
      recipient_email: string;
    }>();

  if (msgErr || !messageRow) {
    throw new Error("Message not found.");
  }

  const s = messageRow.sender_email.trim().toLowerCase();
  const r = messageRow.recipient_email.trim().toLowerCase();
  if (s !== userEmail && r !== userEmail) {
    throw new Error("You cannot react to this message.");
  }

  const { data: existing } = await supabase
    .from("direct_message_reactions")
    .select("emoji")
    .eq("message_id", messageId)
    .eq("user_email", userEmail)
    .maybeSingle<{ emoji: string }>();

  let addedOrChanged = false;
  if (existing && existing.emoji === emoji) {
    const { error: delErr } = await supabase
      .from("direct_message_reactions")
      .delete()
      .eq("message_id", messageId)
      .eq("user_email", userEmail);
    if (delErr) {
      throw new Error(delErr.message || "Failed to remove reaction.");
    }
  } else {
    const { error: upsertErr } = await supabase
      .from("direct_message_reactions")
      .upsert(
        {
          message_id: messageId,
          user_email: userEmail,
          emoji,
        },
        { onConflict: "message_id,user_email" }
      );
    if (upsertErr) {
      throw new Error(upsertErr.message || "Failed to save reaction.");
    }
    addedOrChanged = true;
  }

  const { data: allRows, error: listErr } = await supabase
    .from("direct_message_reactions")
    .select("message_id, user_email, emoji, created_at")
    .eq("message_id", messageId)
    .order("created_at", { ascending: true })
    .returns<DirectMessageReactionRow[]>();

  if (listErr) {
    throw new Error(listErr.message || "Failed to refresh reactions.");
  }

  const emails = Array.from(
    new Set((allRows ?? []).map((row) => row.user_email.trim().toLowerCase()))
  );
  const { data: profileRows } =
    emails.length > 0
      ? await supabase
          .from("profiles")
          .select("email, first_name, last_name")
          .in("email", emails)
          .returns<{ email: string; first_name: string; last_name: string }[]>()
      : { data: [] as { email: string; first_name: string; last_name: string }[] };

  const nameByEmail = new Map<string, string>();
  for (const p of profileRows ?? []) {
    nameByEmail.set(
      p.email.trim().toLowerCase(),
      `${p.first_name} ${p.last_name}`.trim()
    );
  }

  const reactions: ChatMessageReaction[] = (allRows ?? []).map((row) => {
    const uEmail = row.user_email.trim().toLowerCase();
    return {
      emoji: row.emoji,
      userEmail: uEmail,
      userName:
        uEmail === userEmail
          ? "You"
          : nameByEmail.get(uEmail) || uEmail.split("@")[0] || "Angelite",
      isMe: uEmail === userEmail,
    };
  });

  if (addedOrChanged) {
    const otherEmail = s === userEmail ? r : s;
    if (otherEmail && otherEmail !== userEmail) {
      const reactorName =
        nameByEmail.get(userEmail) || userEmail.split("@")[0] || "Someone";
      const reactorHandle = formatEmailToHandle(userEmail);
      void dispatchPushToUser(otherEmail, {
        title: "HAUmeyt",
        body: `${reactorName} reacted ${emoji} to your message`,
        url: `/messages?to=${encodeURIComponent(reactorHandle)}`,
        tag: `dm-react-${messageId}`,
      }).catch(() => undefined);
    }
  }

  return { messageId, reactions };
}

export async function markDirectMessagesRead(
  viewerEmail: string,
  senderEmail: string
): Promise<void> {
  const viewer = viewerEmail.trim().toLowerCase();
  const sender = senderEmail.trim().toLowerCase();
  if (!viewer || !sender || viewer === sender) return;

  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  await supabase
    .from("direct_messages")
    .update({ is_read: true })
    .eq("recipient_email", viewer)
    .eq("sender_email", sender)
    .eq("is_read", false);
}

export async function upsertCampusNote(
  authorEmail: string,
  rawBody: string,
  rawTheme?: CampusNoteTheme
): Promise<{ body: string; theme: CampusNoteTheme }> {
  const author = authorEmail.trim().toLowerCase();
  const body = rawBody.trim().slice(0, 60);
  const theme = normalizeCampusNoteTheme(rawTheme);
  if (!author) {
    throw new Error("Authentication required.");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    if (!body) {
      fallbackCampusNotes.delete(author);
      return { body: "", theme: "classic" };
    }
    const now = new Date();
    const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    fallbackCampusNotes.set(author, {
      author_email: author,
      body,
      theme,
      updated_at: now.toISOString(),
      expires_at: expires.toISOString(),
    });
    return { body, theme };
  }

  await ensureProfileExists(author);

  if (!body) {
    const { error } = await supabase
      .from("campus_notes")
      .delete()
      .eq("author_email", author);
    if (error) {
      throw new Error(`Failed to clear Campus Note: ${error.message}`);
    }
    return { body: "", theme: "classic" };
  }

  const now = new Date();
  const expires = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  const { error } = await supabase.from("campus_notes").upsert(
    {
      author_email: author,
      body,
      theme,
      updated_at: now.toISOString(),
      expires_at: expires.toISOString(),
    },
    { onConflict: "author_email" }
  );

  if (error) {
    throw new Error(`Failed to save Campus Note: ${error.message}`);
  }

  return { body, theme };
}

export async function sharePostToDirectMessage(
  senderEmail: string,
  input: {
    recipientEmail: string;
    postId: string;
    note?: string;
  }
): Promise<{ messageId: string }> {
  const normalizedSender = senderEmail.trim().toLowerCase();
  const normalizedRecipient = input.recipientEmail.trim().toLowerCase();
  const body = (input.note ?? "").trim().slice(0, 280);
  const postId = input.postId.trim();

  if (
    !normalizedSender ||
    !normalizedRecipient ||
    normalizedSender === normalizedRecipient
  ) {
    throw new Error("Choose a different HAU classmate to share with.");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    const id = `dm-msg-${Date.now()}-${fallbackDirectMessages.length + 1}`;
    fallbackDirectMessages.push({
      id,
      senderEmail: normalizedSender,
      recipientEmail: normalizedRecipient,
      body,
      sharedPostId: postId || null,
      createdAt: new Date().toISOString(),
    });
    return { messageId: id };
  }

  await ensureProfileExists(normalizedSender);
  const recipientProfile = await getProfileByEmail(normalizedRecipient);
  if (!recipientProfile) {
    throw new Error("Recipient classmate profile not found.");
  }

  const validPostUuid = UUID_REGEX.test(postId) ? postId : null;
  const { data, error } = await supabase
    .from("direct_messages")
    .insert({
      sender_email: normalizedSender,
      recipient_email: normalizedRecipient,
      body,
      shared_post_id: validPostUuid,
    })
    .select("id")
    .single<{ id: string }>();

  if (error || !data) {
    throw new Error(
      `Failed to share post to chat: ${error?.message ?? "No data returned"}`
    );
  }

  return { messageId: data.id };
}

// ============================================================================
// Server-Side In-Memory OTP Challenge Store (Single-use, 5-minute TTL)
// ============================================================================

export interface OtpChallengeRecord {
  email: string;
  codeHash: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
}

const globalForOtp = globalThis as unknown as {
  __haumeytOtpStore?: Map<string, OtpChallengeRecord>;
};

const otpStore =
  globalForOtp.__haumeytOtpStore ?? new Map<string, OtpChallengeRecord>();

if (!globalForOtp.__haumeytOtpStore) {
  globalForOtp.__haumeytOtpStore = otpStore;
}

export function storeOtpChallenge(
  email: string,
  codeHash: string,
  ttlMs = 5 * 60 * 1000
): OtpChallengeRecord {
  const now = Date.now();
  const normalized = email.trim().toLowerCase();
  const record: OtpChallengeRecord = {
    email: normalized,
    codeHash,
    expiresAt: now + ttlMs,
    createdAt: now,
    attempts: 0,
  };
  otpStore.set(normalized, record);
  return record;
}

export function getOtpChallenge(email: string): OtpChallengeRecord | null {
  return otpStore.get(email.trim().toLowerCase()) ?? null;
}

export function incrementOtpAttempts(email: string): number {
  const normalized = email.trim().toLowerCase();
  const existing = otpStore.get(normalized);
  if (!existing) return 0;
  existing.attempts += 1;
  otpStore.set(normalized, existing);
  return existing.attempts;
}

export function deleteOtpChallenge(email: string): void {
  otpStore.delete(email.trim().toLowerCase());
}

export async function listMusicTwinsForViewer(
  viewerEmail?: string | null
): Promise<{
  unlocked: boolean;
  viewerProfile: UserProfile | null;
  twins: MusicTwinProfile[];
}> {
  const normalizedViewer = viewerEmail?.trim().toLowerCase() ?? null;
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const viewerProfile = normalizedViewer
      ? fallbackProfiles.get(normalizedViewer) ?? null
      : null;
    const unlocked = isMusicCardSetupComplete(viewerProfile);
    const followingSet = normalizedViewer
      ? fallbackFollows.get(normalizedViewer) ?? new Set<string>()
      : new Set<string>();

    const twins: MusicTwinProfile[] = SEED_MUSIC_TWINS.map((twin) => {
      const twinEmail = `${twin.handle.replace(/^@/, "")}@student.hau.edu.ph`.toLowerCase();
      return {
        ...twin,
        email: twinEmail,
        matchPercent: unlocked ? twin.matchPercent : -1,
        connected: followingSet.has(twinEmail) || twin.connected,
      };
    });
    return { unlocked, viewerProfile, twins };
  }

  const [viewerRowRes, candidatesRes, followsRes] = await Promise.all([
    normalizedViewer
      ? supabase
          .from("profiles")
          .select("*")
          .eq("email", normalizedViewer)
          .maybeSingle<ProfileRow>()
      : Promise.resolve({ data: null as ProfileRow | null, error: null }),
    supabase
      .from("profiles")
      .select("*")
      .limit(60)
      .returns<ProfileRow[]>(),
    normalizedViewer
      ? supabase
          .from("profile_follows")
          .select("following_email")
          .eq("follower_email", normalizedViewer)
          .returns<Array<{ following_email: string }>>()
      : Promise.resolve({
          data: [] as Array<{ following_email: string }>,
          error: null,
        }),
  ]);

  if (candidatesRes.error) {
    throw new Error(
      `Failed to load Music Twin profiles: ${candidatesRes.error.message}`
    );
  }

  const viewerProfile = viewerRowRes.data
    ? mapProfileRow(viewerRowRes.data)
    : null;
  const unlocked = isMusicCardSetupComplete(viewerProfile);
  const viewerCard =
    viewerProfile && unlocked ? buildDefaultMusicCard(viewerProfile) : null;

  const followingSet = new Set(
    (followsRes.data ?? []).map((row) => row.following_email.toLowerCase())
  );

  const candidateRows = (candidatesRes.data ?? []).filter((row) => {
    const emailLower = row.email.trim().toLowerCase();
    if (normalizedViewer && emailLower === normalizedViewer) return false;
    const hasCard = Boolean(row.music_card?.topTrack?.title?.trim());
    const hasTracks =
      Array.isArray(row.top_tracks) &&
      row.top_tracks.some((t) => Boolean(t?.trim()));
    return hasCard || hasTracks;
  });

  const twins: MusicTwinProfile[] = candidateRows.map((row) => {
    const candidate = mapProfileRow(row);
    const candidateCard = buildDefaultMusicCard(candidate);
    const provider: MusicTwinProfile["provider"] = candidateCard.lastfmUsername
      ? "lastfm"
      : candidate.connectedMusicProviders.includes("spotify")
        ? "spotify"
        : candidate.connectedMusicProviders.includes("apple")
          ? "apple"
          : "haumeyt";

    const compat =
      unlocked && viewerProfile && viewerCard
        ? computeMusicTwinCompatibility(
            viewerProfile,
            viewerCard,
            candidate,
            candidateCard
          )
        : null;

    return {
      id: candidate.id,
      email: candidate.email,
      name: `${candidate.firstName} ${candidate.lastName}`.trim(),
      handle: candidate.handle,
      college: candidate.college,
      course: candidate.course,
      avatarUrl: candidate.avatarUrl || "/images/accountant.svg",
      provider,
      matchPercent: compat ? compat.matchPercent : -1,
      listeningAura: candidateCard.listeningAura,
      vibeTags: candidateCard.vibeTags,
      topTrack: {
        id: candidateCard.topTrack.id,
        title: candidateCard.topTrack.title,
        artist: candidateCard.topTrack.artist,
        albumColor: candidateCard.topTrack.albumColor,
        duration: candidateCard.topTrack.duration,
        artworkUrl: candidateCard.topTrack.artworkUrl,
        previewUrl: candidateCard.topTrack.previewUrl,
        genre: candidateCard.topTrack.genre,
        clipStartSec: candidateCard.topTrack.clipStartSec,
        clipDurationSec: candidateCard.topTrack.clipDurationSec,
      },
      sharedTracks: candidateCard.favoriteTracks.map((track) => ({
        id: track.id,
        title: track.title,
        artist: track.artist,
        albumColor: track.albumColor,
        duration: track.duration,
        artworkUrl: track.artworkUrl,
        previewUrl: track.previewUrl,
        genre: track.genre,
        clipStartSec: track.clipStartSec,
        clipDurationSec: track.clipDurationSec,
      })),
      rfidCode: candidate.rfidTagId ?? "HAU-2026-0000",
      connected: followingSet.has(candidate.email.toLowerCase()),
      accentTheme: candidateCard.accentTheme,
      lastfmUsername: candidateCard.lastfmUsername,
      topArtists: candidateCard.topArtists,
      sharedArtists: compat?.sharedArtists,
      sharedVibes: compat?.sharedVibes,
      sharedTrackTitles: compat?.sharedTrackTitles,
    };
  });

  if (unlocked) {
    twins.sort((a, b) => b.matchPercent - a.matchPercent);
  }

  return { unlocked, viewerProfile, twins };
}

function normalizeRfidDisplay(raw: string): string {
  return raw.trim().toLowerCase();
}

function normalizeRfidCompare(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s:-]+/g, "");
}

function mapUserProfileToTapIdStudent(
  candidate: UserProfile,
  viewerProfile: UserProfile | null,
  fallbackRfid?: string
): TapIdStudent {
  const isOwnProfile = Boolean(
    viewerProfile &&
      viewerProfile.email.trim().toLowerCase() ===
        candidate.email.trim().toLowerCase()
  );
  const candidateCard = buildDefaultMusicCard(candidate);
  const compat =
    !isOwnProfile &&
    viewerProfile &&
    isMusicCardSetupComplete(viewerProfile) &&
    isMusicCardSetupComplete(candidate)
      ? computeMusicTwinCompatibility(
          viewerProfile,
          buildDefaultMusicCard(viewerProfile),
          candidate,
          candidateCard
        )
      : null;

  const musicMatchPercent = isOwnProfile ? 100 : compat ? compat.matchPercent : 0;

  const artistPool = [
    candidateCard.topTrack.artist,
    ...candidateCard.favoriteTracks.map((track) => track.artist),
  ]
    .map((artist) => artist.trim())
    .filter(Boolean);
  const uniqueArtists = Array.from(new Set(artistPool)).slice(0, 4);
  const sharedArtists =
    compat && compat.sharedArtists.length > 0
      ? compat.sharedArtists
      : uniqueArtists;

  const sharedTrack =
    compat?.sharedTrackTitles?.[0] ||
    (candidateCard.topTrack.title.trim()
      ? `${candidateCard.topTrack.title} - ${candidateCard.topTrack.artist}`
      : "No track selected yet");

  return {
    id: candidate.id,
    email: candidate.email,
    isOwnProfile,
    rfidCode: candidate.rfidTagId || fallbackRfid || "HAU-2026-0418",
    firstName: candidate.firstName,
    lastName: candidate.lastName,
    handle: candidate.handle,
    course: candidate.course,
    college: candidate.college,
    yearLevel: `${candidate.college} Student`,
    avatarUrl: candidate.avatarUrl || "/images/accountant.svg",
    bio: candidate.bio || "Verified Holy Angel University student.",
    interests: candidate.interests ?? [],
    musicMatchPercent,
    musicProvider: candidate.connectedMusicProviders[0] ?? "spotify",
    sharedArtists,
    sharedTrack,
    campusSpot: "Holy Angel University",
    verifiedHau: candidate.verifiedHau,
  };
}

export async function findProfileByNfcTag(input: {
  serial?: string | null;
  payload?: string | null;
  viewerEmail?: string | null;
}): Promise<{
  student: TapIdStudent | null;
  isOwnProfile: boolean;
  connected: boolean;
}> {
  const rawSerial = input.serial ?? "";
  const rawPayload = input.payload ?? "";
  const serialCompare = normalizeRfidCompare(rawSerial);
  const payloadLower = rawPayload.trim().toLowerCase();
  const normalizedViewer = input.viewerEmail?.trim().toLowerCase() ?? null;

  if (!serialCompare && !payloadLower) {
    return { student: null, isOwnProfile: false, connected: false };
  }

  const PLACEHOLDER_COMPARE = "hau20260418";
  const matchesProfile = (profile: UserProfile): boolean => {
    const tagCompare = profile.rfidTagId
      ? normalizeRfidCompare(profile.rfidTagId)
      : "";
    if (
      serialCompare &&
      tagCompare &&
      tagCompare !== PLACEHOLDER_COMPARE &&
      tagCompare === serialCompare
    ) {
      return true;
    }
    if (payloadLower) {
      const handleLower = profile.handle.trim().toLowerCase();
      const emailLower = profile.email.trim().toLowerCase();
      const tagLower = profile.rfidTagId?.trim().toLowerCase() ?? "";
      if (
        (handleLower && payloadLower.includes(handleLower)) ||
        (emailLower && payloadLower.includes(emailLower)) ||
        (tagLower &&
          tagCompare !== PLACEHOLDER_COMPARE &&
          payloadLower.includes(tagLower))
      ) {
        return true;
      }
    }
    return false;
  };

  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const viewerProfile = normalizedViewer
      ? fallbackProfiles.get(normalizedViewer) ?? null
      : null;
    const matched = Array.from(fallbackProfiles.values()).find(matchesProfile);
    if (matched) {
      const isOwnProfile = Boolean(
        normalizedViewer && matched.email.toLowerCase() === normalizedViewer
      );
      const followingSet = normalizedViewer
        ? fallbackFollows.get(normalizedViewer) ?? new Set<string>()
        : new Set<string>();
      const connected =
        !isOwnProfile && followingSet.has(matched.email.toLowerCase());
      return {
        student: mapUserProfileToTapIdStudent(matched, viewerProfile, rawSerial),
        isOwnProfile,
        connected,
      };
    }

    const fallbackNormalized = `${payloadLower} ${rawSerial.toLowerCase()}`.trim();
    const seedMatch = SEED_TAP_STUDENTS.find(
      (s) =>
        fallbackNormalized.includes(s.rfidCode.toLowerCase()) ||
        fallbackNormalized.includes(s.handle.toLowerCase()) ||
        fallbackNormalized.includes(s.firstName.toLowerCase())
    );
    return {
      student: seedMatch ?? null,
      isOwnProfile: false,
      connected: false,
    };
  }

  const [viewerRowRes, candidatesRes] = await Promise.all([
    normalizedViewer
      ? supabase
          .from("profiles")
          .select("*")
          .eq("email", normalizedViewer)
          .maybeSingle<ProfileRow>()
      : Promise.resolve({ data: null as ProfileRow | null, error: null }),
    supabase
      .from("profiles")
      .select("*")
      .limit(200)
      .returns<ProfileRow[]>(),
  ]);

  const viewerProfile = viewerRowRes.data
    ? mapProfileRow(viewerRowRes.data)
    : null;
  const candidateProfiles = (candidatesRes.data ?? []).map(mapProfileRow);
  const matched = candidateProfiles.find(matchesProfile);

  if (matched) {
    const isOwnProfile = Boolean(
      normalizedViewer && matched.email.toLowerCase() === normalizedViewer
    );
    let connected = false;
    if (!isOwnProfile && normalizedViewer) {
      const { data: followRow } = await supabase
        .from("profile_follows")
        .select("following_email")
        .eq("follower_email", normalizedViewer)
        .eq("following_email", matched.email.toLowerCase())
        .maybeSingle<{ following_email: string }>();
      connected = Boolean(followRow);

      void createNotification({
        recipientEmail: matched.email,
        actorEmail: normalizedViewer,
        type: "tap_id",
        entityId: matched.rfidTagId ?? (rawSerial || null),
      }).catch(() => {});
    }
    return {
      student: mapUserProfileToTapIdStudent(matched, viewerProfile, rawSerial),
      isOwnProfile,
      connected,
    };
  }

  const fallbackNormalized = `${payloadLower} ${rawSerial.toLowerCase()}`.trim();
  const seedMatch = SEED_TAP_STUDENTS.find(
    (s) =>
      fallbackNormalized.includes(s.rfidCode.toLowerCase()) ||
      fallbackNormalized.includes(s.handle.toLowerCase()) ||
      fallbackNormalized.includes(s.firstName.toLowerCase())
  );
  return {
    student: seedMatch ?? null,
    isOwnProfile: false,
    connected: false,
  };
}

export async function linkRfidTagToProfile(
  viewerEmail: string,
  rawSerial: string
): Promise<
  | { ok: true; profile: UserProfile; student: TapIdStudent }
  | { ok: false; status: number; error: string }
> {
  const normalizedViewer = viewerEmail.trim().toLowerCase();
  const serial = normalizeRfidDisplay(rawSerial);
  const serialCompare = normalizeRfidCompare(rawSerial);

  if (
    !serialCompare ||
    serialCompare.length < 4 ||
    serial.length > 64 ||
    serial === "unknown serial"
  ) {
    return {
      ok: false,
      status: 400,
      error: "Invalid NFC tag serial number.",
    };
  }

  const existingProfile = await ensureProfileExists(normalizedViewer);
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const conflict = Array.from(fallbackProfiles.values()).find(
      (profile) =>
        profile.email.toLowerCase() !== normalizedViewer &&
        Boolean(profile.rfidTagId) &&
        normalizeRfidCompare(profile.rfidTagId ?? "") === serialCompare
    );
    if (conflict) {
      return {
        ok: false,
        status: 409,
        error: "This HAU ID tag is already linked to another Angelite profile.",
      };
    }
    const updated: UserProfile = {
      ...existingProfile,
      rfidTagId: serial,
    };
    fallbackProfiles.set(normalizedViewer, updated);
    cacheProfile(updated);
    return {
      ok: true,
      profile: updated,
      student: mapUserProfileToTapIdStudent(updated, updated, serial),
    };
  }

  const { data: tagRows, error: tagCheckError } = await supabase
    .from("profiles")
    .select("email, rfid_tag_id")
    .not("rfid_tag_id", "is", null)
    .limit(500)
    .returns<Array<{ email: string; rfid_tag_id: string | null }>>();

  if (tagCheckError) {
    return {
      ok: false,
      status: 500,
      error: "Could not verify HAU ID availability right now.",
    };
  }

  const conflict = (tagRows ?? []).find(
    (row) =>
      row.email.trim().toLowerCase() !== normalizedViewer &&
      Boolean(row.rfid_tag_id) &&
      normalizeRfidCompare(row.rfid_tag_id ?? "") === serialCompare
  );

  if (conflict) {
    return {
      ok: false,
      status: 409,
      error: "This HAU ID tag is already linked to another Angelite profile.",
    };
  }

  const { data: updatedRow, error: updateError } = await supabase
    .from("profiles")
    .update({
      rfid_tag_id: serial,
      updated_at: new Date().toISOString(),
    })
    .eq("email", normalizedViewer)
    .select("*")
    .single<ProfileRow>();

  if (updateError || !updatedRow) {
    return {
      ok: false,
      status: 500,
      error: updateError?.message || "Failed to link HAU ID tag.",
    };
  }

  const mapped = mapProfileRow(updatedRow);
  cacheProfile(mapped);
  return {
    ok: true,
    profile: mapped,
    student: mapUserProfileToTapIdStudent(mapped, mapped, serial),
  };
}

// ============================================================================
// Notification Persistence, Deduplication & Ranking
// ============================================================================

const fallbackNotifications: RawNotificationRecord[] =
  globalForSupabase.__haumeytNotificationsFallback ?? [];
if (!globalForSupabase.__haumeytNotificationsFallback) {
  globalForSupabase.__haumeytNotificationsFallback = fallbackNotifications;
}

const DEDUPLICATED_NOTIFICATION_TYPES = new Set<NotificationType>([
  "post_like",
  "post_repost",
  "reply_like",
  "follow",
]);

interface NotificationRow {
  id: string;
  recipient_email: string;
  actor_email: string;
  type: NotificationType;
  entity_id: string | null;
  reply_id: string | null;
  snippet: string | null;
  media_thumb_url: string | null;
  is_read: boolean;
  created_at: string;
}

function mapNotificationRow(row: NotificationRow): RawNotificationRecord {
  return {
    id: row.id,
    recipientEmail: row.recipient_email,
    actorEmail: row.actor_email,
    type: row.type,
    entityId: row.entity_id,
    replyId: row.reply_id,
    snippet: row.snippet,
    mediaThumbUrl: row.media_thumb_url,
    isRead: Boolean(row.is_read),
    createdAt: row.created_at,
  };
}

async function createNotification(input: {
  recipientEmail: string;
  actorEmail: string;
  type: NotificationType;
  entityId?: string | null;
  replyId?: string | null;
  snippet?: string | null;
  mediaThumbUrl?: string | null;
}): Promise<void> {
  const recipient = input.recipientEmail.trim().toLowerCase();
  const actor = input.actorEmail.trim().toLowerCase();
  if (!recipient || !actor || recipient === actor) return;

  const cleanSnippet = input.snippet?.trim().slice(0, 120) || null;
  const entityId = input.entityId ?? null;
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    if (DEDUPLICATED_NOTIFICATION_TYPES.has(input.type)) {
      for (let i = fallbackNotifications.length - 1; i >= 0; i--) {
        const n = fallbackNotifications[i];
        if (
          n.recipientEmail === recipient &&
          n.actorEmail === actor &&
          n.type === input.type &&
          (n.entityId ?? null) === entityId
        ) {
          fallbackNotifications.splice(i, 1);
        }
      }
    }
    fallbackNotifications.unshift({
      id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      recipientEmail: recipient,
      actorEmail: actor,
      type: input.type,
      entityId,
      replyId: input.replyId ?? null,
      snippet: cleanSnippet,
      mediaThumbUrl: input.mediaThumbUrl ?? null,
      isRead: false,
      createdAt: new Date().toISOString(),
    });
    return;
  }

  if (DEDUPLICATED_NOTIFICATION_TYPES.has(input.type)) {
    let deleteQuery = supabase
      .from("notifications")
      .delete()
      .eq("recipient_email", recipient)
      .eq("actor_email", actor)
      .eq("type", input.type);
    deleteQuery = entityId
      ? deleteQuery.eq("entity_id", entityId)
      : deleteQuery.is("entity_id", null);
    await deleteQuery;
  }

  await supabase.from("notifications").insert({
    recipient_email: recipient,
    actor_email: actor,
    type: input.type,
    entity_id: entityId,
    reply_id: input.replyId ?? null,
    snippet: cleanSnippet,
    media_thumb_url: input.mediaThumbUrl ?? null,
    is_read: false,
  });

  void (async () => {
    const actorProfile = await supabase
      .from("profiles")
      .select("first_name, last_name, handle")
      .eq("email", actor)
      .maybeSingle<{ first_name: string; last_name: string; handle: string }>();
    const actorName = actorProfile.data
      ? `${actorProfile.data.first_name} ${actorProfile.data.last_name}`.trim()
      : actor.split("@")[0] || "Someone";
    const actorHandle =
      actorProfile.data?.handle ?? formatEmailToHandle(actor);

    let body = `${actorName} interacted with you`;
    let url = "/";
    if (input.type === "post_like") {
      body = `${actorName} liked your post`;
      url = entityId ? `/post/${encodeURIComponent(entityId)}` : "/";
    } else if (input.type === "post_reply") {
      body = cleanSnippet
        ? `${actorName} replied: "${cleanSnippet}"`
        : `${actorName} replied to your post`;
      url = entityId ? `/post/${encodeURIComponent(entityId)}` : "/";
    } else if (input.type === "reply_like") {
      body = `${actorName} liked your reply`;
      url = entityId ? `/post/${encodeURIComponent(entityId)}` : "/";
    } else if (input.type === "post_repost") {
      body = `${actorName} reposted your post`;
      url = entityId ? `/post/${encodeURIComponent(entityId)}` : "/";
    } else if (input.type === "story_react") {
      body = `${actorName} reacted to your story`;
      url = "/";
    } else if (input.type === "follow") {
      body = `${actorName} started following you`;
      url = `/profile/${encodeURIComponent(actorHandle.replace(/^@+/, ""))}`;
    } else if (input.type === "tap_id") {
      body = `${actorName} tapped your HAU ID`;
      url = `/profile/${encodeURIComponent(actorHandle.replace(/^@+/, ""))}`;
    }

    await dispatchPushToUser(recipient, {
      title: "HAUmeyt",
      body,
      url,
      tag: `notif-${input.type}-${entityId ?? actor}`,
    });
  })().catch(() => undefined);
}

interface PushSubscriptionRow {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export async function savePushSubscription(input: {
  userEmail: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  userAgent?: string | null;
}): Promise<void> {
  const userEmail = input.userEmail.trim().toLowerCase();
  const endpoint = input.endpoint.trim();
  const p256dh = input.p256dh.trim();
  const auth = input.auth.trim();

  if (!userEmail || !endpoint.startsWith("https://") || !p256dh || !auth) {
    throw new Error("Invalid push subscription data.");
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  await ensureProfileExists(userEmail);
  const { error } = await supabase.from("push_subscriptions").upsert(
    {
      user_email: userEmail,
      endpoint,
      p256dh,
      auth,
      user_agent: input.userAgent?.slice(0, 300) ?? null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  );

  if (error) {
    throw new Error(error.message || "Failed to save push subscription.");
  }
}

export async function deletePushSubscription(
  userEmail: string,
  endpoint?: string | null
): Promise<void> {
  const normalized = userEmail.trim().toLowerCase();
  if (!normalized) return;

  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  let query = supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_email", normalized);
  if (endpoint?.trim()) {
    query = query.eq("endpoint", endpoint.trim());
  }
  await query;
}

export async function dispatchPushToUser(
  recipientEmail: string,
  payload: {
    title: string;
    body: string;
    url?: string;
    tag?: string;
    icon?: string;
    badge?: string;
  }
): Promise<void> {
  if (typeof window !== "undefined") return;
  const recipient = recipientEmail.trim().toLowerCase();
  if (!recipient) return;

  const supabase = getSupabaseAdmin();
  if (!supabase) return;

  const { isWebPushConfigured, sendWebPushToSubscriptions } = await import(
    "@/lib/webPush"
  );
  if (!isWebPushConfigured()) return;

  const { data: rows } = await supabase
    .from("push_subscriptions")
    .select("endpoint, p256dh, auth")
    .eq("user_email", recipient)
    .returns<PushSubscriptionRow[]>();

  if (!rows || rows.length === 0) return;

  await sendWebPushToSubscriptions(rows, payload, async (expiredEndpoint) => {
    await supabase
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", expiredEndpoint);
  });
}

async function removeNotification(input: {
  recipientEmail: string;
  actorEmail: string;
  type: NotificationType;
  entityId?: string | null;
}): Promise<void> {
  const recipient = input.recipientEmail.trim().toLowerCase();
  const actor = input.actorEmail.trim().toLowerCase();
  if (!recipient || !actor) return;

  const entityId = input.entityId ?? null;
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    for (let i = fallbackNotifications.length - 1; i >= 0; i--) {
      const n = fallbackNotifications[i];
      if (
        n.recipientEmail === recipient &&
        n.actorEmail === actor &&
        n.type === input.type &&
        (n.entityId ?? null) === entityId
      ) {
        fallbackNotifications.splice(i, 1);
      }
    }
    return;
  }

  let deleteQuery = supabase
    .from("notifications")
    .delete()
    .eq("recipient_email", recipient)
    .eq("actor_email", actor)
    .eq("type", input.type);
  deleteQuery = entityId
    ? deleteQuery.eq("entity_id", entityId)
    : deleteQuery.is("entity_id", null);
  await deleteQuery;
}

export async function listNotificationsForUser(viewerEmail: string): Promise<{
  unreadCount: number;
  totalCount: number;
  items: GroupedNotificationItem[];
}> {
  const normalizedViewer = viewerEmail.trim().toLowerCase();
  if (!normalizedViewer) {
    return { unreadCount: 0, totalCount: 0, items: [] };
  }

  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const rows = fallbackNotifications.filter(
      (n) =>
        n.recipientEmail === normalizedViewer &&
        n.actorEmail.trim().toLowerCase() !== normalizedViewer
    );
    const profilesByEmail = new Map<string, NotificationActor>();
    for (const [email, p] of fallbackProfiles.entries()) {
      profilesByEmail.set(email.toLowerCase(), {
        email: p.email,
        name: `${p.firstName} ${p.lastName}`.trim(),
        handle: p.handle,
        avatarUrl: p.avatarUrl || "/images/accountant.svg",
        college: p.college,
      });
    }
    const followingSet = fallbackFollows.get(normalizedViewer) ?? new Set<string>();
    const items = groupAndRankNotifications(rows, profilesByEmail, followingSet);
    const unreadCount = rows.filter((r) => !r.isRead).length;
    return { unreadCount, totalCount: rows.length, items };
  }

  const [rowsRes, followsRes] = await Promise.all([
    supabase
      .from("notifications")
      .select("*")
      .eq("recipient_email", normalizedViewer)
      .order("created_at", { ascending: false })
      .limit(120)
      .returns<NotificationRow[]>(),
    supabase
      .from("profile_follows")
      .select("following_email")
      .eq("follower_email", normalizedViewer)
      .returns<Array<{ following_email: string }>>(),
  ]);

  if (rowsRes.error) {
    throw new Error(`Failed to load notifications: ${rowsRes.error.message}`);
  }

  const rows = (rowsRes.data ?? [])
    .map(mapNotificationRow)
    .filter((r) => r.actorEmail.trim().toLowerCase() !== normalizedViewer);
  const actorEmails = Array.from(
    new Set(rows.map((r) => r.actorEmail.trim().toLowerCase()).filter(Boolean))
  );

  const profilesByEmail = new Map<string, NotificationActor>();
  if (actorEmails.length > 0) {
    const { data: actorRows } = await supabase
      .from("profiles")
      .select("email, first_name, last_name, handle, avatar_url, college")
      .in("email", actorEmails)
      .returns<
        Array<{
          email: string;
          first_name: string;
          last_name: string;
          handle: string;
          avatar_url: string;
          college: HauCollege;
        }>
      >();
    for (const row of actorRows ?? []) {
      const email = row.email.trim().toLowerCase();
      profilesByEmail.set(email, {
        email,
        name: `${row.first_name} ${row.last_name}`.trim(),
        handle: row.handle,
        avatarUrl: row.avatar_url || "/images/accountant.svg",
        college: row.college,
      });
    }
  }

  const followingSet = new Set(
    (followsRes.data ?? []).map((f) => f.following_email.trim().toLowerCase())
  );

  const items = groupAndRankNotifications(rows, profilesByEmail, followingSet);
  const unreadCount = rows.filter((r) => !r.isRead).length;

  return {
    unreadCount,
    totalCount: rows.length,
    items,
  };
}

export async function markNotificationsRead(
  viewerEmail: string,
  options: { markAll?: boolean; notificationIds?: string[] }
): Promise<{ unreadCount: number }> {
  const normalizedViewer = viewerEmail.trim().toLowerCase();
  if (!normalizedViewer) {
    return { unreadCount: 0 };
  }

  const supabase = getSupabaseAdmin();
  const validIds = (options.notificationIds ?? []).filter((id) =>
    typeof id === "string" && id.trim().length > 0
  );

  if (!supabase) {
    for (const n of fallbackNotifications) {
      if (n.recipientEmail !== normalizedViewer) continue;
      if (options.markAll || validIds.includes(n.id)) {
        n.isRead = true;
      }
    }
    const unreadCount = fallbackNotifications.filter(
      (n) => n.recipientEmail === normalizedViewer && !n.isRead
    ).length;
    return { unreadCount };
  }

  if (options.markAll) {
    await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("recipient_email", normalizedViewer)
      .eq("is_read", false);
  } else if (validIds.length > 0) {
    const uuidIds = validIds.filter((id) => UUID_REGEX.test(id));
    if (uuidIds.length > 0) {
      await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("recipient_email", normalizedViewer)
        .in("id", uuidIds);
    }
  }

  const { count } = await supabase
    .from("notifications")
    .select("*", { count: "exact", head: true })
    .eq("recipient_email", normalizedViewer)
    .eq("is_read", false);

  return { unreadCount: count ?? 0 };
}

function normalizeHandleSlug(rawHandle: string): string {
  let decoded = rawHandle;
  try {
    decoded = decodeURIComponent(rawHandle);
  } catch {
    decoded = rawHandle;
  }
  return decoded.replace(/^@+/, "").trim().toLowerCase();
}

function scoreProfileSearchMatch(
  profile: {
    firstName: string;
    lastName: string;
    handle: string;
    college: string;
    course: string;
    verifiedHau: boolean;
    isFollowing: boolean;
  },
  normalizedQuery: string,
  tokens: string[]
): number | null {
  const first = profile.firstName.trim().toLowerCase();
  const last = profile.lastName.trim().toLowerCase();
  const full = `${first} ${last}`.trim();
  const handleSlug = profile.handle.replace(/^@+/, "").trim().toLowerCase();
  const college = profile.college.trim().toLowerCase();
  const course = profile.course.trim().toLowerCase();
  const haystack = `${full} ${handleSlug} ${college} ${course}`;

  if (tokens.length > 0 && !tokens.every((t) => haystack.includes(t))) {
    return null;
  }

  let score = 0;
  if (normalizedQuery) {
    if (handleSlug === normalizedQuery) score += 120;
    else if (full === normalizedQuery) score += 110;
    else if (handleSlug.startsWith(normalizedQuery)) score += 90;
    else if (first.startsWith(normalizedQuery) || full.startsWith(normalizedQuery)) {
      score += 80;
    } else if (last.startsWith(normalizedQuery)) score += 70;
    else score += 40;
  }

  if (profile.isFollowing) score += 12;
  if (profile.verifiedHau) score += 5;
  return score;
}

function buildSeedProfile(stu: TapIdStudent): UserProfile {
  const slug = stu.handle.replace(/^@+/, "").trim().toLowerCase();
  return {
    id: stu.id,
    email: `${slug}@student.hau.edu.ph`,
    firstName: stu.firstName,
    lastName: stu.lastName,
    handle: stu.handle,
    age: 20,
    course: stu.course,
    college: stu.college,
    avatarUrl: stu.avatarUrl,
    bio: stu.bio,
    interests: stu.interests,
    connectedMusicProviders: [stu.musicProvider],
    topTracks: stu.sharedTrack ? [stu.sharedTrack] : [],
    verifiedHau: stu.verifiedHau,
    createdAt: new Date().toISOString(),
  };
}

export async function searchProfiles(
  rawQuery: string,
  viewerEmail?: string | null,
  limit = 12
): Promise<ProfileSearchResult[]> {
  const normalizedViewer = viewerEmail?.trim().toLowerCase() ?? null;
  const normalizedQuery = normalizeHandleSlug(rawQuery);
  const tokens = normalizedQuery
    ? normalizedQuery.split(/\s+/).filter(Boolean)
    : [];
  const safeLimit = Math.max(1, Math.min(30, limit));

  const supabase = getSupabaseAdmin();

  if (!supabase) {
    const followingSet = normalizedViewer
      ? fallbackFollows.get(normalizedViewer) ?? new Set<string>()
      : new Set<string>();

    const seenHandles = new Set<string>();
    const pool: UserProfile[] = [];

    for (const profile of fallbackProfiles.values()) {
      const slug = normalizeHandleSlug(profile.handle);
      if (!slug || seenHandles.has(slug)) continue;
      seenHandles.add(slug);
      pool.push(profile);
    }
    for (const stu of SEED_TAP_STUDENTS) {
      const slug = normalizeHandleSlug(stu.handle);
      if (!slug || seenHandles.has(slug)) continue;
      seenHandles.add(slug);
      pool.push(buildSeedProfile(stu));
    }

    const scored: Array<{ result: ProfileSearchResult; score: number }> = [];
    for (const p of pool) {
      const email = p.email.trim().toLowerCase();
      const isMe = Boolean(normalizedViewer && email === normalizedViewer);
      if (!normalizedQuery && isMe) continue;
      const isFollowing = followingSet.has(email);
      const followsYou = Boolean(
        normalizedViewer && fallbackFollows.get(email)?.has(normalizedViewer)
      );
      const score = scoreProfileSearchMatch(
        {
          firstName: p.firstName,
          lastName: p.lastName,
          handle: p.handle,
          college: p.college,
          course: p.course,
          verifiedHau: p.verifiedHau,
          isFollowing,
        },
        normalizedQuery,
        tokens
      );
      if (score === null) continue;
      scored.push({
        score,
        result: {
          email,
          firstName: p.firstName,
          lastName: p.lastName,
          handle: p.handle,
          college: p.college,
          course: p.course,
          avatarUrl: p.avatarUrl,
          bio: p.bio,
          verifiedHau: p.verifiedHau,
          isFollowing,
          followsYou,
          isMe,
        },
      });
    }

    return scored
      .sort((a, b) => {
        if (b.score !== a.score) return b.score - a.score;
        const nameA = `${a.result.firstName} ${a.result.lastName}`.toLowerCase();
        const nameB = `${b.result.firstName} ${b.result.lastName}`.toLowerCase();
        return nameA.localeCompare(nameB);
      })
      .slice(0, safeLimit)
      .map((entry) => entry.result);
  }

  interface SearchProfileRow {
    email: string;
    first_name: string;
    last_name: string;
    handle: string;
    college: HauCollege;
    course: string;
    avatar_url: string;
    bio: string | null;
    verified_hau: boolean | null;
  }

  let profileQuery = supabase
    .from("profiles")
    .select("email, first_name, last_name, handle, college, course, avatar_url, bio, verified_hau");

  if (tokens.length > 0) {
    const firstSafe = tokens[0].replace(/[^a-z0-9._\-\s]/gi, "").trim();
    if (firstSafe) {
      profileQuery = profileQuery.or(
        `first_name.ilike.%${firstSafe}%,last_name.ilike.%${firstSafe}%,handle.ilike.%${firstSafe}%,college.ilike.%${firstSafe}%,course.ilike.%${firstSafe}%`
      );
    }
    profileQuery = profileQuery.limit(40);
  } else {
    profileQuery = profileQuery.order("verified_hau", { ascending: false }).limit(24);
  }

  const [profilesRes, followsRes] = await Promise.all([
    profileQuery.returns<SearchProfileRow[]>(),
    normalizedViewer
      ? supabase
          .from("profile_follows")
          .select("follower_email, following_email")
          .or(
            `follower_email.eq.${normalizedViewer},following_email.eq.${normalizedViewer}`
          )
          .returns<Array<{ follower_email: string; following_email: string }>>()
      : Promise.resolve({
          data: [] as Array<{ follower_email: string; following_email: string }>,
          error: null,
        }),
  ]);

  if (profilesRes.error) {
    throw new Error(`Failed to search profiles: ${profilesRes.error.message}`);
  }

  const followingSet = new Set<string>();
  const followerSet = new Set<string>();
  if (normalizedViewer && !followsRes.error) {
    for (const row of followsRes.data ?? []) {
      const f = row.follower_email.toLowerCase();
      const t = row.following_email.toLowerCase();
      if (f === normalizedViewer) followingSet.add(t);
      if (t === normalizedViewer) followerSet.add(f);
    }
  }

  const scored: Array<{ result: ProfileSearchResult; score: number }> = [];
  for (const row of profilesRes.data ?? []) {
    const email = row.email.trim().toLowerCase();
    const isMe = Boolean(normalizedViewer && email === normalizedViewer);
    if (!normalizedQuery && isMe) continue;

    const isFollowing = followingSet.has(email);
    const followsYou = followerSet.has(email);
    const score = scoreProfileSearchMatch(
      {
        firstName: row.first_name,
        lastName: row.last_name,
        handle: row.handle,
        college: row.college,
        course: row.course,
        verifiedHau: Boolean(row.verified_hau),
        isFollowing,
      },
      normalizedQuery,
      tokens
    );
    if (score === null) continue;

    scored.push({
      score,
      result: {
        email,
        firstName: row.first_name,
        lastName: row.last_name,
        handle: row.handle,
        college: row.college,
        course: row.course,
        avatarUrl: row.avatar_url,
        bio: row.bio ?? "",
        verifiedHau: Boolean(row.verified_hau),
        isFollowing,
        followsYou,
        isMe,
      },
    });
  }

  return scored
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const nameA = `${a.result.firstName} ${a.result.lastName}`.toLowerCase();
      const nameB = `${b.result.firstName} ${b.result.lastName}`.toLowerCase();
      return nameA.localeCompare(nameB);
    })
    .slice(0, safeLimit)
    .map((entry) => entry.result);
}

export async function getPublicProfileByHandle(
  rawHandle: string,
  viewerEmail?: string | null
): Promise<PublicProfilePayload | null> {
  const slug = normalizeHandleSlug(rawHandle);
  if (!slug || !/^[a-z0-9._-]+$/.test(slug)) {
    return null;
  }

  const normalizedViewer = viewerEmail?.trim().toLowerCase() ?? null;
  const supabase = getSupabaseAdmin();

  if (!supabase) {
    let targetProfile: UserProfile | null = null;
    for (const p of fallbackProfiles.values()) {
      if (normalizeHandleSlug(p.handle) === slug) {
        targetProfile = p;
        break;
      }
    }
    if (!targetProfile) {
      const seedMatch = SEED_TAP_STUDENTS.find(
        (stu) => normalizeHandleSlug(stu.handle) === slug
      );
      if (seedMatch) {
        targetProfile = buildSeedProfile(seedMatch);
      }
    }
    if (!targetProfile) return null;

    const targetEmail = targetProfile.email.trim().toLowerCase();
    const isOwnProfile = Boolean(
      normalizedViewer && normalizedViewer === targetEmail
    );
    const allPosts = await listFeedPosts(normalizedViewer);
    const posts = allPosts.filter((post) => {
      if (normalizeHandleSlug(post.authorHandle) !== slug) return false;
      if (!isOwnProfile && post.isAnonymous) return false;
      if (!isOwnProfile && (post.visibility ?? "public") === "only_me") {
        return false;
      }
      return true;
    });
    const photos: ProfilePhotoItem[] = posts
      .filter((post) => Boolean(post.mediaUrl))
      .map((post) => ({
        id: `post-${post.id}`,
        targetId: post.id,
        source: "post",
        mediaUrl: post.mediaUrl,
        mediaType: post.mediaType,
        gradient:
          post.imageGradient ?? "from-[#7B1113] via-rose-800 to-amber-700",
        caption: post.content,
        campusSpot: post.campusSpot,
        createdAt: post.createdAt,
        visibility: post.visibility ?? "public",
      }));
    const reposts = allPosts.filter((post) => {
      if (!isOwnProfile && post.isAnonymous) return false;
      return Boolean(fallbackReposts.get(post.id)?.has(targetEmail));
    });
    const replies: ProfileReplyItem[] = [];
    for (const post of allPosts) {
      for (const reply of post.replies) {
        if (normalizeHandleSlug(reply.handle) !== slug) continue;
        replies.push({
          id: reply.id,
          postId: post.id,
          postAuthorName: post.isAnonymous
            ? "Anonymous Angelite"
            : post.authorName,
          postExcerpt: post.content,
          replyToHandle: reply.replyToHandle,
          text: reply.text,
          likes: reply.likes ?? 0,
          createdAt: reply.createdAt,
        });
      }
    }

    let followersCount = 0;
    let followingCount = 0;
    for (const [fEmail, set] of fallbackFollows.entries()) {
      if (fEmail === targetEmail) followingCount = set.size;
      if (set.has(targetEmail)) followersCount += 1;
    }
    const isFollowing = Boolean(
      normalizedViewer && fallbackFollows.get(normalizedViewer)?.has(targetEmail)
    );
    const followsYou = Boolean(
      normalizedViewer && fallbackFollows.get(targetEmail)?.has(normalizedViewer)
    );

    const safeProfile: UserProfile = isOwnProfile
      ? targetProfile
      : { ...targetProfile, rfidTagId: undefined };

    return {
      profile: safeProfile,
      isOwnProfile,
      isFollowing,
      followsYou,
      stats: {
        postsCount: posts.length,
        followersCount,
        followingCount,
      },
      posts,
      photos,
      reposts,
      replies,
      musicMatchPercent: null,
    };
  }

  const withAt = await supabase
    .from("profiles")
    .select("*")
    .ilike("handle", `@${slug}`)
    .maybeSingle<ProfileRow>();

  let targetRow = withAt.data;
  if (!targetRow && !withAt.error) {
    const withoutAt = await supabase
      .from("profiles")
      .select("*")
      .ilike("handle", slug)
      .maybeSingle<ProfileRow>();
    targetRow = withoutAt.data;
  }

  if (!targetRow) {
    return null;
  }

  const targetProfile = mapProfileRow(targetRow);
  const targetEmail = targetRow.email.trim().toLowerCase();
  const isOwnProfile = Boolean(
    normalizedViewer && normalizedViewer === targetEmail
  );

  const [
    visiblePosts,
    targetPostIdsRes,
    targetRepostIdsRes,
    targetRepliesRes,
    followsRes,
    viewerProfile,
  ] = await Promise.all([
    listFeedPosts(normalizedViewer),
    supabase
      .from("posts")
      .select("id")
      .eq("author_email", targetEmail)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<Array<{ id: string }>>(),
    supabase
      .from("post_reposts")
      .select("post_id")
      .eq("user_email", targetEmail)
      .limit(100)
      .returns<Array<{ post_id: string }>>(),
    supabase
      .from("post_replies")
      .select("*")
      .eq("author_email", targetEmail)
      .order("created_at", { ascending: false })
      .limit(100)
      .returns<ReplyRow[]>(),
    supabase
      .from("profile_follows")
      .select("follower_email, following_email")
      .or(
        `follower_email.eq.${targetEmail},following_email.eq.${targetEmail}`
      )
      .returns<Array<{ follower_email: string; following_email: string }>>(),
    normalizedViewer && !isOwnProfile
      ? getProfileByEmail(normalizedViewer)
      : Promise.resolve(null),
  ]);

  const targetPostIdSet = new Set(
    (targetPostIdsRes.data ?? []).map((row) => row.id)
  );
  const targetRepostIdSet = new Set(
    (targetRepostIdsRes.data ?? []).map((row) => row.post_id)
  );

  const posts = visiblePosts.filter((post) => {
    if (!targetPostIdSet.has(post.id)) return false;
    if (!isOwnProfile && post.isAnonymous) return false;
    return true;
  });

  const reposts = visiblePosts.filter((post) => {
    if (!targetRepostIdSet.has(post.id)) return false;
    if (!isOwnProfile && post.isAnonymous) return false;
    return true;
  });

  const postById = new Map<string, FeedPost>();
  visiblePosts.forEach((post) => postById.set(post.id, post));

  const visibleReplyRows = (targetRepliesRes.data ?? []).filter((row) =>
    postById.has(row.post_id)
  );

  const replyLikeCounts = new Map<string, number>();
  const missingReplyIds: string[] = [];
  for (const row of visibleReplyRows) {
    const parentPost = postById.get(row.post_id);
    const matchingReply = parentPost?.replies.find((r) => r.id === row.id);
    if (matchingReply) {
      replyLikeCounts.set(row.id, matchingReply.likes);
    } else {
      missingReplyIds.push(row.id);
    }
  }
  if (missingReplyIds.length > 0) {
    const { data: replyLikesData } = await supabase
      .from("post_reply_likes")
      .select("reply_id")
      .in("reply_id", missingReplyIds)
      .returns<Array<{ reply_id: string }>>();
    for (const row of replyLikesData ?? []) {
      replyLikeCounts.set(
        row.reply_id,
        (replyLikeCounts.get(row.reply_id) ?? 0) + 1
      );
    }
  }

  const replies: ProfileReplyItem[] = visibleReplyRows.map((row) => {
    const parentPost = postById.get(row.post_id)!;
    const matchingReply = parentPost.replies.find((r) => r.id === row.id);
    return {
      id: row.id,
      postId: row.post_id,
      postAuthorName: parentPost.isAnonymous
        ? "Anonymous Angelite"
        : parentPost.authorName,
      postExcerpt: parentPost.content,
      replyToHandle: matchingReply?.replyToHandle,
      text: row.text,
      likes: replyLikeCounts.get(row.id) ?? 0,
      createdAt: formatRelativeTime(row.created_at),
    };
  });

  const photos: ProfilePhotoItem[] = posts
    .filter((post) => Boolean(post.mediaUrl))
    .map((post) => ({
      id: `post-${post.id}`,
      targetId: post.id,
      source: "post",
      mediaUrl: post.mediaUrl,
      mediaType: post.mediaType,
      gradient:
        post.imageGradient ?? "from-[#7B1113] via-rose-800 to-amber-700",
      caption: post.content,
      campusSpot: post.campusSpot,
      createdAt: post.createdAt,
      visibility: post.visibility ?? "public",
    }));

  const followerSet = new Set<string>();
  const followingSet = new Set<string>();
  for (const row of followsRes.data ?? []) {
    const f = row.follower_email.trim().toLowerCase();
    const t = row.following_email.trim().toLowerCase();
    if (!f || !t || f === t) continue;
    if (t === targetEmail) followerSet.add(f);
    if (f === targetEmail) followingSet.add(t);
  }

  const isFollowing = Boolean(
    normalizedViewer && followerSet.has(normalizedViewer)
  );
  const followsYou = Boolean(
    normalizedViewer && followingSet.has(normalizedViewer)
  );

  let musicMatchPercent: number | null = null;
  if (
    !isOwnProfile &&
    viewerProfile &&
    viewerProfile.musicCard &&
    targetProfile.musicCard &&
    isMusicCardSetupComplete(viewerProfile) &&
    isMusicCardSetupComplete(targetProfile)
  ) {
    musicMatchPercent = computeMusicTwinCompatibility(
      viewerProfile,
      viewerProfile.musicCard,
      targetProfile,
      targetProfile.musicCard
    ).matchPercent;
  }

  const safeProfile: UserProfile = isOwnProfile
    ? targetProfile
    : { ...targetProfile, rfidTagId: undefined };

  return {
    profile: safeProfile,
    isOwnProfile,
    isFollowing,
    followsYou,
    stats: {
      postsCount: posts.length,
      followersCount: followerSet.size,
      followingCount: followingSet.size,
    },
    posts,
    photos,
    reposts,
    replies,
    musicMatchPercent,
  };
}
