"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import {
  Clock,
  Coffee,
  Flame,
  Hand,
  Heart,
  Music,
  Search,
  Smile,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface EmojiEntry {
  emoji: string;
  name: string;
  keywords: string;
}

type CategoryId =
  | "recent"
  | "smileys"
  | "gestures"
  | "hearts"
  | "food"
  | "campus"
  | "vibes";

interface EmojiCategory {
  id: CategoryId;
  label: string;
  items: EmojiEntry[];
}

const RECENT_STORAGE_KEY = "haumeyt_recent_emojis";

const DEFAULT_RECENTS: string[] = [
  "😂",
  "❤️",
  "😭",
  "😍",
  "🔥",
  "👍",
  "🥺",
  "✨",
  "😊",
  "🙏",
  "💀",
  "🫶",
  "🤣",
  "😎",
  "🎉",
  "💯",
];

const SMILEYS: EmojiEntry[] = [
  { emoji: "😀", name: "Grinning face", keywords: "smile happy joy" },
  { emoji: "😃", name: "Grinning big eyes", keywords: "smile happy" },
  { emoji: "😄", name: "Grinning smiling eyes", keywords: "happy laugh" },
  { emoji: "😁", name: "Beaming face", keywords: "grin happy cheese" },
  { emoji: "😆", name: "Squinting laugh", keywords: "haha lol laugh" },
  { emoji: "😅", name: "Grinning sweat", keywords: "phew awkward relief" },
  { emoji: "🤣", name: "Rolling on floor laughing", keywords: "rofl lmao funny" },
  { emoji: "😂", name: "Tears of joy", keywords: "lol laugh cry funny" },
  { emoji: "🙂", name: "Slightly smiling", keywords: "ok polite smile" },
  { emoji: "🙃", name: "Upside down face", keywords: "sarcasm silly" },
  { emoji: "😉", name: "Winking face", keywords: "wink flirt joke" },
  { emoji: "😊", name: "Smiling eyes", keywords: "warm blush happy" },
  { emoji: "😇", name: "Halo face", keywords: "angel innocent good" },
  { emoji: "🥰", name: "Smiling with hearts", keywords: "love adore crush" },
  { emoji: "😍", name: "Heart eyes", keywords: "love cute omg" },
  { emoji: "🤩", name: "Star struck", keywords: "wow excited idol" },
  { emoji: "😘", name: "Blowing a kiss", keywords: "kiss love muah" },
  { emoji: "😗", name: "Kissing face", keywords: "kiss whistle" },
  { emoji: "😚", name: "Kissing closed eyes", keywords: "kiss blush" },
  { emoji: "😋", name: "Savoring food", keywords: "yum tasty delicious" },
  { emoji: "😛", name: "Tongue out", keywords: "bleh silly playful" },
  { emoji: "😜", name: "Winking tongue", keywords: "crazy goofy joke" },
  { emoji: "🤪", name: "Zany face", keywords: "wild goofy crazy" },
  { emoji: "😝", name: "Squinting tongue", keywords: "tease funny" },
  { emoji: "🤑", name: "Money mouth", keywords: "rich cash payday" },
  { emoji: "🤗", name: "Hugging face", keywords: "hug warm comfort" },
  { emoji: "🤭", name: "Hand over mouth", keywords: "oops giggle secret" },
  { emoji: "🤫", name: "Shushing face", keywords: "quiet secret shh" },
  { emoji: "🤔", name: "Thinking face", keywords: "hmm wonder question" },
  { emoji: "🤐", name: "Zipper mouth", keywords: "secret quiet lips" },
  { emoji: "🤨", name: "Raised eyebrow", keywords: "sus doubt really" },
  { emoji: "😐", name: "Neutral face", keywords: "meh blank" },
  { emoji: "😑", name: "Expressionless face", keywords: "done sigh flat" },
  { emoji: "😶", name: "No mouth", keywords: "speechless silent" },
  { emoji: "😏", name: "Smirking face", keywords: "smug flirt smooth" },
  { emoji: "😒", name: "Unamused face", keywords: "annoyed side eye" },
  { emoji: "🙄", name: "Rolling eyes", keywords: "ugh whatever" },
  { emoji: "😬", name: "Grimacing face", keywords: "yikes awkward cringe" },
  { emoji: "😮‍💨", name: "Exhaling face", keywords: "sigh relief tired" },
  { emoji: "😌", name: "Relieved face", keywords: "peace calm chill" },
  { emoji: "😔", name: "Pensive face", keywords: "sad down sorry" },
  { emoji: "😪", name: "Sleepy face", keywords: "tired nap sleep" },
  { emoji: "🤤", name: "Drooling face", keywords: "hungry craving yum" },
  { emoji: "😴", name: "Sleeping face", keywords: "zzz sleep bed night" },
  { emoji: "😷", name: "Face with mask", keywords: "sick health" },
  { emoji: "🤒", name: "Face with thermometer", keywords: "fever sick" },
  { emoji: "🥵", name: "Hot face", keywords: "heat sweat spicy" },
  { emoji: "🥶", name: "Cold face", keywords: "freeze chilly aircon" },
  { emoji: "🥴", name: "Woozy face", keywords: "dizzy tired exam" },
  { emoji: "😵‍💫", name: "Spiral eyes", keywords: "confused dizzy" },
  { emoji: "🤯", name: "Exploding head", keywords: "mind blown shock" },
  { emoji: "🤠", name: "Cowboy hat", keywords: "yeehaw chill" },
  { emoji: "🥳", name: "Partying face", keywords: "birthday celebrate congrats" },
  { emoji: "😎", name: "Sunglasses face", keywords: "cool swag chill" },
  { emoji: "🤓", name: "Nerd face", keywords: "study glasses smart" },
  { emoji: "🧐", name: "Monocle face", keywords: "inspect hmm" },
  { emoji: "😕", name: "Confused face", keywords: "unsure huh" },
  { emoji: "😟", name: "Worried face", keywords: "anxious stress" },
  { emoji: "😮", name: "Open mouth", keywords: "omg shock gasp" },
  { emoji: "😳", name: "Flushed face", keywords: "shy embarrassed blush" },
  { emoji: "🥺", name: "Pleading face", keywords: "please cute puppy" },
  { emoji: "🥹", name: "Holding back tears", keywords: "touched proud emotional" },
  { emoji: "😦", name: "Frowning open mouth", keywords: "no shocked" },
  { emoji: "😨", name: "Fearful face", keywords: "scared panic" },
  { emoji: "😰", name: "Anxious sweat", keywords: "nervous deadline" },
  { emoji: "😥", name: "Sad relieved", keywords: "phew sad" },
  { emoji: "😢", name: "Crying face", keywords: "sad tear" },
  { emoji: "😭", name: "Loudly crying", keywords: "sob sad laugh dramatic" },
  { emoji: "😱", name: "Screaming fear", keywords: "omg shock horror" },
  { emoji: "😖", name: "Confounded face", keywords: "ugh frustrated" },
  { emoji: "😩", name: "Weary face", keywords: "tired exam done" },
  { emoji: "😤", name: "Steam from nose", keywords: "proud huff mad" },
  { emoji: "😡", name: "Enraged face", keywords: "angry mad rage" },
  { emoji: "🤬", name: "Cursing face", keywords: "mad frustrated" },
  { emoji: "💀", name: "Skull", keywords: "dead funny lmao" },
  { emoji: "🤡", name: "Clown face", keywords: "silly joke fooled" },
  { emoji: "👻", name: "Ghost", keywords: "boo spooky ghosted" },
  { emoji: "🫠", name: "Melting face", keywords: "melt shy heat tired" },
  { emoji: "🫡", name: "Saluting face", keywords: "yes sir respect copy" },
  { emoji: "🫣", name: "Peeking eye", keywords: "shy scared peek" },
];

