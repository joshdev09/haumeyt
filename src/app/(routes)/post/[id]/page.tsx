import { Suspense } from "react";
import { PageTransition } from "@/components/PageTransition";
import { PostThreadExperience } from "@/components/PostThreadExperience";
import { ThreadSkeleton } from "@/components/SkeletonReveal";

export default function PostThreadPage() {
  return (
    <PageTransition>
      <Suspense fallback={<ThreadSkeleton />}>
        <PostThreadExperience />
      </Suspense>
    </PageTransition>
  );
}
