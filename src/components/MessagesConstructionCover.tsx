import Link from "next/link";
import {
  ArrowLeft,
  FileText,
  MessageCircle,
  StickyNote,
  Video,
} from "lucide-react";

export function MessagesConstructionCover() {
  return (
    <section
      aria-labelledby="messages-construction-heading"
      className="mx-auto flex min-h-[calc(100dvh-11rem)] w-full max-w-2xl flex-col items-center justify-center px-6 py-8 text-center md:min-h-dvh"
    >
      <svg
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Construction"
        fill="currentColor"
        viewBox="-41.0 -0.0 244.0 244.0"
        className="mx-auto h-28 w-auto text-zinc-950 sm:h-32"
      >
        <g transform="translate(0.000000,244.000000) scale(0.100000,-0.100000)">
          <path d="M502 2252 c-15 -16 -47 -36 -72 -46 -84 -32 -181 -133 -209 -219 -7 -19 -23 -43 -37 -51 -19 -13 -24 -25 -24 -61 0 -49 16 -65 67 -65 l29 0 -4 -61 c-10 -143 59 -264 190 -330 31 -16 75 -31 97 -35 40 -6 41 -7 41 -48 0 -39 -5 -46 -88 -126 -84 -81 -107 -109 -181 -224 -23 -38 -28 -52 -20 -63 21 -25 37 -13 94 75 51 76 179 222 195 222 3 0 4 -96 2 -212 -3 -196 -5 -219 -28 -283 -13 -38 -29 -79 -34 -90 -13 -28 -76 -195 -85 -225 -16 -54 -55 -130 -67 -130 -7 0 -28 -9 -47 -21 -31 -19 -32 -21 -16 -38 16 -18 18 -18 71 3 52 20 56 24 80 81 13 33 31 80 39 105 20 63 63 179 80 216 8 17 19 42 24 55 8 22 11 20 35 -34 14 -32 26 -61 26 -66 0 -5 8 -26 17 -47 21 -49 58 -151 85 -232 l20 -62 55 -16 c110 -32 114 15 4 65 -7 4 -33 60 -57 126 -23 66 -47 128 -52 140 -6 11 -15 36 -22 55 -6 19 -18 46 -25 60 -37 72 -45 131 -45 348 l0 214 63 -35 c171 -96 175 -97 294 -97 61 0 131 -3 157 -6 l46 -7 0 -213 0 -214 -88 0 c-55 0 -92 -4 -100 -12 -17 -17 -15 -174 2 -240 21 -82 40 -119 85 -170 55 -62 115 -86 172 -69 61 18 120 83 157 173 30 71 32 85 32 191 0 96 -3 116 -16 121 -9 3 -54 6 -100 6 l-84 0 0 255 c0 219 2 255 15 255 8 0 30 15 50 34 30 29 35 41 35 78 0 24 -5 49 -12 56 -19 19 -212 16 -232 -4 -37 -37 4 -143 62 -158 12 -4 22 -11 22 -16 0 -6 -57 -10 -144 -10 l-144 0 -69 36 c-37 20 -98 52 -135 71 l-68 34 0 43 c0 43 0 44 41 50 60 10 148 58 196 108 23 24 53 71 68 107 22 54 26 76 23 137 l-3 74 28 0 c15 0 36 9 47 20 28 28 25 67 -8 98 -15 15 -33 46 -40 68 -22 75 -128 186 -200 208 -13 4 -38 23 -57 42 -34 33 -36 34 -121 34 -81 0 -87 -1 -112 -28z m183 -139 c0 -119 9 -148 40 -123 11 9 15 33 15 96 0 46 3 84 8 84 4 0 30 -13 58 -30 65 -37 107 -87 134 -160 14 -37 32 -65 52 -80 24 -17 27 -24 17 -31 -8 -5 -191 -9 -406 -9 -388 0 -393 0 -393 20 0 12 10 24 24 29 17 7 26 22 35 55 20 81 124 186 196 198 18 3 20 -4 25 -87 5 -82 7 -90 25 -90 19 0 20 8 23 123 l3 123 72 -3 72 -3 0 -112z m226 -330 c25 -65 -16 -206 -75 -261 -72 -66 -134 -92 -226 -92 -100 0 -182 36 -243 107 -52 60 -80 177 -61 251 l6 22 294 0 294 0 11 -27z m392 -510 c-19 -55 -78 -70 -120 -31 -41 38 -31 48 52 48 67 0 74 -2 68 -17z m105 -761 c-8 -141 -60 -243 -144 -285 -27 -14 -34 -14 -60 -1 -94 49 -144 152 -144 302 l0 72 70 0 70 0 0 -42 c0 -52 11 -71 36 -66 15 2 20 13 22 48 1 25 4 50 6 55 2 6 33 9 76 7 l72 -4 -4 -86z M492 1724 c-5 -9 -7 -25 -5 -35 7 -24 49 -25 62 -1 21 38 -36 74 -57 36z M680 1725 c-18 -21 -3 -55 25 -55 15 0 26 7 30 20 7 23 -10 50 -30 50 -7 0 -18 -7 -25 -15z" />
        </g>
      </svg>

      <h1
        id="messages-construction-heading"
        className="mt-6 text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl"
      >
        The developer is LAZY pls bear with him
      </h1>

      <p className="mt-2.5 max-w-md text-sm leading-relaxed text-zinc-700">
        Messages is still being planned and built. Here is what to expect:
      </p>

      <ul
        aria-label="What to expect in Messages"
        className="mx-auto mt-5 w-full max-w-md space-y-3 text-left"
      >
        <li className="flex items-start gap-3">
          <MessageCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7B1113]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="text-sm leading-relaxed text-zinc-700">
            <span className="font-semibold text-zinc-950">
              Messaging connected friends:
            </span>{" "}
            Chat directly with your verified HAU connections.
          </p>
        </li>

        <li className="flex items-start gap-3">
          <FileText
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7B1113]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="text-sm leading-relaxed text-zinc-700">
            <span className="font-semibold text-zinc-950">
              Send pictures, docx, and PDFs:
            </span>{" "}
            Share campus photos, notes, and school files in chat.
          </p>
        </li>

        <li className="flex items-start gap-3">
          <Video
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7B1113]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="text-sm leading-relaxed text-zinc-700">
            <span className="font-semibold text-zinc-950">
              Call and video call:
            </span>{" "}
            Start quick voice or video calls right inside your conversations.
          </p>
        </li>

        <li className="flex items-start gap-3">
          <StickyNote
            className="mt-0.5 h-4 w-4 shrink-0 text-[#7B1113]"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <p className="text-sm leading-relaxed text-zinc-700">
            <span className="font-semibold text-zinc-950">Add notes:</span>{" "}
            Post short status notes at the top of your inbox for friends to see.
          </p>
        </li>
      </ul>

      <Link
        href="/"
        className="mt-6 inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-full bg-[#7B1113] px-6 text-sm font-semibold text-white transition hover:bg-[#5E0D0F] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
      >
        <ArrowLeft
          className="h-4 w-4"
          strokeWidth={1.5}
          aria-hidden="true"
        />
        <span>Back to Feed</span>
      </Link>
    </section>
  );
}