const GESTURES: EmojiEntry[] = [
  { emoji: "👋", name: "Waving hand", keywords: "hi hello bye wave" },
  { emoji: "🤚", name: "Raised back of hand", keywords: "stop hi" },
  { emoji: "✋", name: "Raised hand", keywords: "high five stop" },
  { emoji: "👌", name: "OK hand", keywords: "perfect nice good" },
  { emoji: "🤌", name: "Pinched fingers", keywords: "chef kiss italian" },
  { emoji: "✌️", name: "Victory hand", keywords: "peace two" },
  { emoji: "🤞", name: "Crossed fingers", keywords: "luck hope please" },
  { emoji: "🤟", name: "Love you gesture", keywords: "ily rock" },
  { emoji: "🤘", name: "Sign of horns", keywords: "rock music concert" },
  { emoji: "🤙", name: "Call me hand", keywords: "shaka chill call" },
  { emoji: "👈", name: "Point left", keywords: "left there" },
  { emoji: "👉", name: "Point right", keywords: "right there" },
  { emoji: "👆", name: "Point up", keywords: "above this" },
  { emoji: "👇", name: "Point down", keywords: "below look" },
  { emoji: "👍", name: "Thumbs up", keywords: "yes good ok like approve" },
  { emoji: "👎", name: "Thumbs down", keywords: "no bad dislike" },
  { emoji: "✊", name: "Raised fist", keywords: "fight strong solidarity" },
  { emoji: "👊", name: "Oncoming fist", keywords: "fist bump bro" },
  { emoji: "👏", name: "Clapping hands", keywords: "bravo congrats applause" },
  { emoji: "🙌", name: "Raising hands", keywords: "yay hype celebrate" },
  { emoji: "🫶", name: "Heart hands", keywords: "love appreciate cute" },
  { emoji: "👐", name: "Open hands", keywords: "hug welcome" },
  { emoji: "🤝", name: "Handshake", keywords: "deal agree team" },
  { emoji: "🙏", name: "Folded hands", keywords: "please thank you pray" },
  { emoji: "💪", name: "Flexed biceps", keywords: "gym strong workout" },
  { emoji: "✍️", name: "Writing hand", keywords: "notes study write" },
  { emoji: "👀", name: "Eyes", keywords: "look tea chismis watch" },
  { emoji: "🧠", name: "Brain", keywords: "smart study big brain" },
  { emoji: "🫡", name: "Salute", keywords: "roger respect" },
  { emoji: "💁", name: "Tipping hand", keywords: "sassy help" },
  { emoji: "🙋", name: "Person raising hand", keywords: "me volunteer question" },
  { emoji: "🤦", name: "Facepalm", keywords: "ugh mistake" },
];

