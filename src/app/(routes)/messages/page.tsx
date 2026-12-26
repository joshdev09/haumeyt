import { Suspense } from "react";
import type { Metadata } from "next";
import { MessagesExperience } from "@/components/MessagesExperience";
import { PageTransition } from "@/components/PageTransition";
import { GenericPageSkeleton } from "@/components/SkeletonReveal";

export const metadata: Metadata = {
  title: "Messages | HAUmeyt",
  description:
    "Direct messaging for verified HAU Angelites with following and followers search and 24-hour Campus Notes.",
};

export default function MessagesPage() {
  return (
    <PageTransition>
      <Suspense fallback={<GenericPageSkeleton />}>
        <MessagesExperience />
      </Suspense>
    </PageTransition>
  );
}
