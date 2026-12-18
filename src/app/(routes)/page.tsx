import { FeedExperience } from "@/components/FeedExperience";
import { PageTransition } from "@/components/PageTransition";

export default function HomePage() {
  return (
    <PageTransition>
      <FeedExperience />
    </PageTransition>
  );
}
