"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calendar,
  Check,
  Clock,
  Compass,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { HAU_COLLEGES, type CollegeMeta } from "@/lib/constants";
import {
  SEED_CAMPUS_EVENTS,
  SEED_STUDENT_ORGS,
} from "@/lib/db";
import {
  cn,
  playAsmrSfx,
} from "@/lib/utils";
import { SessionShareModal } from "@/components/SessionShareModal";
import type { CampusEvent, HauCollege, StudentOrg } from "@/types";

type CampusTab = "events" | "orgs";
type CollegeFilter = "ALL" | HauCollege;

interface ShareTarget {
  id: string;
  title: string;
  organizer: string;
  venue: string;
}

function getCollegeMeta(code: HauCollege): CollegeMeta {
  return (
    HAU_COLLEGES.find((c) => c.code === code) ?? {
      code,
      name: code,
      tagline: "",
      color: "#7B1113",
      badgeBg: "bg-zinc-100 text-zinc-800 border-zinc-200",
    }
  );
}

export function CampusExperience() {
  const [activeTab, setActiveTab] = useState<CampusTab>("events");
  const [selectedCollege, setSelectedCollege] = useState<CollegeFilter>("ALL");
  const [searchQuery, setSearchQuery] = useState("");

  const [events, setEvents] = useState<CampusEvent[]>(() => SEED_CAMPUS_EVENTS);
  const [orgs, setOrgs] = useState<StudentOrg[]>(() => SEED_STUDENT_ORGS);
  const [shareTarget, setShareTarget] = useState<ShareTarget | null>(null);

  const filteredEvents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return events.filter((ev) => {
      const matchesCollege =
        selectedCollege === "ALL" || ev.college === selectedCollege;
      if (!matchesCollege) return false;
      if (!q) return true;
      return (
        ev.title.toLowerCase().includes(q) ||
        ev.organizer.toLowerCase().includes(q) ||
        ev.venue.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q) ||
        ev.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [events, selectedCollege, searchQuery]);

  const filteredOrgs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orgs.filter((org) => {
      const matchesCollege =
        selectedCollege === "ALL" || org.college === selectedCollege;
      if (!matchesCollege) return false;
      if (!q) return true;
      return (
        org.acronym.toLowerCase().includes(q) ||
        org.name.toLowerCase().includes(q) ||
        org.focus.toLowerCase().includes(q) ||
        org.description.toLowerCase().includes(q) ||
        org.college.toLowerCase().includes(q)
      );
    });
  }, [orgs, selectedCollege, searchQuery]);

  const goingTotal = useMemo(
    () => events.filter((e) => e.isGoing).length,
    [events]
  );

  const joinedTotal = useMemo(
    () => orgs.filter((o) => o.joined).length,
    [orgs]
  );

  function toggleEventGoing(eventId: string) {
    playAsmrSfx("select");
    setEvents((prev) =>
      prev.map((ev) => {
        if (ev.id !== eventId) return ev;
        const nextGoing = !ev.isGoing;
        return {
          ...ev,
          isGoing: nextGoing,
          goingCount: nextGoing ? ev.goingCount + 1 : Math.max(0, ev.goingCount - 1),
        };
      })
    );
  }

  function toggleOrgJoin(orgId: string) {
    playAsmrSfx("select");
    setOrgs((prev) =>
      prev.map((org) => {
        if (org.id !== orgId) return org;
        const nextJoined = !org.joined;
        return {
          ...org,
          joined: nextJoined,
          membersCount: nextJoined
            ? org.membersCount + 1
            : Math.max(0, org.membersCount - 1),
        };
      })
    );
  }

  return (
    <div className="mx-auto w-full max-w-6xl px-3 py-4 sm:px-6 sm:py-6">
      {/* Header Banner */}
      <div className="mb-5 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
            Campus Hub
          </h1>
          <p className="mt-1 text-xs text-zinc-500 sm:text-sm">
            Discover HAU college events, RSVP with friends, and join verified student organizations.
          </p>
        </div>

        {/* Quick Personal Summary Pills */}
        <div className="flex items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-xs">
            <Calendar className="h-3.5 w-3.5 text-[#7B1113]" strokeWidth={1.5} />
            <span>{goingTotal} Going</span>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-2xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 shadow-xs">
            <Users className="h-3.5 w-3.5 text-emerald-600" strokeWidth={1.5} />
            <span>{joinedTotal} Orgs Joined</span>
          </div>
        </div>
      </div>

      {/* Main Tabs + Search Row */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        {/* Animated layoutId Tabs */}
        <div
          role="tablist"
          aria-label="Campus sections"
          className="inline-flex w-full rounded-2xl border border-zinc-200/90 bg-zinc-100/80 p-1 sm:w-auto"
        >
          {(
            [
              { id: "events", label: "School Events", icon: Calendar },
              { id: "orgs", label: "Find Orgs", icon: Compass },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  playAsmrSfx("tap");
                  setActiveTab(tab.id);
                }}
                className={cn(
                  "relative z-10 inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold transition sm:flex-initial sm:text-sm",
                  active ? "text-zinc-950" : "text-zinc-500 hover:text-zinc-800"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="campus-tab-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 -z-10 rounded-xl bg-white shadow-xs"
                  />
                )}
                <Icon
                  className={cn(
                    "h-4 w-4",
                    active ? "text-[#7B1113]" : "text-zinc-400"
                  )}
                  strokeWidth={1.5}
                />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full sm:w-72 md:w-80">
          <Search
            className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeTab === "events"
                ? "Search events, venues, tags..."
                : "Search orgs, acronyms, focus..."
            }
            className="w-full rounded-2xl border border-zinc-200 bg-white py-2.5 pr-9 pl-10 text-sm text-zinc-900 shadow-xs outline-none transition focus:border-[#7B1113]"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </div>

      {/* College Filter Bar (All + 7 HAU Colleges) */}
      <div className="no-scrollbar mb-6 flex items-center gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => {
            playAsmrSfx("tap");
            setSelectedCollege("ALL");
          }}
          className={cn(
            "shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition active:scale-95",
            selectedCollege === "ALL"
              ? "border-zinc-950 bg-zinc-950 text-white shadow-xs"
              : "border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 hover:text-zinc-950"
          )}
        >
          All Colleges
        </button>

        {HAU_COLLEGES.map((college) => {
          const isSelected = selectedCollege === college.code;
          return (
            <button
              key={college.code}
              type="button"
              onClick={() => {
                playAsmrSfx("tap");
                setSelectedCollege(college.code);
              }}
              title={college.name}
              className={cn(
                "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition active:scale-95",
                isSelected
                  ? "border-[#7B1113] bg-[#7B1113] text-white shadow-xs"
                  : "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-300 hover:bg-zinc-50"
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: isSelected ? "#FDE68A" : college.color,
                }}
              />
              <span>{college.code}</span>
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      <AnimatePresence mode="wait">
        {activeTab === "events" ? (
          <motion.div
            key="tab-events"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            {filteredEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
                <Calendar
                  className="mb-3 h-8 w-8 text-zinc-300"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-semibold text-zinc-900">
                  No campus events match your filter
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Try switching back to All Colleges or clearing your search.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredEvents.map((ev) => {
                  const college = getCollegeMeta(ev.college);
                  return (
                    <motion.article
                      key={ev.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      className="flex flex-col overflow-hidden rounded-3xl border border-zinc-200/90 bg-white shadow-xs transition hover:border-zinc-300 hover:shadow-md"
                    >
                      {/* Gradient Banner */}
                      <div
                        className={cn(
                          "relative flex h-32 flex-col justify-between bg-gradient-to-br p-4 text-white",
                          ev.bannerGradient
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={cn(
                              "inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-bold shadow-xs",
                              college.badgeBg
                            )}
                          >
                            {ev.college}
                          </span>

                          <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2.5 py-1 text-[11px] font-medium text-white backdrop-blur-sm">
                            <Users className="h-3 w-3" strokeWidth={1.5} />
                            {ev.goingCount} going
                          </span>
                        </div>

                        <div>
                          <p className="truncate text-[11px] font-medium text-white/85">
                            {ev.organizer}
                          </p>
                          <h2 className="line-clamp-1 text-base font-bold tracking-tight text-white">
                            {ev.title}
                          </h2>
                        </div>
                      </div>

                      {/* Card Body */}
                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div className="space-y-3">
                          <div className="space-y-1.5 text-xs text-zinc-600">
                            <div className="flex items-center gap-2">
                              <Calendar
                                className="h-3.5 w-3.5 shrink-0 text-[#7B1113]"
                                strokeWidth={1.5}
                              />
                              <span className="font-medium text-zinc-800">
                                {ev.dateLabel}
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <Clock
                                className="h-3.5 w-3.5 shrink-0 text-[#7B1113]"
                                strokeWidth={1.5}
                              />
                              <span>{ev.timeLabel}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <MapPin
                                className="h-3.5 w-3.5 shrink-0 text-[#7B1113]"
                                strokeWidth={1.5}
                              />
                              <span className="truncate font-medium text-zinc-800">
                                {ev.venue}
                              </span>
                            </div>
                          </div>

                          <p className="line-clamp-2 text-xs leading-relaxed text-zinc-600">
                            {ev.description}
                          </p>

                          <div className="flex flex-wrap gap-1.5">
                            {ev.tags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full bg-zinc-100 px-2.5 py-0.5 text-[10px] font-medium text-zinc-600"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Actions */}
                        <div className="mt-4 flex items-center gap-2 border-t border-zinc-100 pt-3">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.95 }}
                            onClick={() => toggleEventGoing(ev.id)}
                            className={cn(
                              "inline-flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-3 py-2 text-xs font-semibold transition",
                              ev.isGoing
                                ? "bg-emerald-600 text-white shadow-xs hover:bg-emerald-700"
                                : "bg-[#7B1113] text-white shadow-xs hover:bg-[#610d0f]"
                            )}
                          >
                            {ev.isGoing ? (
                              <>
                                <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Going ({ev.goingCount})
                              </>
                            ) : (
                              <>
                                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                                RSVP Going
                              </>
                            )}
                          </motion.button>

                          <button
                            type="button"
                            onClick={() => {
                              playAsmrSfx("click");
                              setShareTarget({
                                id: ev.id,
                                title: ev.title,
                                organizer: ev.organizer,
                                venue: ev.venue,
                              });
                            }}
                            title="Share Session Details for this event"
                            aria-label={`Share Session Details for ${ev.title}`}
                            className="inline-flex items-center justify-center gap-1.5 rounded-2xl border border-[#7B1113]/25 bg-[#7B1113]/[0.05] px-3 py-2 text-xs font-semibold text-[#7B1113] transition hover:bg-[#7B1113]/15 active:scale-95"
                          >
                            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.5} />
                            <span>Share</span>
                          </button>
                        </div>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="tab-orgs"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2 }}
          >
            {filteredOrgs.length === 0 ? (
              <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-zinc-300 bg-white px-6 py-14 text-center">
                <Compass
                  className="mb-3 h-8 w-8 text-zinc-300"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-semibold text-zinc-900">
                  No student organizations match your filter
                </p>
                <p className="mt-1 text-xs text-zinc-500">
                  Try another college filter or search term.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {filteredOrgs.map((org) => {
                  const college = getCollegeMeta(org.college);
                  return (
                    <motion.article
                      key={org.id}
                      layout
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.22 }}
                      className="flex flex-col justify-between overflow-hidden rounded-3xl border border-zinc-200/90 bg-white p-5 shadow-xs transition hover:border-zinc-300 hover:shadow-md"
                    >
                      <div>
                        {/* Org Header */}
                        <div className="mb-3.5 flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <span
                              className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-xs font-extrabold tracking-tight text-white shadow-xs"
                              style={{ backgroundColor: org.accentColor }}
                            >
                              {org.acronym.slice(0, 4).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h2 className="text-base font-bold tracking-tight text-zinc-950">
                                  {org.acronym}
                                </h2>
                                <span
                                  className={cn(
                                    "rounded-md border px-1.5 py-0.5 text-[10px] font-bold",
                                    college.badgeBg
                                  )}
                                >
                                  {org.college}
                                </span>
                              </div>
                              <p className="line-clamp-1 text-xs font-medium text-zinc-500">
                                {org.name}
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Focus Pill */}
                        <div className="mb-2.5 inline-flex items-center rounded-full bg-zinc-100 px-2.5 py-1 text-[11px] font-medium text-zinc-700">
                          <span>{org.focus}</span>
                        </div>

                        <p className="text-xs leading-relaxed text-zinc-600">
                          {org.description}
                        </p>
                      </div>

                      {/* Footer Stats + Spring Join Button */}
                      <div className="mt-4 flex items-center justify-between gap-3 border-t border-zinc-100 pt-3.5">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-zinc-600">
                          <Users
                            className="h-4 w-4 text-zinc-400"
                            strokeWidth={1.5}
                          />
                          <span>{org.membersCount.toLocaleString()} members</span>
                        </div>

                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.92 }}
                          whileHover={{ scale: 1.02 }}
                          transition={{
                            type: "spring",
                            stiffness: 450,
                            damping: 22,
                          }}
                          onClick={() => toggleOrgJoin(org.id)}
                          className={cn(
                            "inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold transition",
                            org.joined
                              ? "border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                              : "bg-zinc-950 text-white hover:bg-zinc-800"
                          )}
                        >
                          <AnimatePresence mode="wait" initial={false}>
                            {org.joined ? (
                              <motion.span
                                key="joined"
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.8, opacity: 0 }}
                                transition={{
                                  type: "spring",
                                  stiffness: 500,
                                  damping: 25,
                                }}
                                className="inline-flex items-center gap-1.5"
                              >
                                <Check className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Joined
                              </motion.span>
                            ) : (
                              <motion.span
                                key="join"
                                initial={{ scale: 0.8, opacity: 0 }}
                                animate={{ scale: 1, opacity: 1 }}
                                exit={{ scale: 0.8, opacity: 0 }}
                                transition={{
                                  type: "spring",
                                  stiffness: 500,
                                  damping: 25,
                                }}
                                className="inline-flex items-center gap-1.5"
                              >
                                <Plus className="h-3.5 w-3.5" strokeWidth={1.5} />
                                Join Org
                              </motion.span>
                            )}
                          </AnimatePresence>
                        </motion.button>
                      </div>
                    </motion.article>
                  );
                })}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Event Session Share Modal */}
      {shareTarget && (
        <SessionShareModal
          key={shareTarget.id}
          open={Boolean(shareTarget)}
          onClose={() => setShareTarget(null)}
          defaultPartnerName={shareTarget.organizer}
          defaultCampusSpot={shareTarget.venue}
        />
      )}
    </div>
  );
}
