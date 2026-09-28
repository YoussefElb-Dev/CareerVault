"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { AppShellProvider, ToastViewport, useAppShell } from "./AppShell";
import { initialsOf } from "@/lib/utils";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { relativeDue } from "@/lib/utils";

/* ============================================================
   Dual-layer command navigation
   Layer 1: 56px global rail (icons + tooltips)
   Layer 2: contextual panel (collapsible, section-scoped)
   Top: command bar (section title / search / quick add / notifs)
   ============================================================ */

const RAIL = [
  { href: "/home", label: "Home", icon: "home" },
  { href: "/applications", label: "Applications", icon: "grid" },
  { href: "/calendar", label: "Calendar", icon: "calendar" },
  { href: "/search", label: "Search", icon: "search" },
  { href: "/analytics", label: "Analytics", icon: "chart" },
  { href: "/documents", label: "Documents", icon: "folder" },
  { href: "/interviews", label: "Interviews", icon: "mic" },
  { href: "/contacts", label: "Contacts", icon: "users" },
  { href: "/offers", label: "Offers", icon: "file-text" },
] as const;

const RAIL_BOTTOM = [
  { href: "/help", label: "Help", icon: "help" },
  { href: "/settings", label: "Settings", icon: "settings" },
] as const;

const ICONS: Record<string, ReactNode> = {
  home: <path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />,
  grid: (
    <>
      <rect width="7" height="7" x="1" y="1" rx="1" />
      <rect width="7" height="7" x="14" y="1" rx="1" />
      <rect width="7" height="7" x="1" y="14" rx="1" />
      <rect width="7" height="7" x="14" y="14" rx="1" />
    </>
  ),
  calendar: (
    <>
      <rect width="18" height="18" x="3" y="4" rx="2" />
      <path d="M16 2v4M8 2v4M3 10h18" />
    </>
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <path d="m21 21-4.3-4.3" />
    </>
  ),
  chart: <path d="M3 3v18h18M7 15v-4M12 15V8M17 15v-7" />,
  folder: <path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.7-.9L9.2 3.9A2 2 0 0 0 7.5 3H4a2 2 0 0 0-2 2v13c0 1.1.9 2 2 2Z" />,
  mic: (
    <>
      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2M12 19v3" />
    </>
  ),
  users: (
    <>
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
    </>
  ),
  "file-text": (
    <>
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6M16 13H8M16 17H8M10 9H8" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.1 9a3 3 0 1 1 4.6 2.5c-.9.6-1.7 1-1.7 2.2M12 17h.01" />
    </>
  ),
  settings: (
    <>
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1/1 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </>
  ),
  bell: <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />,
  plus: <path d="M12 5v14M5 12h14" />,
  chevron: <path d="m9 18 6-6-6-6" />,
  "chevrons-left": <path d="m11 17-5-5 5-5M18 17l-5-5 5-5" />,
  x: <path d="M18 6 6 18M6 6l12 12" />,
};

function Icon({ name, size = 16 }: { name: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {ICONS[name]}
    </svg>
  );
}

function RailButton({
  href,
  label,
  icon,
  active,
  badge,
}: {
  href: string;
  label: string;
  icon: string;
  active: boolean;
  badge?: number;
}) {
  return (
    <Link
      href={href}
      className={`group relative flex h-9 w-9 items-center justify-center rounded-[4px] transition-colors ${
        active
          ? "bg-[var(--hover)] text-[var(--text)]"
          : "text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
      }`}
      aria-label={label}
      aria-current={active ? "page" : undefined}
    >
      <Icon name={icon} />
      {badge && badge > 0 ? (
        <span className="num absolute -right-0.5 -top-0.5 rounded-full bg-[var(--negative)] px-1 text-[9px] font-bold leading-[14px] text-white">
          {badge > 9 ? "9+" : badge}
        </span>
      ) : null}
      <span
        role="tooltip"
        className="pointer-events-none absolute left-full ml-2 hidden whitespace-nowrap rounded-[3px] border border-[var(--border-strong)] bg-[var(--elevated)] px-2 py-1 text-[11px] text-[var(--text)] shadow-md group-hover:block group-focus-within:block"
      >
        {label}
      </span>
    </Link>
  );
}

