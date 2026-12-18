import type { Metadata } from "next";
import { OnboardingExperience } from "@/components/OnboardingExperience";

export const metadata: Metadata = {
  title: "Onboarding | HAUmeyt",
  description:
    "Set up your verified Holy Angel University student profile, avatar, and orbital campus vibe.",
};

export default function OnboardingPage() {
  return <OnboardingExperience />;
}
