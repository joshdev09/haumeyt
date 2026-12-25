"use client";

import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { usePathname, useRouter } from "next/navigation";
import { Navbar } from "@/components/Navbar";
import { AppShellSkeleton, SkeletonBlock } from "@/components/SkeletonReveal";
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

function LoginSkeletonOverlay() {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className="flex min-h-dvh w-full items-center justify-center bg-[#FAFAFB] px-4"
    >
      <span className="sr-only">Checking your HAUmeyt session...</span>
      <div className="w-full max-w-md space-y-5 rounded-3xl border border-zinc-200/80 bg-white p-7 shadow-sm">
        <div className="flex flex-col items-center gap-3">
          <SkeletonBlock className="h-16 w-16 rounded-full" />
          <SkeletonBlock className="h-5 w-32 rounded-full" />
          <SkeletonBlock className="h-3.5 w-52 rounded-full" />
        </div>
        <div className="space-y-3 pt-2">
          <SkeletonBlock className="h-12 w-full rounded-2xl" />
          <SkeletonBlock className="h-12 w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function AuthGate({ children }: AuthGateProps) {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();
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
        <AnimatePresence>
          {!isLoginReady && (
            <motion.div
              key="login-skeleton-overlay"
              initial={{ opacity: 1 }}
              exit={
                prefersReducedMotion
                  ? { opacity: 0, transition: { duration: 0.14 } }
                  : {
                      opacity: 0,
                      filter: "blur(4px)",
                      transition: { duration: 0.22, ease: [0.22, 1, 0.36, 1] },
                    }
              }
              className="fixed inset-0 z-[100] overflow-hidden bg-[#FAFAFB]"
            >
              <LoginSkeletonOverlay />
            </motion.div>
          )}
        </AnimatePresence>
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
      <AnimatePresence>
        {!isAppReady && (
          <motion.div
            key="app-skeleton-overlay"
            initial={{ opacity: 1 }}
            exit={
              prefersReducedMotion
                ? { opacity: 0, transition: { duration: 0.14 } }
                : {
                    opacity: 0,
                    filter: "blur(4px)",
                    transition: { duration: 0.24, ease: [0.22, 1, 0.36, 1] },
                  }
            }
            className="fixed inset-0 z-[100] overflow-hidden bg-[#FAFAFB]"
          >
            <AppShellSkeleton pathname={pathname ?? "/"} />
          </motion.div>
        )}
      </AnimatePresence>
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
        <motion.main
          id="main-content"
          tabIndex={-1}
          initial={false}
          animate={
            isAppReady
              ? prefersReducedMotion
                ? { opacity: 1 }
                : { opacity: 1, y: 0 }
              : prefersReducedMotion
                ? { opacity: 0 }
                : { opacity: 0, y: 6 }
          }
          transition={{
            duration: prefersReducedMotion ? 0.12 : 0.28,
            ease: [0.22, 1, 0.36, 1],
          }}
          className="w-full min-w-0 flex-1 overflow-x-clip pb-28 focus:outline-none md:pb-0 md:pl-64"
        >
          {children}
        </motion.main>
      </div>
    </>
  );
}
