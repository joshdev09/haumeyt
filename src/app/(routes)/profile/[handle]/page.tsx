import { Suspense } from "react";
import { PageTransition } from "@/components/PageTransition";
import { PublicProfileExperience } from "@/components/PublicProfileExperience";
import { ProfileSkeleton } from "@/components/SkeletonReveal";

export default function PublicProfilePage() {
  return (
    <PageTransition>
      <Suspense fallback={<ProfileSkeleton />}>
        <PublicProfileExperience />
      </Suspense>
    </PageTransition>
  );
}
