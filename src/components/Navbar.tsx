"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { motion, useReducedMotion } from "framer-motion";
import {
  Calendar,
  Download,
  Home,
  IdCard,
  LogOut,
  MessageCircle,
  Music2,
  User,
} from "lucide-react";
import { MobileNavBarCanvas } from "@/components/MobileNavBarCanvas";
import { NotificationBellButton } from "@/components/NotificationCenter";
import { PwaInstallModal } from "@/components/PwaInstallModal";
import { UserSearchBar } from "@/components/UserSearchBar";
import { DEMO_USER_PROFILE } from "@/lib/db";
import { shouldUnoptimizeImage } from "@/lib/mediaUtils";
import {
  getMobileNavHidden,
  subscribeMobileNavHidden,
} from "@/lib/mobileNavVisibility";
import {
  getPwaInstallSnapshot,
  getServerPwaInstallSnapshot,
  initPwaInstallCapture,
  promptNativePwaInstall,
  subscribePwaInstall,
} from "@/lib/pwaInstall";
import {
  clearStoredSession,
  cn,
  getStoredProfile,
  playAsmrSfx,
  subscribeStoredProfile,
} from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Feed", icon: Home },
  { href: "/tap-id", label: "Tap ID", icon: IdCard },
  { href: "/music", label: "Music Twin", icon: Music2 },
  { href: "/messages", label: "Messages", icon: MessageCircle },
  { href: "/campus", label: "Campus", icon: Calendar },
] as const;

