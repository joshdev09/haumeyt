import type { HauCollege } from "@/types";

export interface CollegeMeta {
  code: HauCollege;
  name: string;
  tagline: string;
  color: string;
  badgeBg: string;
}

export const HAU_COLLEGES: CollegeMeta[] = [
  {
    code: "SEA",
    name: "School of Engineering and Architecture",
    tagline: "Builders, designers & midnight CAD warriors",
    color: "#B45309",
    badgeBg: "bg-amber-50 text-amber-800 border-amber-200",
  },
  {
    code: "SOC",
    name: "School of Computing",
    tagline: "Code, AI, hackathons & iced coffee fuel",
    color: "#2563EB",
    badgeBg: "bg-blue-50 text-blue-800 border-blue-200",
  },
  {
    code: "SNAMS",
    name: "School of Nursing and Allied Medical Sciences",
    tagline: "Future RNs, MedTechs & clinical duty heroes",
    color: "#059669",
    badgeBg: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  {
    code: "CCJEF",
    name: "College of Criminal Justice Education and Forensics",
    tagline: "Discipline, forensics & campus integrity",
    color: "#4338CA",
    badgeBg: "bg-indigo-50 text-indigo-800 border-indigo-200",
  },
  {
    code: "SHTM",
    name: "School of Hospitality and Tourism Management",
    tagline: "Culinary craft, travel & service excellence",
    color: "#DB2777",
    badgeBg: "bg-pink-50 text-pink-800 border-pink-200",
  },
  {
    code: "SBA",
    name: "School of Business and Accountancy",
    tagline: "CPAs, founders & market movers",
    color: "#7B1113",
    badgeBg: "bg-rose-50 text-rose-900 border-rose-200",
  },
  {
    code: "BED",
    name: "Basic Education Department",
    tagline: "Junior & Senior High Angelites on the rise",
    color: "#7C3AED",
    badgeBg: "bg-violet-50 text-violet-800 border-violet-200",
  },
];

export interface CourseOption {
  label: string;
  college: HauCollege;
}

export const HAU_COURSES: CourseOption[] = [
  { label: "BS Computer Science", college: "SOC" },
  { label: "BS Information Technology", college: "SOC" },
  { label: "BS Cybersecurity", college: "SOC" },
  { label: "BS Civil Engineering", college: "SEA" },
  { label: "BS Computer Engineering", college: "SEA" },
  { label: "BS Architecture", college: "SEA" },
  { label: "BS Nursing", college: "SNAMS" },
  { label: "BS Medical Technology", college: "SNAMS" },
  { label: "BS Radiologic Technology", college: "SNAMS" },
  { label: "BS Criminology", college: "CCJEF" },
  { label: "BS Forensic Science", college: "CCJEF" },
  { label: "BS Hospitality Management", college: "SHTM" },
  { label: "BS Tourism Management", college: "SHTM" },
  { label: "BS Accountancy", college: "SBA" },
  { label: "BS Business Administration", college: "SBA" },
  { label: "Senior High School (STEM / ABM / HUMSS)", college: "BED" },
];

export interface DefaultAvatarOption {
  id: string;
  url: string;
  title: string;
  vibe: string;
}

export const DEFAULT_AVATARS: DefaultAvatarOption[] = [
  {
    id: "accountant",
    url: "/images/accountant.svg",
    title: "Accountant",
    vibe: "Sharp SBA focus",
  },
  {
    id: "chinita_naka_glasses",
    url: "/images/chinita_naka_glasses.svg",
    title: "Chinita Specs",
    vibe: "Effortless study look",
  },
  {
    id: "mabait",
    url: "/images/mabait.svg",
    title: "Mabait",
    vibe: "Warm campus aura",
  },
  {
    id: "sabog",
    url: "/images/sabog.svg",
    title: "Sabog",
    vibe: "Midterm week survivor",
  },
  {
    id: "stanna",
    url: "/images/stanna.svg",
    title: "Stanna",
    vibe: "Gangsta ng campus",
  },
  {
    id: "Stranner",
    url: "/images/Stranner.svg",
    title: "Stranner",
    vibe: "Cool & unbothered",
  },
];

export interface InterestOption {
  id: string;
  label: string;
  category: "Sports & Gym" | "Food & Drinks" | "Campus Life" | "Culture & Hobbies";
  accent: string;
  size: "sm" | "md" | "lg";
  x: number;
  y: number;
}

export const INTEREST_OPTIONS: InterestOption[] = [
  { id: "basketball", label: "Basketball", category: "Sports & Gym", accent: "#EA580C", size: "lg", x: 18, y: 22 },
  { id: "matcha", label: "Matcha", category: "Food & Drinks", accent: "#16A34A", size: "lg", x: 52, y: 16 },
  { id: "biceps", label: "Biceps", category: "Sports & Gym", accent: "#DC2626", size: "md", x: 82, y: 24 },
  { id: "gym", label: "Gym", category: "Sports & Gym", accent: "#18181B", size: "lg", x: 34, y: 40 },
  { id: "nursing", label: "Nursing", category: "Campus Life", accent: "#059669", size: "md", x: 68, y: 38 },
  { id: "basang-kilikili", label: "Basang kilikili", category: "Campus Life", accent: "#0284C7", size: "md", x: 16, y: 58 },
  { id: "outdoors", label: "Outdoors", category: "Culture & Hobbies", accent: "#15803D", size: "lg", x: 50, y: 56 },
  { id: "iced-coffee", label: "Iced Coffee", category: "Food & Drinks", accent: "#92400E", size: "md", x: 84, y: 55 },
  { id: "opm-indie", label: "OPM Indie", category: "Culture & Hobbies", accent: "#7C3AED", size: "md", x: 26, y: 78 },
  { id: "late-study", label: "Late Night Sturdy", category: "Campus Life", accent: "#4338CA", size: "sm", x: 56, y: 76 },
  { id: "photography", label: "Photography", category: "Culture & Hobbies", accent: "#DB2777", size: "sm", x: 78, y: 78 },
  { id: "valorant", label: "Valorant", category: "Culture & Hobbies", accent: "#E11D48", size: "sm", x: 10, y: 38 },
  { id: "thrift-fits", label: "Thrift Fits", category: "Culture & Hobbies", accent: "#B45309", size: "sm", x: 40, y: 88 },
  { id: "street-food", label: "Street Food", category: "Food & Drinks", accent: "#D97706", size: "sm", x: 66, y: 90 },
  { id: "campus-gigs", label: "Campus Gigs", category: "Campus Life", accent: "#7B1113", size: "md", x: 90, y: 40 },
];

export const CAMPUS_SPOTS: string[] = [
  "PGN Building Lobby",
  "GGN Ground Floor",
  "SJH Study Hall",
  "HAU Chapel Plaza",
  "University Library",
  "Main Cafeteria",
  "Covered Court",
  "Plaza of Martyrs",
];