const HEARTS: EmojiEntry[] = [
  { emoji: "❤️", name: "Red heart", keywords: "love heart like" },
  { emoji: "🧡", name: "Orange heart", keywords: "love warm" },
  { emoji: "💛", name: "Yellow heart", keywords: "love gold hau friend" },
  { emoji: "💚", name: "Green heart", keywords: "love green" },
  { emoji: "💙", name: "Blue heart", keywords: "love blue" },
  { emoji: "💜", name: "Purple heart", keywords: "love violet" },
  { emoji: "🖤", name: "Black heart", keywords: "love dark aesthetic" },
  { emoji: "🤍", name: "White heart", keywords: "love pure clean" },
  { emoji: "🤎", name: "Brown heart", keywords: "love coffee warm" },
  { emoji: "🩷", name: "Pink heart", keywords: "love cute soft" },
  { emoji: "💖", name: "Sparkling heart", keywords: "love shine" },
  { emoji: "💗", name: "Growing heart", keywords: "love sweet" },
  { emoji: "💓", name: "Beating heart", keywords: "love pulse" },
  { emoji: "💞", name: "Revolving hearts", keywords: "love mutual" },
  { emoji: "💕", name: "Two hearts", keywords: "love couple" },
  { emoji: "💘", name: "Heart with arrow", keywords: "crush love cupid" },
  { emoji: "💝", name: "Heart with ribbon", keywords: "gift love" },
  { emoji: "❤️‍🔥", name: "Heart on fire", keywords: "passion love hype" },
  { emoji: "💔", name: "Broken heart", keywords: "sad heartbreak" },
  { emoji: "❣️", name: "Heart exclamation", keywords: "love emphasis" },
  { emoji: "💋", name: "Kiss mark", keywords: "kiss lips" },
  { emoji: "💌", name: "Love letter", keywords: "message crush mail" },
  { emoji: "🫶", name: "Heart hands", keywords: "love care" },
  { emoji: "🫂", name: "People hugging", keywords: "hug comfort care" },
];