/* Context panel definitions per section */
interface PanelItem {
  label: string;
  href: string;
  count?: number;
}
interface PanelSection {
  title: string;
  items: PanelItem[];
}

function panelFor(section: string, counts: Record<string, number>): PanelSection[] {
  switch (section) {
    case "applications":
      return [
        {
          title: "Applications",
          items: [
            { label: "Inbox / All", href: "/applications" },
            { label: "Saved", href: "/applications?status=saved", count: counts.saved },
            { label: "Applied", href: "/applications?status=applied", count: counts.applied },
            { label: "Interviewing", href: "/applications?status=interview", count: counts.interview },
            { label: "Offers", href: "/applications?status=offer", count: counts.offer },
            { label: "Rejected", href: "/applications?status=rejected", count: counts.rejected },
            { label: "Archived", href: "/applications?archived=1" },
          ],
        },
        {
          title: "Custom views",
          items: [
            { label: "High priority", href: "/applications?priority=high" },
            { label: "Remote", href: "/applications?remote=remote" },
            { label: "Internships", href: "/applications?tag=Internship" },
          ],
        },
        {
          title: "Tags",
          items: [
            { label: "Internship", href: "/applications?tag=Internship" },
            { label: "Full-Time", href: "/applications?tag=Full-Time" },
            { label: "Remote", href: "/applications?tag=Remote" },
          ],
        },
      ];
    case "interviews":
      return [
        {
          title: "Interviews",
          items: [
            { label: "Upcoming", href: "/interviews" },
            { label: "All rounds", href: "/interviews?all=1" },
            { label: "Needs follow-up", href: "/interviews?followup=1" },
          ],
        },
      ];
    case "documents":
      return [
        {
          title: "Vault",
          items: [
            { label: "All documents", href: "/documents" },
            { label: "Resumes", href: "/documents?category=resume" },
            { label: "Cover letters", href: "/documents?category=cover-letter" },
            { label: "Transcripts", href: "/documents?category=transcript" },
            { label: "Certificates", href: "/documents?category=certificate" },
            { label: "Other", href: "/documents?category=other" },
          ],
        },
      ];
    case "settings":
      return [
        {
          title: "Settings",
          items: [
            { label: "Account", href: "/settings" },
            { label: "Profile", href: "/profile" },
            { label: "Career preferences", href: "/profile#preferences" },
            { label: "Data & privacy", href: "/settings#data" },
            { label: "Import / Export", href: "/settings#import-export" },
          ],
        },
      ];
    default:
      return [];
  }
}

