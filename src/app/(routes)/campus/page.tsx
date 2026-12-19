import type { Metadata } from "next";
import { CampusConstructionCover } from "@/components/CampusConstructionCover";
import { CampusExperience } from "@/components/CampusExperience";
import { PageTransition } from "@/components/PageTransition";

// Set to false to remove the construction cover and reveal CampusExperience.
const SHOW_CAMPUS_CONSTRUCTION_COVER = true;

export const metadata: Metadata = {
  title: "Campus Events & Orgs | HAUmeyt",
  description:
    "Explore Holy Angel University school events and student organizations across SEA, SOC, SNAMS, CCJEF, SHTM, SBA, and BED.",
};

export default function CampusPage() {
  return (
    <PageTransition>
      {SHOW_CAMPUS_CONSTRUCTION_COVER ? (
        <CampusConstructionCover />
      ) : (
        <CampusExperience />
      )}
    </PageTransition>
  );
}
