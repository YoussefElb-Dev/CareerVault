"use client";

/* Calendar - month/week/agenda views. Events come from the events table plus
   derived interview, task, and application follow-up entries. */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { db } from "@/lib/db";
import { newId } from "@/lib/auth";
import {
  Button, Input, Textarea, Select, Field, Modal, ConfirmDialog,
  EmptyState, SkeletonRows, Tabs,
} from "@/components/ui/primitives";
import { PageHeader, Panel } from "@/components/ui/page-bits";
import { EVENT_TYPES } from "@/lib/constants";
import { cx, fmtDate, todayISO, pad } from "@/lib/utils";
import type {
  Application, Interview, Task, CalendarEvent, EventType,
} from "@/lib/types";

export default function CalendarPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <CalendarRouter />
    </Suspense>
  );
}

function CalendarRouter() {
  const sp = useSearchParams();
  return <CalendarInner key={sp.toString()} />;
}

/* One row in a unified feed: a stored CalendarEvent or a derived item. */
type Feed = {
  key: string;
  source: "event" | "interview" | "task" | "follow-up";
  id: string;
  type: EventType;
  title: string;
  date: string;
  time: string;
  applicationId: string;
  notes: string;
  href: string;
};

function CalendarInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { userId, toast } = useAppShell();
  const apps = useTable<Application>("applications", userId);
  const events = useTable<CalendarEvent>("events", userId);
  const interviews = useTable<Interview>("interviews", userId);
  const tasks = useTable<Task>("tasks", userId);
  const [mode, setMode] = useState(sp.get("view") === "week" ? "week" : sp.get("view") === "agenda" ? "agenda" : "month");
  const [modalOpen, setModalOpen] = useState(Boolean(sp.get("new")));
  const [editInit, setEditInit] = useState<CalendarEvent | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [cursor, setCursor] = useState<string>(() => anchorISO(sp.get("date")));

  const ready = events !== undefined && interviews !== undefined && tasks !== undefined && apps !== undefined;
  const today = todayISO();

  const feed = useMemo<Feed[]>(() => {
    const out: Feed[] = [];
    for (const e of events ?? []) {
      out.push({
        key: "event:" + e.id, source: "event", id: e.id,
        type: (e.type || "custom") as EventType, title: e.title, date: e.date, time: e.time,
        applicationId: e.applicationId, notes: e.notes,
        href: e.applicationId ? "/applications?id=" + e.applicationId : "/calendar",
      });
    }
    for (const i of interviews ?? []) {
      out.push({
        key: "interview:" + i.id, source: "interview", id: i.id,
        type: "interview", title: i.company + " — " + typeLabel(i.type), date: i.date, time: i.time,
        applicationId: i.applicationId, notes: i.location || i.meetingUrl || "",
        href: "/interviews",
      });
    }
    for (const t of tasks ?? []) {
      if (t.status === "done" || !t.dueDate) continue;
      out.push({
        key: "task:" + t.id, source: "task", id: t.id,
        type: "task", title: t.title, date: t.dueDate, time: "",
        applicationId: t.applicationId, notes: t.notes,
        href: "/tasks",
      });
    }
    for (const a of apps ?? []) {
      if (a.archived || !a.followUpDate) continue;
      out.push({
        key: "followup:" + a.id, source: "follow-up", id: a.id,
        type: "follow-up", title: "Follow up — " + a.companyName, date: a.followUpDate, time: "",
        applicationId: a.id, notes: a.nextAction || "",
        href: "/applications?id=" + a.id,
      });
    }
    return out.filter((f) => f.date);
  }, [events, interviews, tasks, apps]);

  const byDay = useMemo(() => {
    const m = new Map<string, Feed[]>();
    for (const f of feed) {
      const list = m.get(f.date) ?? [];
      list.push(f);
      m.set(f.date, list);
    }
    for (const list of m.values()) list.sort(eventSort);
    return m;
  }, [feed]);

  const monthScope = useMemo(() => monthOf(cursor), [cursor]);
  const monthLabel = useMemo(() => {
    const d = new Date(cursor + "T00:00:00");
    return d.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  }, [cursor]);

  const monthDays = useMemo(() => {
    const days: string[] = [];
    const d = new Date(monthScope.start + "T00:00:00");
    while (isoOfLocal(d) <= monthScope.end) {
      days.push(isoOfLocal(d));
      d.setDate(d.getDate() + 1);
    }
    return days;
  }, [monthScope]);

  const weekDays = useMemo(() => weekOf(cursor).days, [cursor]);

  function eventFor(f: Feed): CalendarEvent | undefined {
    return (events ?? []).find((e) => e.id === f.id);
  }

  function appOf(id: string): Application | undefined {
    return (apps ?? []).find((a) => a.id === id);
  }

  async function saveEvent(d: EventDraft) {
    if (!userId) return;
    const exists = await db.events.get(d.id);
    if (exists) {
      await db.events.update(d.id, { ...d });
      toast("Event updated", "success");
    } else {
      await db.events.add({ ...d, userId });
      toast("Event added", "success");
    }
    setModalOpen(false);
    setEditInit(null);
    if (sp.get("new")) router.replace("/calendar");
  }

  async function deleteEvent(id: string) {
    await db.events.delete(id);
    setConfirmDeleteId(null);
    toast("Event deleted", "success");
  }

  const agendaRows = useMemo(() => {
    const rows = feed.filter((f) => f.date >= today);
    rows.sort(eventSort);
    return rows.slice(0, 30);
  }, [feed, today]);

  function shiftMonth(delta: number) {
    const d = new Date(cursor + "T00:00:00");
    d.setMonth(d.getMonth() + delta);
    setCursor(isoOfLocal(d));
  }

  function shiftWeek(delta: number) {
    const d = new Date(cursor + "T00:00:00");
    d.setDate(d.getDate() + delta * 7);
    setCursor(isoOfLocal(d));
  }

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Calendar"
        sub={(ready ? feed.filter((f) => f.date >= today).length : 0) + " upcoming"}
        actions={
          <div className="flex items-center gap-2">
            {(mode === "month" || mode === "week") && (
              <div className="flex items-center gap-1">
                <Button size="xs" variant="ghost" onClick={() => (mode === "month" ? shiftMonth(-1) : shiftWeek(-1))} aria-label="Previous">‹</Button>
                <Button size="xs" variant="ghost" onClick={() => setCursor(today)} aria-label="Today">Today</Button>
                <Button size="xs" variant="ghost" onClick={() => (mode === "month" ? shiftMonth(1) : shiftWeek(1))} aria-label="Next">›</Button>
              </div>
            )}
            <Button size="sm" variant="primary" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add event</Button>
          </div>
        }
      />

      <div className="mb-3">
        <Tabs
          tabs={[
            { id: "month", label: "Month" },
            { id: "week", label: "Week" },
            { id: "agenda", label: "Agenda" },
          ]}
          active={mode}
          onChange={setMode}
        />
      </div>

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      ) : mode === "month" ? (
        <MonthView days={monthDays} byDay={byDay} today={today} cursor={cursor} monthLabel={monthLabel} onEdit={(f) => { if (f.source === "event") { setEditInit(eventFor(f) ?? null); setModalOpen(true); } }} />
      ) : mode === "week" ? (
        <WeekView days={weekDays} byDay={byDay} today={today} />
      ) : (
        <AgendaView rows={agendaRows} byDay={byDay} today={today} />
      )}

      <EventModal
        key={(editInit?.id ?? "new")}
        open={modalOpen}
        initial={editInit}
        apps={apps ?? []}
        onClose={() => { setModalOpen(false); setEditInit(null); if (sp.get("new")) router.replace("/calendar"); }}
        onSave={saveEvent}
      />

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete event"
        body="Delete this calendar event? This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => { if (confirmDeleteId) void deleteEvent(confirmDeleteId); }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

