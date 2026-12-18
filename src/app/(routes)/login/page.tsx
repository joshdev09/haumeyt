import type { Metadata } from "next";
import { LoginExperience } from "@/components/LoginExperience";

export const metadata: Metadata = {
  title: "Sign In | HAUmeyt",
  description:
    "Verify your @student.hau.edu.ph email with Microsoft Outlook Authenticator to enter HAUmeyt.",
};

export default function LoginPage() {
  return <LoginExperience />;
}
