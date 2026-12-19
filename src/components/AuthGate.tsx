"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { initPwaInstallCapture } from "@/lib/pwaInstall";
import {
  clearStoredSession,
  getStoredProfile,
  isValidHauEmail,
  saveStoredProfile,
  saveStoredSession,
} from "@/lib/utils";
import type { AuthSession, UserProfile } from "@/types";

interface AuthGateProps {
  children: ReactNode;
}

interface SessionApiResponse {
  ok?: boolean;
  authenticated?: boolean;
  session?: AuthSession | null;
  profile?: UserProfile | null;
}

type GateState = "checking" | "app-ready" | "login-ready" | "redirecting";

function hasMatchingSetupProfile(email: string): boolean {
  const profile = getStoredProfile();
  if (!profile) return false;
  return profile.email.trim().toLowerCase() === email.trim().toLowerCase();
}

function SessionSplashOverlay({ message }: { message: string }) {
  return (
    <div className="fixed inset-0 z-[100] flex min-h-dvh flex-col items-center justify-center bg-white px-4 text-[#0F0F13]">
      <div
        role="status"
        aria-live="polite"
        className="flex flex-col items-center gap-4"
      >
        <Image
          src="/logo/holyangel_logo.svg"
          alt="Holy Angel University"
          width={144}
          height={144}
          priority
          unoptimized
          className="h-32 w-32 object-contain sm:h-36 sm:w-36"
        />
        <p className="text-sm font-medium text-zinc-600">{message}</p>
      </div>
    </div>
  );
}

export function AuthGate({ children }: AuthGateProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [gateState, setGateState] = useState<GateState>("checking");

  const isLoginRoute =
    pathname === "/login" || pathname?.startsWith("/login/");
  const isOnboardingRoute =
    pathname === "/onboarding" || pathname?.startsWith("/onboarding/");

  useEffect(() => {
    initPwaInstallCapture();
  }, []);

  useEffect(() => {
    if (isOnboardingRoute) return;

    let cancelled = false;

    async function verifySession() {
      let validSession: AuthSession | null = null;
      let serverProfile: UserProfile | null = null;

      try {
        const res = await fetch("/api/auth/session", { cache: "no-store" });
        const data = (await res.json()) as SessionApiResponse;
        if (cancelled) return;

        if (
          res.ok &&
          data.ok &&
          data.authenticated &&
          data.session &&
          isValidHauEmail(data.session.email)
        ) {
          validSession = data.session;
          serverProfile = data.profile ?? null;
        }
      } catch {
        if (cancelled) return;
      }

      if (validSession) {
        saveStoredSession(validSession);
        if (serverProfile) {
          saveStoredProfile(serverProfile);
        }
        const hasProfile =
          Boolean(serverProfile) || hasMatchingSetupProfile(validSession.email);

        if (isLoginRoute) {
          setGateState("redirecting");
          router.replace(hasProfile ? "/" : "/onboarding");
          return;
        }

        if (!hasProfile) {
          setGateState("redirecting");
          router.replace("/onboarding");
          return;
        }

        setGateState("app-ready");
        return;
      }

      clearStoredSession();
      if (isLoginRoute) {
        setGateState("login-ready");
      } else {
        setGateState("redirecting");
        router.replace("/login");
      }
    }

    void verifySession();

    return () => {
      cancelled = true;
    };
  }, [isLoginRoute, isOnboardingRoute, pathname, router]);

  if (isOnboardingRoute) {
    return <div className="flex-1">{children}</div>;
  }

  if (isLoginRoute) {
    const isLoginReady = gateState === "login-ready";
    return (
      <>
        {!isLoginReady && (
          <SessionSplashOverlay message="Checking your HAUmeyt session..." />
        )}
        <div
          aria-hidden={!isLoginReady}
          inert={!isLoginReady}
          className={
            isLoginReady
              ? "flex-1"
              : "pointer-events-none invisible flex-1 select-none"
          }
        >
          {children}
        </div>
      </>
    );
  }

  const isAppReady = gateState === "app-ready";

  return (
    <>
      {!isAppReady && (
        <SessionSplashOverlay message="Verifying HAU student session..." />
      )}
      <div
        aria-hidden={!isAppReady}
        inert={!isAppReady}
        className={
          isAppReady
            ? "contents"
            : "pointer-events-none invisible flex flex-1 flex-col select-none"
        }
      >
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-xl focus:bg-[#0F0F13] focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
        >
          Skip to main content
        </a>
        {isAppReady && <Navbar />}
        <main
          id="main-content"
          tabIndex={-1}
          className="w-full min-w-0 flex-1 overflow-x-clip pb-28 focus:outline-none md:pb-0 md:pl-64"
        >
          {children}
        </main>
      </div>
    </>
  );
}