export function AppShellChrome({ section, children }: { section: string; children: ReactNode }) {
  const { userId, user, profile, ready, signOutAndRedirect } = useAppShell();
  const pathname = usePathname();
  const router = useRouter();
  const [panelOpen, setPanelOpen] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);

  /* auth guard — checks userId (synchronous state from the session), NOT the
     live-queried user row: on first ready render the user query is still
     pending (undefined), and gating on it would bounce valid sessions back
     to /signin. */
  useEffect(() => {
    if (ready && !userId) window.location.replace("/signin");
  }, [ready, userId]);

  /* Ctrl/Cmd+K palette */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
      if (e.key === "Escape") {
        setPaletteOpen(false);
        setNotifOpen(false);
        setAccountOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const counts = useLiveQuery(
    async () => {
      if (!user) return {};
      const apps = await db.applications.where("userId").equals(user.id).toArray();
      const c: Record<string, number> = {};
      for (const a of apps) {
        if (!a.archived) c[a.status] = (c[a.status] ?? 0) + 1;
      }
      return c;
    },
    [user],
    {},
  );

  const notifications = useLiveQuery(
    async () => {
      if (!user) return [];
      const apps = await db.applications.where("userId").equals(user.id).toArray();
      const items: { key: string; label: string; detail: string; overdue: boolean }[] = [];
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      for (const a of apps) {
        if (a.followUpStatus === "pending" && a.followUpDate) {
          const d = new Date(a.followUpDate);
          d.setHours(0, 0, 0, 0);
          if (d <= today) {
            items.push({
              key: `fu-${a.id}`,
              label: "Follow-up overdue",
              detail: `${a.companyName} — ${a.jobTitle}`,
              overdue: true,
            });
          }
        }
        if (a.interviewDate) {
          const d = new Date(a.interviewDate);
          d.setHours(0, 0, 0, 0);
          const diff = Math.round((d.getTime() - today.getTime()) / 86400000);
          if (diff >= 0 && diff <= 1) {
            items.push({
              key: `iv-${a.id}`,
              label: "Interview tomorrow",
              detail: `${a.companyName} — ${a.jobTitle}`,
              overdue: false,
            });
          }
        }
      }
      return items.slice(0, 12);
    },
    [user],
    [],
  );

  const sections = panelFor(section, counts ?? {});
  const notifCount = notifications?.length ?? 0;

  if (!ready || !user) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="eyebrow">Loading workspace…</div>
      </div>
    );
  }

  const displayName = profile?.preferredName || profile?.firstName || user.displayName;

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* ============ Command bar ============ */}
      <header className="flex h-11 shrink-0 items-center gap-3 border-b border-[var(--border)] bg-[var(--bg-secondary)] px-3">
        <button
          onClick={() => setPanelOpen((o) => !o)}
          className="flex h-7 items-center gap-1 rounded-[4px] px-1.5 text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
          aria-label={panelOpen ? "Collapse panel" : "Expand panel"}
        >
          <Icon name="chevrons-left" />
        </button>
        <h1 className="text-[13px] font-semibold tracking-tight text-[var(--text)] capitalize">
          {section}
        </h1>

        {/* Global search trigger */}
        <button
          onClick={() => setPaletteOpen(true)}
          className="ml-2 hidden h-7 flex-1 items-center gap-2 rounded-[4px] border border-[var(--border)] bg-[var(--bg)] px-2.5 text-left text-[12px] text-[var(--muted)] hover:border-[var(--border-strong)] md:flex md:max-w-md"
        >
          <Icon name="search" size={13} />
          <span className="flex-1 truncate">
            Search applications, companies, contacts, notes…
          </span>
          <span className="kbd">Ctrl K</span>
        </button>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            onClick={() => setQuickAddOpen(true)}
            className="flex h-7 items-center gap-1.5 rounded-[4px] border border-transparent bg-[var(--gold)] px-2.5 text-[12px] font-medium text-[#080a0b] hover:bg-[var(--gold-bright)]"
          >
            <Icon name="plus" size={13} />
            Quick Add
          </button>

          {/* Notifications */}
          <div className="relative">
            <button
              onClick={() => {
                setNotifOpen((o) => !o);
                setAccountOpen(false);
              }}
              className="relative flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
              aria-label={`Notifications${notifCount ? ` (${notifCount} new)` : ""}`}
              aria-expanded={notifOpen}
            >
              <Icon name="bell" />
              {notifCount > 0 && (
                <span className="absolute right-1 top-1 size-1.5 rounded-full bg-[var(--negative)]" aria-hidden="true" />
              )}
            </button>
            {notifOpen && (
              <div className="absolute right-0 top-9 z-50 w-80 rounded-[6px] border border-[var(--border-strong)] bg-[var(--elevated)] shadow-xl">
                <div className="border-b border-[var(--border)] px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-[var(--muted)]">
                  Notifications
                </div>
                {notifCount === 0 ? (
                  <p className="px-3 py-4 text-[12px] text-[var(--text-secondary)]">
                    Nothing needs your attention right now.
                  </p>
                ) : (
                  <ul className="max-h-80 overflow-y-auto">
                    {notifications?.map((n) => (
                      <li key={n.key} className="border-b border-[var(--border)] px-3 py-2 last:border-0">
                        <p className={`text-[12px] font-medium ${n.overdue ? "text-[var(--negative)]" : "text-[var(--text)]"}`}>
                          {n.label}
                        </p>
                        <p className="text-[11px] text-[var(--text-secondary)]">{n.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Calendar shortcut */}
          <Link
            href="/calendar"
            className="flex h-7 w-7 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
            aria-label="Open calendar"
          >
            <Icon name="calendar" />
          </Link>

          {/* Account */}
          <div className="relative">
            <button
              onClick={() => {
                setAccountOpen((o) => !o);
                setNotifOpen(false);
              }}
              className="flex h-7 items-center gap-1.5 rounded-[4px] px-1 py-1 hover:bg-[var(--hover)]"
              aria-label="Account menu"
              aria-expanded={accountOpen}
            >
              <span className="num flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-strong)] text-[10px] text-[var(--gold)]">
                {initialsOf(displayName)}
              </span>
            </button>
            {accountOpen && (
              <div className="absolute right-0 top-9 z-50 w-52 rounded-[6px] border border-[var(--border-strong)] bg-[var(--elevated)] shadow-xl">
                <div className="border-b border-[var(--border)] px-3 py-2">
                  <p className="text-[12px] font-medium text-[var(--text)]">{displayName}</p>
                  <p className="text-[11px] text-[var(--muted)]">{user.email}</p>
                </div>
                <div className="py-1">
                  <Link href="/profile" onClick={() => setAccountOpen(false)} className="block px-3 py-1.5 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]">
                    Career profile
                  </Link>
                  <Link href="/settings" onClick={() => setAccountOpen(false)} className="block px-3 py-1.5 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]">
                    Settings
                  </Link>
                  <button
                    onClick={signOutAndRedirect}
                    className="block w-full px-3 py-1.5 text-left text-[12px] text-[var(--negative)] hover:bg-[var(--hover)]"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* ============ Body: rail + panel + content ============ */}
      <div className="flex min-h-0 flex-1">
        {/* Layer 1: global rail */}
        <nav
          aria-label="Primary"
          className="flex w-[56px] shrink-0 flex-col items-center gap-1 border-r border-[var(--border)] bg-[var(--bg-secondary)] py-2"
        >
          <Link
            href="/home"
            className="mb-2 flex h-8 w-8 items-center justify-center rounded-[4px] border border-[var(--border-strong)]"
            aria-label="CareerVault home"
          >
            <span className="num text-[11px] font-bold" style={{ color: "var(--gold)" }}>
              CV
            </span>
          </Link>
          {RAIL.map((r) => (
            <RailButton
              key={r.href}
              {...r}
              active={pathname === r.href}
            />
          ))}
          <div className="mt-auto flex flex-col items-center gap-1">
            {RAIL_BOTTOM.map((r) => (
              <RailButton key={r.href} {...r} active={pathname === r.href} />
            ))}
            <button
              onClick={signOutAndRedirect}
              className="flex h-9 w-9 items-center justify-center rounded-[4px] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
              aria-label="Sign out"
              title="Sign out"
            >
              <span className="num flex h-6 w-6 items-center justify-center rounded-full border border-[var(--border-strong)] text-[10px] text-[var(--gold)]">
                {initialsOf(displayName)}
              </span>
            </button>
          </div>
        </nav>

        {/* Layer 2: contextual panel */}
        {sections.length > 0 && panelOpen && (
          <aside
            aria-label={`${section} navigation`}
            className="hidden w-[196px] shrink-0 overflow-y-auto border-r border-[var(--border)] bg-[var(--bg-secondary)] py-3 md:block"
          >
            {sections.map((s) => (
              <div key={s.title} className="mb-4">
                <p className="eyebrow px-3 pb-1.5">{s.title}</p>
                <ul>
                  {s.items.map((item) => (
                    <li key={item.label + item.href}>
                      <Link
                        href={item.href}
                        className={`flex items-center justify-between px-3 py-1 text-[12.5px] transition-colors ${
                          pathname + "" === item.href
                            ? "bg-[var(--hover)] text-[var(--text)]"
                            : "text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                        }`}
                      >
                        <span className="truncate">{item.label}</span>
                        {item.count !== undefined && item.count > 0 ? (
                          <span className="num text-[11px] text-[var(--muted)]">{item.count}</span>
                        ) : null}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </aside>
        )}

        {/* Content */}
        <main className="min-w-0 flex-1 overflow-y-auto">{children}</main>
      </div>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Mobile"
        className="flex shrink-0 items-center justify-around border-t border-[var(--border)] bg-[var(--bg-secondary)] py-1 md:hidden"
      >
        {[
          { href: "/home", label: "Home", icon: "home" },
          { href: "/applications", label: "Apps", icon: "grid" },
          { href: "/applications?new=1", label: "Add", icon: "plus" },
          { href: "/calendar", label: "Calendar", icon: "calendar" },
          { href: "/profile", label: "Account", icon: "users" },
        ].map((m) => (
          <Link
            key={m.href}
            href={m.href}
            className="flex flex-col items-center gap-0.5 px-3 py-1 text-[10px] text-[var(--text-secondary)]"
          >
            <Icon name={m.icon} />
            {m.label}
          </Link>
        ))}
      </nav>

      {/* Overlays */}
      <ToastViewport />
      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      {quickAddOpen && <QuickAddMenu onClose={() => setQuickAddOpen(false)} />}
    </div>
  );
}

/* ============================================================ Command palette */

function CommandPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { userId } = useAppShell();
  const [q, setQ] = useState("");

  const results = useLiveQuery(
    async () => {
      if (!userId || q.trim().length < 1) return null;
      const term = q.toLowerCase();
      const apps = await db.applications.where("userId").equals(userId).toArray();
      const contacts = await db.contacts.where("userId").equals(userId).toArray();
      const docs = await db.documents.where("userId").equals(userId).toArray();
      const tasks = await db.tasks.where("userId").equals(userId).toArray();

      const groups: { label: string; items: { title: string; sub: string; href: string }[] }[] = [];

      const appHits = apps
        .filter(
          (a) =>
            a.companyName.toLowerCase().includes(term) ||
            a.jobTitle.toLowerCase().includes(term) ||
            a.notes.toLowerCase().includes(term),
        )
        .slice(0, 5)
        .map((a) => ({ title: `${a.companyName} — ${a.jobTitle}`, sub: a.status, href: `/applications?id=${a.id}` }));
      if (appHits.length) groups.push({ label: "Applications", items: appHits });

      const conHits = contacts
        .filter((c) => c.name.toLowerCase().includes(term) || c.company.toLowerCase().includes(term))
        .slice(0, 4)
        .map((c) => ({ title: c.name, sub: `${c.role}, ${c.company}`, href: "/contacts" }));
      if (conHits.length) groups.push({ label: "Contacts", items: conHits });

      const docHits = docs
        .filter((d) => d.filename.toLowerCase().includes(term))
        .slice(0, 4)
        .map((d) => ({ title: d.filename, sub: d.category, href: "/documents" }));
      if (docHits.length) groups.push({ label: "Documents", items: docHits });

      const taskHits = tasks
        .filter((t) => t.title.toLowerCase().includes(term))
        .slice(0, 4)
        .map((t) => ({ title: t.title, sub: t.dueDate, href: "/tasks" }));
      if (taskHits.length) groups.push({ label: "Tasks", items: taskHits });

      return groups;
    },
    [userId, q],
    null,
  );

  const commands = useMemo(
    () => [
      { title: "Add application", action: () => (window.location.href = "/applications?new=1") },
      { title: "Add interview", action: () => (window.location.href = "/interviews?new=1") },
      { title: "Add contact", action: () => (window.location.href = "/contacts?new=1") },
      { title: "Create task", action: () => (window.location.href = "/tasks?new=1") },
      { title: "Upload resume", action: () => (window.location.href = "/documents?upload=1") },
      { title: "Go to dashboard", action: () => (window.location.href = "/home") },
      { title: "Go to analytics", action: () => (window.location.href = "/analytics") },
      { title: "Open settings", action: () => (window.location.href = "/settings") },
    ],
    [],
  );

  const filteredCommands = commands.filter((c) =>
    q.trim() === "" ? true : c.title.toLowerCase().includes(q.toLowerCase()),
  );

  const go = useCallback(
    (href: string) => {
      window.location.href = href;
    },
    [],
  );

  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/70 pt-[12vh]">
      <div aria-hidden="true" className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        className="relative z-10 w-full max-w-xl rounded-[8px] border border-[var(--border-strong)] bg-[var(--elevated)] shadow-2xl"
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-3 py-2.5">
          <Icon name="search" size={14} />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search applications, companies, contacts, notes…"
            className="flex-1 bg-transparent text-[13px] text-[var(--text)] placeholder:text-[var(--muted)] focus:outline-none"
            aria-label="Search"
          />
          <span className="kbd">Esc</span>
        </div>
        <div className="max-h-[55vh] overflow-y-auto p-1.5">
          {filteredCommands.length > 0 && (
            <div className="mb-1">
              <p className="eyebrow px-2 py-1">Commands</p>
              {filteredCommands.map((c) => (
                <button
                  key={c.title}
                  onClick={() => {
                    c.action();
                    onClose();
                  }}
                  className="flex w-full items-center rounded-[4px] px-2 py-1.5 text-left text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
                >
                  {c.title}
                </button>
              ))}
            </div>
          )}
          {results?.map((g) => (
            <div key={g.label} className="mb-1">
              <p className="eyebrow px-2 py-1">{g.label}</p>
              {g.items.map((item) => (
                <button
                  key={item.title + item.sub}
                  onClick={() => {
                    go(item.href);
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-[4px] px-2 py-1.5 text-left hover:bg-[var(--hover)]"
                >
                  <span className="truncate text-[12.5px] text-[var(--text)]">{item.title}</span>
                  <span className="shrink-0 text-[11px] text-[var(--muted)]">{item.sub}</span>
                </button>
              ))}
            </div>
          ))}
          {results && results.length === 0 && q.trim().length >= 1 && filteredCommands.length === 0 && (
            <p className="px-3 py-6 text-center text-[12px] text-[var(--muted)]">
              No matches for “{q}”
            </p>
            )}
        </div>
      </div>
    </div>
  );
}

/* ============================================================ Quick Add menu */

function QuickAddMenu({ onClose }: { onClose: () => void }) {
  const items = [
    { label: "Add Application", href: "/applications?new=1" },
    { label: "Add Saved Job", href: "/applications?new=1&status=saved" },
    { label: "Add Interview", href: "/interviews?new=1" },
    { label: "Add Contact", href: "/contacts?new=1" },
    { label: "Add Task", href: "/tasks?new=1" },
    { label: "Upload Document", href: "/documents?upload=1" },
  ];
  return (
    <div className="fixed inset-0 z-[95] flex items-start justify-center bg-black/50 pt-[14vh]">
      <div aria-hidden="true" className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick add"
        className="relative z-10 w-[320px] rounded-[8px] border border-[var(--border-strong)] bg-[var(--elevated)] p-1.5 shadow-2xl"
      >
        {items.map((it) => (
          <Link
            key={it.label}
            href={it.href}
            onClick={onClose}
            className="flex items-center justify-between rounded-[4px] px-3 py-2 text-[12.5px] text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
          >
            {it.label}
            <Icon name="chevron" size={12} />
          </Link>
        ))}
      </div>
    </div>
  );
}
