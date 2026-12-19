import type { Metadata } from "next";
import { MessagesConstructionCover } from "@/components/MessagesConstructionCover";
import { MessagesExperience } from "@/components/MessagesExperience";
import { PageTransition } from "@/components/PageTransition";

// Set to false to remove the construction cover and reveal MessagesExperience.
const SHOW_MESSAGES_CONSTRUCTION_COVER = true;

export const metadata: Metadata = {
  title: "Messages | HAUmeyt",
  description:
    "Direct messaging for verified HAU Angelites with document sharing, campus snaps, voice/video calls, and Session Details cards.",
};

export default function MessagesPage() {
  return (
    <PageTransition>
      {SHOW_MESSAGES_CONSTRUCTION_COVER ? (
        <MessagesConstructionCover />
      ) : (
        <MessagesExperience />
      )}
    </PageTransition>
  );
}