const FOOD: EmojiEntry[] = [
  { emoji: "☕", name: "Hot beverage", keywords: "coffee cafe study" },
  { emoji: "🧋", name: "Bubble tea", keywords: "milktea boba drink" },
  { emoji: "🍵", name: "Matcha tea", keywords: "matcha green tea" },
  { emoji: "🥤", name: "Cup with straw", keywords: "iced drink soda" },
  { emoji: "🧃", name: "Juice box", keywords: "juice drink" },
  { emoji: "🍕", name: "Pizza", keywords: "food slice party" },
  { emoji: "🍔", name: "Burger", keywords: "food lunch dinner" },
  { emoji: "🍟", name: "French fries", keywords: "food snack" },
  { emoji: "🍗", name: "Poultry leg", keywords: "chicken food jollibee" },
  { emoji: "🍜", name: "Steaming bowl", keywords: "ramen noodles soup" },
  { emoji: "🍚", name: "Cooked rice", keywords: "rice meal kanin" },
  { emoji: "🍱", name: "Bento box", keywords: "lunch meal box" },
  { emoji: "🌮", name: "Taco", keywords: "food mexican" },
  { emoji: "🌯", name: "Burrito", keywords: "food wrap" },
  { emoji: "🍰", name: "Shortcake", keywords: "cake dessert sweet" },
  { emoji: "🧁", name: "Cupcake", keywords: "dessert sweet" },
  { emoji: "🍩", name: "Doughnut", keywords: "donut snack sweet" },
  { emoji: "🍪", name: "Cookie", keywords: "snack sweet bake" },
  { emoji: "🍦", name: "Soft ice cream", keywords: "dessert cold sweet" },
  { emoji: "🍓", name: "Strawberry", keywords: "fruit berry" },
  { emoji: "🥭", name: "Mango", keywords: "fruit sweet" },
  { emoji: "🍫", name: "Chocolate bar", keywords: "sweet candy" },
  { emoji: "🍿", name: "Popcorn", keywords: "movie snack drama" },
  { emoji: "🥂", name: "Clinking glasses", keywords: "cheers toast" },
];

const CAMPUS: EmojiEntry[] = [
  { emoji: "🎵", name: "Musical note", keywords: "music song audio" },
  { emoji: "🎶", name: "Musical notes", keywords: "music playlist tune" },
  { emoji: "🎧", name: "Headphone", keywords: "listen music study" },
  { emoji: "🎤", name: "Microphone", keywords: "sing karaoke voice" },
  { emoji: "🎸", name: "Guitar", keywords: "music band jam" },
  { emoji: "🎹", name: "Musical keyboard", keywords: "piano music" },
  { emoji: "🥁", name: "Drum", keywords: "beat rhythm music" },
  { emoji: "📚", name: "Books", keywords: "study library class exam" },
  { emoji: "📖", name: "Open book", keywords: "read review notes" },
  { emoji: "📝", name: "Memo", keywords: "notes write quiz" },
  { emoji: "💻", name: "Laptop", keywords: "code work study tech" },
  { emoji: "📱", name: "Mobile phone", keywords: "phone text call" },
  { emoji: "📷", name: "Camera", keywords: "photo pic snapshot" },
  { emoji: "🎬", name: "Clapper board", keywords: "movie film video" },
  { emoji: "🎓", name: "Graduation cap", keywords: "school university college grad" },
  { emoji: "🏫", name: "School", keywords: "campus hau class" },
  { emoji: "🏀", name: "Basketball", keywords: "sport game court" },
  { emoji: "🏐", name: "Volleyball", keywords: "sport game" },
  { emoji: "⚽", name: "Soccer ball", keywords: "football sport" },
  { emoji: "🏃", name: "Person running", keywords: "late run cardio" },
  { emoji: "🎮", name: "Video game", keywords: "gaming play controller" },
  { emoji: "🚌", name: "Bus", keywords: "commute ride campus" },
  { emoji: "📍", name: "Round pushpin", keywords: "location meet spot" },
  { emoji: "⏰", name: "Alarm clock", keywords: "time morning class" },
];