const MOBILE_NAV_ITEMS = [
  ...NAV_ITEMS,
  { href: "/profile", label: "Profile", icon: User },
] as const;

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const prefersReducedMotion = useReducedMotion();

  const storedProfile = useSyncExternalStore(
    subscribeStoredProfile,
    getStoredProfile,
    () => null
  );
  const isClient = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const pwaState = useSyncExternalStore(
    subscribePwaInstall,
    getPwaInstallSnapshot,
    getServerPwaInstallSnapshot
  );
  const hideMobileChrome = useSyncExternalStore(
    subscribeMobileNavHidden,
    getMobileNavHidden,
    () => false
  );

  const isAuthFlow =
    pathname?.startsWith("/login") || pathname?.startsWith("/onboarding");

  const [hiddenForPath, setHiddenForPath] = useState<string | null>(null);
  const lastScrollYRef = useRef(0);
  const mobileHeaderVisible = hiddenForPath !== pathname;
  const [isInstallingPwa, setIsInstallingPwa] = useState(false);
  const [installGuideOpen, setInstallGuideOpen] = useState(false);

  useEffect(() => {
    initPwaInstallCapture();
  }, []);

  useEffect(() => {
    if (isAuthFlow) return;

    lastScrollYRef.current = Math.max(0, window.scrollY);
    let rafId: number | null = null;

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        rafId = null;
        const currentY = Math.max(0, window.scrollY);
        const delta = currentY - lastScrollYRef.current;

        if (currentY <= 24) {
          setHiddenForPath(null);
          lastScrollYRef.current = currentY;
          return;
        }

        if (Math.abs(delta) >= 6) {
          if (delta > 0 && currentY > 64) {
            setHiddenForPath(pathname ?? "/");
          } else if (delta < 0) {
            setHiddenForPath(null);
          }
          lastScrollYRef.current = currentY;
        }
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [isAuthFlow, pathname]);

  if (isAuthFlow) {
    return null;
  }

  const profile = storedProfile ?? DEMO_USER_PROFILE;
  const normalizedPath = pathname?.replace(/\/+$/, "") || "/";
  const ownHandleSlug = profile.handle.replace(/^@+/, "").trim().toLowerCase();
  const isProfileRoute =
    normalizedPath === "/profile" ||
    (Boolean(ownHandleSlug) &&
      normalizedPath.toLowerCase() === `/profile/${ownHandleSlug}`);
  const isNavItemActive = (href: string) => {
    if (href === "/") return normalizedPath === "/";
    if (href === "/profile") return isProfileRoute;
    return normalizedPath === href || normalizedPath.startsWith(`${href}/`);
  };
  const isMobileNavSuppressed =
    hideMobileChrome && Boolean(pathname?.startsWith("/messages"));
  const showInstallCta = isClient && !pwaState.installed;
  const mobileActiveIndex = MOBILE_NAV_ITEMS.findIndex((item) =>
    isNavItemActive(item.href)
  );

  async function handleInstallAppClick() {
    playAsmrSfx("click");
    if (pwaState.canNativeInstall) {
      setIsInstallingPwa(true);
      const outcome = await promptNativePwaInstall();
      setIsInstallingPwa(false);
      if (outcome === "unavailable") {
        setInstallGuideOpen(true);
      }
      return;
    }
    setInstallGuideOpen(true);
  }

  return (
    <>
      {/* Desktop Left Rail (X / IG inspired) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col justify-between border-r border-zinc-200/75 bg-white/78 px-4 py-6 backdrop-blur-md md:flex">
        <div className="space-y-4">
          <Link
            href="/"
            onClick={() => playAsmrSfx("click")}
            className="flex items-center gap-3 px-2"
          >
            <Image
              src="/logo/holyangel_logo.svg"
              alt="Holy Angel University"
              width={44}
              height={44}
              priority
              unoptimized
              className="h-11 w-11 shrink-0 object-contain"
            />
            <div>
              <span className="block text-base font-bold tracking-tight text-zinc-950">
                HAUmeyt
              </span>
              <span className="block text-[11px] font-medium text-zinc-600">
                Holy Angel University
              </span>
            </div>
          </Link>

          <UserSearchBar variant="sidebar" />

          <nav aria-label="Primary navigation" className="space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isNavItemActive(item.href);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => playAsmrSfx("tap")}
                  className={cn(
                    "relative flex min-h-[44px] items-center gap-3.5 rounded-2xl px-3.5 py-2.5 text-sm font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
                    active
                      ? "text-zinc-950"
                      : "text-zinc-600 hover:bg-zinc-100/80 hover:text-zinc-950"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-2xl bg-zinc-100"
                    />
                  )}
                  <Icon
                    aria-hidden="true"
                    className={cn(
                      "h-5 w-5",
                      active ? "text-[#7B1113]" : "text-zinc-600"
                    )}
                    strokeWidth={1.5}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <NotificationBellButton variant="nav-item" />
          </nav>
        </div>

        <div className="space-y-2 border-t border-zinc-100 pt-4">
          <Link
            href="/profile"
            aria-current={isProfileRoute ? "page" : undefined}
            onClick={() => playAsmrSfx("click")}
            aria-label={`Open profile for ${profile.firstName} ${profile.lastName}`}
            className={cn(
              "flex min-h-[44px] cursor-pointer items-center gap-3 rounded-2xl border p-2.5 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]",
              isProfileRoute
                ? "border-[#7B1113]/35 bg-[#7B1113]/6"
                : "border-zinc-200 bg-white hover:border-zinc-300"
            )}
          >
            <Image
              src={profile.avatarUrl}
              alt={`${profile.firstName} avatar`}
              width={36}
              height={36}
              loading="eager"
              unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
              className="h-9 w-9 rounded-full object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold text-zinc-950">
                {profile.firstName} {profile.lastName}
              </p>
              <p className="truncate text-xs text-zinc-700">
                {profile.college} · View profile
              </p>
            </div>
            <User
              aria-hidden="true"
              className={cn(
                "h-4 w-4",
                isProfileRoute ? "text-[#7B1113]" : "text-zinc-600"
              )}
              strokeWidth={1.5}
            />
          </Link>

          <button
            type="button"
            onClick={async () => {
              playAsmrSfx("click");
              try {
                await fetch("/api/auth/session", { method: "DELETE" });
              } catch {
                // Clear local session regardless of network errors.
              }
              clearStoredSession();
              router.replace("/login");
            }}
            className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-zinc-700 transition hover:bg-rose-50 hover:text-[#7B1113] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            <LogOut aria-hidden="true" className="h-4 w-4" strokeWidth={1.5} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Mobile Top Header */}
      {!isMobileNavSuppressed && (
        <header
          onFocus={() => setHiddenForPath(null)}
          className={cn(
            "sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-zinc-200/75 bg-white/85 px-4 backdrop-blur-md will-change-transform md:hidden",
            prefersReducedMotion
              ? "transition-none"
              : "transition-[transform,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]",
            mobileHeaderVisible
              ? "translate-y-0 opacity-100"
              : "pointer-events-none -translate-y-full opacity-0"
          )}
        >
          <Link
            href="/"
            onClick={() => playAsmrSfx("click")}
            className="inline-flex min-h-[44px] cursor-pointer items-center text-lg font-bold tracking-tight text-zinc-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
          >
            HAUmeyt
          </Link>

          <div className="flex items-center gap-1.5">
            {showInstallCta && (
              <button
                type="button"
                disabled={isInstallingPwa}
                onClick={() => void handleInstallAppClick()}
                className="inline-flex min-h-[44px] cursor-pointer items-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113] disabled:opacity-60"
              >
                <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#7B1113] px-3.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-[#5E0D0F]">
                  <Download
                    aria-hidden="true"
                    className="h-3.5 w-3.5"
                    strokeWidth={1.75}
                  />
                  <span>{isInstallingPwa ? "Opening..." : "Install App"}</span>
                </span>
              </button>
            )}
            <UserSearchBar variant="mobile-trigger" />
            <NotificationBellButton />
          </div>
        </header>
      )}

      {/* Mobile Floating Curved Bottom Navigation Bar with Three.js Notch Transition */}
      {!isMobileNavSuppressed && (
        <div className="pointer-events-none fixed inset-x-0 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 flex justify-center px-3 md:hidden">
          <nav
            aria-label="Mobile navigation"
            className="pointer-events-auto relative h-[78px] w-full max-w-[440px]"
          >
            <MobileNavBarCanvas
              activeIndex={mobileActiveIndex}
              itemCount={MOBILE_NAV_ITEMS.length}
              horizontalPaddingPx={14}
            />
            <div className="relative z-10 grid h-full grid-cols-6 px-[14px]">
              {MOBILE_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item.href);
                const isProfileTab = item.href === "/profile";

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={item.label}
                    title={item.label}
                    onClick={() => playAsmrSfx("tap")}
                    className="flex min-h-[48px] cursor-pointer items-center justify-center rounded-2xl pt-[18px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B1113]"
                  >
                    <motion.span
                      initial={false}
                      animate={{
                        y: active ? -23 : 0,
                        scale: active ? 1.05 : 1,
                      }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 260, damping: 24 }
                      }
                      className={cn(
                        "flex h-11 w-11 items-center justify-center rounded-full transition-colors",
                        active ? "text-white" : "text-zinc-200 hover:text-white"
                      )}
                    >
                      {isProfileTab ? (
                        <Image
                          src={profile.avatarUrl}
                          alt=""
                          aria-hidden="true"
                          width={26}
                          height={26}
                          loading="eager"
                          unoptimized={shouldUnoptimizeImage(profile.avatarUrl)}
                          className={cn(
                            "h-6.5 w-6.5 rounded-full object-cover transition",
                            active
                              ? "ring-2 ring-white"
                              : "ring-1 ring-white/45"
                          )}
                        />
                      ) : (
                        <Icon
                          aria-hidden="true"
                          className="h-5 w-5 shrink-0"
                          strokeWidth={1.5}
                        />
                      )}
                    </motion.span>
                    <span className="sr-only">{item.label}</span>
                  </Link>
                );
              })}
            </div>
          </nav>
        </div>
      )}

      <PwaInstallModal
        open={installGuideOpen && !pwaState.installed}
        isIos={pwaState.isIos}
        onClose={() => setInstallGuideOpen(false)}
      />
    </>
  );
}