/* ============================ Month view ============================ */

function MonthView({ days, byDay, today, cursor, monthLabel, onEdit }: {
  days: string[];
  byDay: Map<string, Feed[]>;
  today: string;
  cursor: string;
  monthLabel: string;
  onEdit: (f: Feed) => void;
}) {
  const weeks: string[][] = [];
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7));
  return (
    <Panel title={monthLabel}>
      <div className="grid grid-cols-7 border-b border-[var(--border)]">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
          <div key={d} className="px-2 py-1.5 text-[10px] uppercase tracking-wider text-[var(--muted)]">{d}</div>
        ))}
      </div>
      <div>
        {weeks.map((w, wi) => (
          <div key={wi} className="grid grid-cols-7 border-b border-[var(--border)] last:border-0">
            {w.map((day) => {
              const items = byDay.get(day) ?? [];
              const inMonth = day.slice(0, 7) === cursor.slice(0, 7);
              return (
                <div
                  key={day}
                  className={cx(
                    "min-h-[92px] border-r border-[var(--border)] p-1 last:border-r-0",
                    !inMonth && "opacity-40",
                    day === today && "bg-[var(--hover)]",
                  )}
                >
                  <div className="mb-1 flex items-center justify-between">
                    <span className={cx("num text-[11px]", day === today ? "font-semibold text-[var(--gold)]" : "text-[var(--muted)]")}>{Number(day.slice(8, 10))}</span>
                    {items.length > 0 && <span className="num text-[9px] text-[var(--muted)]">{items.length}</span>}
                  </div>
                  <ul className="space-y-0.5">
                    {items.slice(0, 3).map((f) => (
                      <li key={f.key}>
                        <button type="button" onClick={() => onEdit(f)} className="w-full truncate rounded-[2px] px-1 py-0.5 text-left text-[10.5px] hover:bg-[var(--hover)]">
                          <span aria-hidden="true" className="mr-1 inline-block size-[6px] rounded-full align-middle" style={{ background: typeColor(f.type) }} />
                          <span className="text-[var(--text-secondary)]">{f.time ? <span className="num">{f.time} </span> : null}{f.title}</span>
                        </button>
                      </li>
                    ))}
                    {items.length > 3 && <li className="px-1 text-[9.5px] text-[var(--muted)]">+{items.length - 3} more</li>}
                  </ul>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ============================ Week view ============================ */

function WeekView({ days, byDay, today }: { days: string[]; byDay: Map<string, Feed[]>; today: string }) {
  return (
    <Panel title="This week">
      <div className="divide-y divide-[var(--border)]">
        {days.map((day) => {
          const items = byDay.get(day) ?? [];
          const d = new Date(day + "T00:00:00");
          return (
            <div key={day} className={cx("grid grid-cols-[64px_1fr]", day === today && "bg-[var(--hover)]")}>
              <div className="border-r border-[var(--border)] px-2 py-2">
                <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{d.toLocaleDateString("en-US", { weekday: "short" })}</p>
                <p className={cx("num text-[13px]", day === today ? "text-[var(--gold)]" : "text-[var(--text)]")}>{Number(day.slice(8, 10))}</p>
              </div>
              <div className="p-2">
                {items.length === 0 ? (
                  <p className="py-1 text-[11px] text-[var(--muted)]">—</p>
                ) : (
                  <ul className="space-y-1">
                    {items.map((f) => (
                      <li key={f.key} className="flex items-center gap-2">
                        <span aria-hidden="true" className="inline-block size-[7px] shrink-0 rounded-full" style={{ background: typeColor(f.type) }} />
                        <Link href={f.href} className="min-w-0 flex-1 truncate text-[12px] text-[var(--text)] hover:text-[var(--gold)]">{f.time ? <span className="num">{f.time} </span> : null}{f.title}</Link>
                        <span className="shrink-0 text-[10px] uppercase tracking-wider text-[var(--muted)]">{typeLabel(f.type)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

/* ============================ Agenda view ============================ */

function AgendaView({ rows, byDay, today }: { rows: Feed[]; byDay: Map<string, Feed[]>; today: string }) {
  if (rows.length === 0) {
    return (
      <EmptyState
        title="Nothing scheduled."
        body="Interviews, open tasks, and follow-ups you schedule will appear here, alongside any events you add."
        action={<Button size="sm" onClick={() => { window.location.hash = ""; window.location.assign("/calendar?new=1"); }}>Add event</Button>}
      />
    );
  }
  const byDayRows = new Map<string, Feed[]>();
  for (const f of rows) {
    const list = byDayRows.get(f.date) ?? [];
    list.push(f);
    byDayRows.set(f.date, list);
  }
  return (
    <Panel title="Next 30 days">
      <div className="divide-y divide-[var(--border)]">
        {[...byDayRows.entries()].map(([day, items]) => (
          <div key={day} className={cx("grid grid-cols-[96px_1fr]", day === today && "bg-[var(--hover)]")}>
            <div className="border-r border-[var(--border)] px-3 py-2">
              <p className="text-[10px] uppercase tracking-wider text-[var(--muted)]">{new Date(day + "T00:00:00").toLocaleDateString("en-US", { weekday: "long" })}</p>
              <p className={cx("num text-[12.5px]", day === today ? "text-[var(--gold)]" : "text-[var(--text)]")}>{fmtDate(day)}</p>
            </div>
            <div className="p-2">
              <ul className="space-y-1">
                {items.map((f) => (
                  <li key={f.key} className="flex items-center gap-2">
                    <span aria-hidden="true" className="inline-block size-[7px] shrink-0 rounded-full" style={{ background: typeColor(f.type) }} />
                    <Link href={f.href} className="min-w-0 flex-1 truncate text-[12.5px] no-underline text-[var(--text)] hover:text-[var(--gold)]">{f.time ? <span className="num">{f.time} </span> : null}{f.title}</Link>
                    <span className="shrink-0 text-[10px] uppercase tracking-wider text-[var(--muted)]">{typeLabel(f.type)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/* ============================ Helpers ============================ */

function EventModal({ open, initial, apps, onClose, onSave }: {
  open: boolean;
  initial: CalendarEvent | null;
  apps: Application[];
  onClose: () => void;
  onSave: (d: EventDraft) => void | Promise<void>;
}) {
  const [d, setD] = useState<EventDraft>(() => (initial ? { ...initial } : blankEvent()));
  const set = <K extends keyof EventDraft>(k: K, v: EventDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit event" : "Add event"}>
      <div className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Title">
            <Input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Coffee chat with Dana" aria-label="Event title" />
          </Field>
          <Field label="Type">
            <Select value={d.type} onChange={(e) => set("type", e.target.value as EventType)} aria-label="Event type">
              {EVENT_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
            </Select>
          </Field>
          <Field label="Date">
            <Input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} aria-label="Event date" />
          </Field>
          <Field label="Time (optional)">
            <Input type="time" value={d.time} onChange={(e) => set("time", e.target.value)} aria-label="Event time" />
          </Field>
          <Field label="Linked application">
            <Select value={d.applicationId} onChange={(e) => set("applicationId", e.target.value)} aria-label="Linked application">
              <option value="">None</option>
              {apps.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.companyName} — {a.jobTitle}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Notes">
          <Textarea rows={3} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Context for this event…" aria-label="Event notes" />
        </Field>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => onSave(d)}>{initial ? "Save changes" : "Add event"}</Button>
        </div>
      </div>
    </Modal>
  );
}

type EventDraft = Omit<CalendarEvent, "userId">;

function blankEvent(): EventDraft {
  return {
    id: newId("evt"),
    type: "custom",
    title: "",
    date: "",
    time: "",
    applicationId: "",
    notes: "",
  };
}

function eventSort(a: Feed, b: Feed): number {
  const ta = a.time || "99:99";
  const tb = b.time || "99:99";
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  if (ta !== tb) return ta.localeCompare(tb);
  return a.title.localeCompare(b.title);
}

function typeColor(t: EventType): string {
  switch (t) {
    case "interview": return "var(--gold)";
    case "follow-up": return "var(--info)";
    case "deadline": return "var(--negative)";
    case "networking": return "var(--text-secondary)";
    case "career-fair": return "var(--positive)";
    case "task": return "var(--muted)";
    default: return "var(--text-secondary)";
  }
}

function typeLabel(t: string): string {
  return EVENT_TYPES.find((x) => x.value === t)?.label ?? t;
}

function anchorISO(param: string | null): string {
  if (param && /^\d{4}-\d{2}-\d{2}$/.test(param)) return param;
  return todayISO();
}

function isoOfLocal(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${d.getDate()}`;
}

function monthOf(cursor: string): { start: string; end: string } {
  const first = new Date(cursor + "T00:00:00");
  first.setDate(1);
  const start = new Date(first);
  start.setDate(first.getDate() - first.getDay());
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0);
  const end = new Date(last);
  end.setDate(last.getDate() + (6 - last.getDay()));
  return { start: isoOfLocal(start), end: isoOfLocal(end) };
}

function weekOf(cursor: string): { days: string[] } {
  const base = new Date(cursor + "T00:00:00");
  const start = new Date(base);
  start.setDate(base.getDate() - base.getDay());
  const days: string[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    days.push(isoOfLocal(d));
  }
  return { days };
}
