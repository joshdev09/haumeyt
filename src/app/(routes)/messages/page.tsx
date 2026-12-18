import type { Metadata } from "next";
import { MessagesExperience } from "@/components/MessagesExperience";
import { PageTransition } from "@/components/PageTransition";

export const metadata: Metadata = {
  title: "Messages | HAUmeyt",
  description:
    "Direct messaging for verified HAU Angelites with document sharing, campus snaps, voice/video calls, and Session Details cards.",
};

export default function MessagesPage() {
  return (
    <PageTransition>
      <MessagesExperience />
    </PageTransition>
  );
}
