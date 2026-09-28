"use client";

/* Global search - one query across every entity type. Static-export safe. */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { Input, EmptyState, SkeletonRows, StatusPill } from "@/components/ui/primitives";
import { PageHeader, Panel } from "@/components/ui/page-bits";
import { STATUSES } from "@/lib/constants";
import { fmtDateShort } from "@/lib/utils";
import type {
  Application, Interview, Contact, Offer, Task, Document, CalendarEvent,
} from "@/lib/types";

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <SearchRouter />
    </Suspense>
  );
}

function SearchRouter() {
  const sp = useSearchParams();
  return <SearchInner key={sp.toString()} />;
}

type Hit = {
  key: string;
  section: "Applications" | "Interviews" | "Contacts" | "Offers" | "Tasks" | "Documents" | "Events";
  title: string;
  sub: string;
  href: string;
  status?: string;
  statusLabel?: string;
};

function SearchInner() {
  const sp = useSearchParams();
  const { userId } = useAppShell();
  const [q, setQ] = useState(sp.get("q") ?? "");

  const apps = useTable<Application>("applications", userId);
  const interviews = useTable<Interview>("interviews", userId);
  const contacts = useTable<Contact>("contacts", userId);
  const offers = useTable<Offer>("offers", userId);
  const tasks = useTable<Task>("tasks", userId);
  const docs = useTable<Document>("documents", userId);
  const events = useTable<CalendarEvent>("events", userId);

  const ready = apps !== undefined && interviews !== undefined && contacts !== undefined
    && offers !== undefined && tasks !== undefined && docs !== undefined && events !== undefined;

  const hits = useMemo<Hit[]>(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 1) return [];
    const out: Hit[] = [];
    const has = (...fields: (string | string[])[]) =>
      fields.some((f) =>
        Array.isArray(f) ? f.some((x) => x.toLowerCase().includes(term)) : f.toLowerCase().includes(term));

    for (const a of apps ?? []) {
      if (has(a.companyName, a.jobTitle, a.location, a.department, a.notes, a.tags, a.contactName, a.nextAction)) {
        out.push({
          key: "app:" + a.id, section: "Applications",
          title: a.companyName + " — " + a.jobTitle,
          sub: a.location || "No location",
          href: "/applications?id=" + a.id,
          status: a.status,
          statusLabel: STATUSES.find((s) => s.value === a.status)?.label ?? a.status,
        });
      }
    }
    for (const i of interviews ?? []) {
      if (has(i.company, i.jobTitle, i.interviewer, i.notes, i.postNotes)) {
        out.push({ key: "int:" + i.id, section: "Interviews", title: i.company + " — " + i.jobTitle, sub: "Interview · " + (i.date ? fmtDateShort(i.date) : "unscheduled"), href: "/interviews" });
      }
    }
    for (const c of contacts ?? []) {
      if (has(c.name, c.company, c.role, c.email, c.notes)) {
        out.push({ key: "con:" + c.id, section: "Contacts", title: c.name, sub: [c.role, c.company].filter(Boolean).join(", ") || "Contact", href: "/contacts" });
      }
    }
    for (const o of offers ?? []) {
      if (has(o.company, o.role, o.notes)) {
        out.push({ key: "off:" + o.id, section: "Offers", title: o.company + " — " + (o.role || "Offer"), sub: "Status: " + o.status, href: "/offers" });
      }
    }
    for (const t of tasks ?? []) {
      if (has(t.title, t.notes, t.type)) {
        out.push({ key: "tsk:" + t.id, section: "Tasks", title: t.title, sub: t.status === "done" ? "Completed" : t.dueDate ? "Due " + fmtDateShort(t.dueDate) : "Open", href: "/tasks" });
      }
    }
    for (const d of docs ?? []) {
      if (has(d.filename, d.versionLabel, d.category)) {
        out.push({ key: "doc:" + d.id, section: "Documents", title: d.filename, sub: d.category, href: "/documents" });
      }
    }
    for (const e of events ?? []) {
      if (has(e.title, e.notes, e.type)) {
        out.push({ key: "evt:" + e.id, section: "Events", title: e.title, sub: e.date ? fmtDateShort(e.date) : "No date", href: "/calendar" });
      }
    }
    return out.slice(0, 80);
  }, [q, apps, interviews, contacts, offers, tasks, docs, events]);

  const grouped = useMemo(() => {
    const g = new Map<string, Hit[]>();
    for (const h of hits) {
      const list = g.get(h.section) ?? [];
      list.push(h);
      g.set(h.section, list);
    }
    return g;
  }, [hits]);

  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Search" sub="Everything in your vault, one query." />

      <div className="mb-4">
        <Input
          autoFocus
          aria-label="Search everything"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search applications, interviews, contacts, offers, tasks, documents, events…"
          className="h-9 max-w-2xl text-[14px]"
        />
      </div>

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      ) : q.trim().length === 0 ? (
        <EmptyState
          title="Type to search."
          body="Company, role, notes, recruiter names, document filenames — anything you have written down."
        />
      ) : hits.length === 0 ? (
        <EmptyState title={"No matches for “" + q + "”."} body="Try a shorter or different term." />
      ) : (
        <div className="space-y-4">
          <p className="text-[12px] text-[var(--muted)]">{hits.length} result(s)</p>
          {[...grouped.entries()].map(([section, list]) => (
            <Panel key={section} title={section + " (" + list.length + ")"}>
              <ul className="divide-y divide-[var(--border)]">
                {list.map((h) => (
                  <li key={h.key}>
                    <Link href={h.href} className="flex items-center justify-between gap-3 px-3 py-2 hover:bg-[var(--hover)]">
                      <span className="min-w-0">
                        <span className="block truncate text-[12.5px] text-[var(--text)]">{h.title}</span>
                        <span className="block truncate text-[11px] text-[var(--muted)]">{h.sub}</span>
                      </span>
                      {h.status ? <StatusPill status={h.status} label={h.statusLabel ?? h.status} /> : null}
                    </Link>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