const VIBES: EmojiEntry[] = [
  { emoji: "🔥", name: "Fire", keywords: "lit hot hype awesome" },
  { emoji: "💯", name: "Hundred points", keywords: "real facts 100 agree" },
  { emoji: "✨", name: "Sparkles", keywords: "shine aesthetic magic" },
  { emoji: "⭐", name: "Star", keywords: "favorite best great" },
  { emoji: "🌟", name: "Glowing star", keywords: "bright shine" },
  { emoji: "⚡", name: "High voltage", keywords: "fast energy lightning" },
  { emoji: "🎉", name: "Party popper", keywords: "congrats celebrate yay" },
  { emoji: "🎊", name: "Confetti ball", keywords: "party celebrate" },
  { emoji: "🏆", name: "Trophy", keywords: "win champion award" },
  { emoji: "👑", name: "Crown", keywords: "king queen icon" },
  { emoji: "🚀", name: "Rocket", keywords: "launch fast go" },
  { emoji: "🌈", name: "Rainbow", keywords: "color pride happy" },
  { emoji: "☀️", name: "Sun", keywords: "morning bright sunny" },
  { emoji: "🌙", name: "Crescent moon", keywords: "night late chill" },
  { emoji: "🌧️", name: "Cloud with rain", keywords: "rain weather cozy" },
  { emoji: "🌸", name: "Cherry blossom", keywords: "flower spring cute" },
  { emoji: "🌹", name: "Rose", keywords: "flower romance" },
  { emoji: "🦋", name: "Butterfly", keywords: "aesthetic pretty" },
  { emoji: "🍀", name: "Four leaf clover", keywords: "luck exam hope" },
  { emoji: "🐶", name: "Dog face", keywords: "cute puppy pet" },
  { emoji: "🐱", name: "Cat face", keywords: "cute kitty pet" },
  { emoji: "🐼", name: "Panda", keywords: "cute bear" },
  { emoji: "🐧", name: "Penguin", keywords: "cute bird" },
  { emoji: "🫡", name: "Saluting", keywords: "respect yes" },
  { emoji: "💤", name: "Zzz", keywords: "sleepy tired" },
  { emoji: "💬", name: "Speech balloon", keywords: "chat talk dm" },
  { emoji: "🔔", name: "Bell", keywords: "alert notif" },
  { emoji: "📌", name: "Pushpin", keywords: "pin remember save" },
];

const CATEGORIES: EmojiCategory[] = [
  { id: "smileys", label: "Smileys", items: SMILEYS },
  { id: "gestures", label: "Gestures", items: GESTURES },
  { id: "hearts", label: "Hearts", items: HEARTS },
  { id: "food", label: "Food & Drinks", items: FOOD },
  { id: "campus", label: "Music & Campus", items: CAMPUS },
  { id: "vibes", label: "Vibes", items: VIBES },
];

const ALL_ENTRIES: EmojiEntry[] = CATEGORIES.flatMap((c) => c.items);
const ENTRY_BY_EMOJI = new Map<string, EmojiEntry>();
for (const entry of ALL_ENTRIES) {
  if (!ENTRY_BY_EMOJI.has(entry.emoji)) {
    ENTRY_BY_EMOJI.set(entry.emoji, entry);
  }
}

