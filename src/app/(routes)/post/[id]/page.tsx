import { Suspense } from "react";
import { PageTransition } from "@/components/PageTransition";
import { PostThreadExperience } from "@/components/PostThreadExperience";

function ThreadPageSkeleton() {
  return (
    <div className="mx-auto min-h-dvh w-full max-w-2xl px-4 py-6">
      <div className="mb-6 flex items-center gap-3 border-b border-zinc-200/80 pb-4">
        <div className="h-10 w-10 animate-pulse rounded-full bg-zinc-200" />
        <div className="h-5 w-24 animate-pulse rounded bg-zinc-200" />
      </div>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-11 w-11 animate-pulse rounded-full bg-zinc-200" />
          <div className="space-y-2">
            <div className="h-3.5 w-36 animate-pulse rounded bg-zinc-200" />
            <div className="h-3 w-24 animate-pulse rounded bg-zinc-100" />
          </div>
        </div>
        <div className="h-4 w-full animate-pulse rounded bg-zinc-200" />
        <div className="h-4 w-4/5 animate-pulse rounded bg-zinc-100" />
        <div className="h-48 w-full animate-pulse rounded-2xl bg-zinc-100" />
      </div>
    </div>
  );
}

export default function PostThreadPage() {
  return (
    <PageTransition>
      <Suspense fallback={<ThreadPageSkeleton />}>
        <PostThreadExperience />
      </Suspense>
    </PageTransition>
  );
}
