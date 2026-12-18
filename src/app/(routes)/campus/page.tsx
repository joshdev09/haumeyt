import type { Metadata } from "next";
import { CampusExperience } from "@/components/CampusExperience";
import { PageTransition } from "@/components/PageTransition";

export const metadata: Metadata = {
  title: "Campus Events & Orgs | HAUmeyt",
  description:
    "Explore Holy Angel University school events and student organizations across SEA, SOC, SNAMS, CCJEF, SHTM, SBA, and BED.",
};

export default function CampusPage() {
  return (
    <PageTransition>
      <CampusExperience />
    </PageTransition>
  );
}