const TAB_ORDER: { id: CategoryId; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "smileys", label: "Smileys" },
  { id: "gestures", label: "Gestures" },
  { id: "hearts", label: "Hearts" },
  { id: "food", label: "Food & Drinks" },
  { id: "campus", label: "Music & Campus" },
  { id: "vibes", label: "Vibes" },
];

function readRecents(): string[] {
  if (typeof window === "undefined") return DEFAULT_RECENTS;
  try {
    const raw = window.localStorage.getItem(RECENT_STORAGE_KEY);
    if (!raw) return DEFAULT_RECENTS;
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return DEFAULT_RECENTS;
    const clean = parsed
      .filter((x): x is string => typeof x === "string" && x.trim().length > 0)
      .slice(0, 24);
    return clean.length > 0 ? clean : DEFAULT_RECENTS;
  } catch {
    return DEFAULT_RECENTS;
  }
}

function saveRecent(emoji: string, current: string[]): string[] {
  const next = [emoji, ...current.filter((item) => item !== emoji)].slice(0, 24);
  try {
    window.localStorage.setItem(RECENT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

function TabIcon({ id }: { id: CategoryId }) {
  const cls = "h-4.5 w-4.5";
  switch (id) {
    case "recent":
      return <Clock aria-hidden="true" className={cls} strokeWidth={1.6} />;
    case "smileys":
      return <Smile aria-hidden="true" className={cls} strokeWidth={1.6} />;
    case "gestures":
      return <Hand aria-hidden="true" className={cls} strokeWidth={1.6} />;
    case "hearts":
      return <Heart aria-hidden="true" className={cls} strokeWidth={1.6} />;
    case "food":
      return <Coffee aria-hidden="true" className={cls} strokeWidth={1.6} />;
    case "campus":
      return <Music aria-hidden="true" className={cls} strokeWidth={1.6} />;
    case "vibes":
      return <Flame aria-hidden="true" className={cls} strokeWidth={1.6} />;
  }
}

export interface MessageEmojiPickerProps {
  open: boolean;
  onSelect: (emoji: string) => void;
  onClose: () => void;
  anchorRef?: RefObject<HTMLElement | null>;
}

export default function MessageEmojiPicker({
  open,
  onSelect,
  onClose,
  anchorRef,
}: MessageEmojiPickerProps) {
  const [activeTab, setActiveTab] = useState<CategoryId>("smileys");
  const [search, setSearch] = useState("");
  const [recents, setRecents] = useState<string[]>(DEFAULT_RECENTS);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const tabRefs = useRef<Partial<Record<CategoryId, HTMLButtonElement | null>>>({});

  useEffect(() => {
    if (!open) return;
    const loaded = readRecents();
    const timer = window.setTimeout(() => {
      setRecents(loaded);
      searchInputRef.current?.focus();
    }, 10);

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        anchorRef?.current?.focus();
      }
    };

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target)) return;
      if (anchorRef?.current?.contains(target)) return;
      onClose();
    };

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [anchorRef, onClose, open]);

  const query = search.trim().toLowerCase();

  const displayedEntries = useMemo<EmojiEntry[]>(() => {
    if (query) {
      const seen = new Set<string>();
      return ALL_ENTRIES.filter((entry) => {
        if (seen.has(entry.emoji)) return false;
        const match =
          entry.name.toLowerCase().includes(query) ||
          entry.keywords.toLowerCase().includes(query) ||
          entry.emoji === query;
        if (match) seen.add(entry.emoji);
        return match;
      });
    }
    if (activeTab === "recent") {
      return recents.map(
        (emoji) =>
          ENTRY_BY_EMOJI.get(emoji) ?? {
            emoji,
            name: emoji,
            keywords: "",
          }
      );
    }
    return CATEGORIES.find((c) => c.id === activeTab)?.items ?? SMILEYS;
  }, [activeTab, query, recents]);

  if (!open) return null;

  const activeLabel = query
    ? `Search results (${displayedEntries.length})`
    : TAB_ORDER.find((t) => t.id === activeTab)?.label ?? "Emojis";

  function handleTabKeyDown(
    event: ReactKeyboardEvent<HTMLButtonElement>,
    idx: number
  ) {
    let nextIdx = idx;
    if (event.key === "ArrowRight") nextIdx = (idx + 1) % TAB_ORDER.length;
    else if (event.key === "ArrowLeft")
      nextIdx = (idx - 1 + TAB_ORDER.length) % TAB_ORDER.length;
    else if (event.key === "Home") nextIdx = 0;
    else if (event.key === "End") nextIdx = TAB_ORDER.length - 1;
    else return;

    event.preventDefault();
    const nextTab = TAB_ORDER[nextIdx].id;
    setSearch("");
    setActiveTab(nextTab);
    tabRefs.current[nextTab]?.focus();
  }

  function handlePick(emoji: string) {
    setRecents((prev) => saveRecent(emoji, prev));
    onSelect(emoji);
  }

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-label="Emoji picker"
      className="flex w-[min(336px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-3xl border border-zinc-300 bg-white shadow-[0_12px_36px_rgba(15,15,19,0.18)]"
    >
      {/* Search Bar */}
      <div className="border-b border-zinc-200 p-2.5">
        <div className="relative flex items-center">
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-3 h-4 w-4 text-zinc-600"
            strokeWidth={1.6}
          />
          <input
            ref={searchInputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search emojis..."
            aria-label="Search emojis"
            className="min-h-[38px] w-full rounded-full border border-zinc-300 bg-zinc-50 pr-9 pl-9 text-sm text-zinc-950 placeholder:text-zinc-600 outline-none focus:border-[#7B1113] focus:bg-white focus:ring-2 focus:ring-[#7B1113]/15"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch("");
                searchInputRef.current?.focus();
              }}
              aria-label="Clear emoji search"
              className="absolute right-1.5 flex h-7 w-7 cursor-pointer items-center justify-center rounded-full text-zinc-600 hover:bg-zinc-200 hover:text-zinc-950 focus-visible:outline-2 focus-visible:outline-[#7B1113]"
            >
              <X aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>
      </div>

      {/* Emoji Grid */}
      <div className="subtle-scrollbar h-[228px] overflow-y-auto overscroll-contain px-2.5 pt-2 pb-2.5">
        <p className="mb-1.5 px-1 text-[11px] font-semibold tracking-wide text-zinc-700 uppercase">
          {activeLabel}
        </p>

        {displayedEntries.length === 0 ? (
          <p className="py-10 text-center text-xs font-medium text-zinc-700">
            No emojis match &ldquo;{search.trim()}&rdquo;.
          </p>
        ) : (
          <div className="grid grid-cols-8 gap-0.5">
            {displayedEntries.map((item) => (
              <button
                key={`${activeTab}-${item.emoji}-${item.name}`}
                type="button"
                onClick={() => handlePick(item.emoji)}
                aria-label={item.name}
                title={item.name}
                className="flex h-[38px] w-full cursor-pointer items-center justify-center rounded-xl text-[22px] leading-none transition hover:scale-110 hover:bg-zinc-100 active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-[#7B1113]"
              >
                <span aria-hidden="true">{item.emoji}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Category Tabs */}
      <div
        role="tablist"
        aria-label="Emoji categories"
        className="grid grid-cols-7 border-t border-zinc-200 bg-zinc-50/90"
      >
        {TAB_ORDER.map((tab, idx) => {
          const isActive = !query && activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => {
                tabRefs.current[tab.id] = el;
              }}
              type="button"
              role="tab"
              aria-selected={isActive}
              aria-label={tab.label}
              title={tab.label}
              tabIndex={isActive ? 0 : -1}
              onClick={() => {
                setSearch("");
                setActiveTab(tab.id);
              }}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
              className={cn(
                "flex min-h-[40px] cursor-pointer items-center justify-center border-t-2 transition focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#7B1113]",
                isActive
                  ? "border-t-[#7B1113] bg-white text-[#7B1113]"
                  : "border-t-transparent text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
              )}
            >
              <TabIcon id={tab.id} />
            </button>
          );
        })}
      </div>
    </div>
  );
}
