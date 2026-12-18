"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ShieldCheck } from "lucide-react";

export function Footer() {
  const pathname = usePathname();

  if (
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/onboarding") ||
    pathname?.startsWith("/messages")
  ) {
    return null;
  }

  return (
    <footer className="hidden border-t border-zinc-200/70 bg-white/60 py-5 text-xs text-zinc-600 md:block md:pl-64">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-6">
        <div className="flex items-center gap-2">
          <ShieldCheck
            aria-hidden="true"
            className="h-4 w-4 text-[#7B1113]"
            strokeWidth={1.5}
          />
          <span>
            HAUmeyt • Verified @student.hau.edu.ph Campus Network
          </span>
        </div>
        <div className="flex items-center gap-4">
          <Link
            href="/campus"
            className="rounded-md px-1 py-0.5 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            Events & Orgs
          </Link>
          <Link
            href="/tap-id"
            className="rounded-md px-1 py-0.5 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            Tap ID
          </Link>
          <Link
            href="/login"
            className="rounded-md px-1 py-0.5 hover:text-zinc-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            HAU Auth
          </Link>
        </div>
      </div>
    </footer>
  );
}
