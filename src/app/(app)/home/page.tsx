"use client";

/* Home - dashboard: stats strip, pipeline (dnd), follow-ups, interviews. */

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  DndContext, DragOverlay, PointerSensor, useDraggable, useDroppable,
  closestCorners, useSensor, useSensors,
} from "@dnd-kit/core";
import type { DragEndEvent, DragStartEvent } from "@dnd-kit/core";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { db } from "@/lib/db";
import { newId } from "@/lib/auth";
import { Button, StatusPill, PriorityFlag, EmptyState, SkeletonRows } from "@/components/ui/primitives";
import { PageHeader, StatStrip, StatCell, Panel, ViewSwitcher } from "@/components/ui/page-bits";
import { PIPELINE_STAGES, STATUSES } from "@/lib/constants";
import { greeting, fmtDateShort, relativeDue, todayISO } from "@/lib/utils";
import type { Application, Interview, AppStatus, Activity } from "@/lib/types";

export default function HomePage() {
  const { userId, profile, toast } = useAppShell();
  const apps = useTable<Application>("applications", userId);
  const interviews = useTable<Interview>("interviews", userId);
  const [view, setView] = useState<"list" | "board" | "timeline">("board");
  const [dragId, setDragId] = useState<string | null>(null);

  const ready = apps !== undefined;

  const stats = useMemo(() => {
    if (!apps) return null;
    const active = apps.filter((a) => !a.archived);
    const total = active.length;
    const interviewed = active.filter((a) => ["interview", "final-interview", "offer"].includes(a.status)).length;
    const offers = active.filter((a) => a.status === "offer").length;
    const responded = active.filter((a) =>
      ["screening", "interview", "final-interview", "offer"].includes(a.status) ||
      (a.status === "rejected" && Boolean(a.interviewDate)),
    ).length;
    const fuDue = active.filter((a) => a.followUpStatus === "pending" && a.followUpDate && a.followUpDate <= todayISO()).length;
    return { total, interviewed, offers, responded, fuDue, responseRate: total ? Math.round((responded / total) * 100) : 0 };
  }, [apps]);

  const columns = useMemo(() => {
    const map = new Map<AppStatus, Application[]>();
    for (const st of PIPELINE_STAGES) map.set(st, []);
    for (const a of apps ?? []) {
      if (a.archived) continue;
      const arr = map.get(a.status);
      if (arr) arr.push(a);
    }
    return map;
  }, [apps]);

  const upNext = useMemo(() => (interviews ?? [])
    .filter((i) => !i.completed && i.date >= todayISO())
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5), [interviews]);

  const followUps = useMemo(() => {
    return (apps ?? [])
      .filter((a) => !a.archived && a.followUpStatus === "pending" && a.followUpDate)
      .sort((a, b) => (a.followUpDate || "").localeCompare(b.followUpDate))
      .map((a) => ({ app: a, due: relativeDue(a.followUpDate) }))
      .filter((x) => x.due.label === "Today" || x.due.label === "Tomorrow" || x.due.overdue);
  }, [apps]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const onDragStart = (e: DragStartEvent) => setDragId(String(e.active.id));
  const onDragEnd = async (e: DragEndEvent) => {
    setDragId(null);
    const id = String(e.active.id);
    const overId = e.over?.id ? String(e.over.id) : null;
    if (!overId || overId === id) return;
    const target = PIPELINE_STAGES.find((s) => s === overId);
    if (!target) return;
    const app = (apps ?? []).find((a) => a.id === id);
    if (!app || app.status === target) return;
    await db.applications.update(app.id, { status: target, updatedAt: new Date().toISOString() });
    await db.activities.add({
      id: newId("act"), userId: app.userId, applicationId: app.id,
      type: statusToActivity(target), title: "Moved to " + statusLabel(target),
      detail: "Status changed on the pipeline board", date: new Date().toISOString(),
    } satisfies Activity);
    toast("Status updated", "success");
  };

  const first = profile?.preferredName || profile?.firstName || "there";

  if (!ready) {
    return (
      <div className="p-4 md:p-6">
        <PageHeader title="Home" />
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={5} /></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title={greeting() + ", " + first}
        sub="Here is where your job search stands."
        actions={
          <ViewSwitcher
            views={[{ id: "list", label: "List" }, { id: "board", label: "Board" }, { id: "timeline", label: "Timeline" }]}
            active={view}
            onChange={(v) => setView(v as typeof view)}
          />
        }
      />

      {stats && stats.total === 0 ? (
        <EmptyState
          title="No applications yet."
          body="Your application history will appear here once you start tracking jobs."
          action={<Link href="/applications?new=1" className="inline-flex h-7 items-center rounded-[4px] bg-[var(--gold)] px-2.5 text-xs font-medium text-[#080a0b] hover:bg-[var(--gold-bright)]">Add your first application</Link>}
        />
      ) : (
        <>
          <StatStrip>
            <StatCell label="Applications" value={String(stats?.total ?? 0)} />
            <StatCell label="Interviews" value={String(stats?.interviewed ?? 0)} />
            <StatCell label="Offers" value={String(stats?.offers ?? 0)} />
            <StatCell label="Response rate" value={(stats?.responseRate ?? 0) + "%"} />
            <StatCell label="Follow-ups due" value={String(stats?.fuDue ?? 0)} />
          </StatStrip>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4">
              {view === "board" && (
                <Panel title="Application pipeline">
                  <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={onDragStart} onDragEnd={onDragEnd}>
                    <div className="flex gap-2 overflow-x-auto p-2">
                      {PIPELINE_STAGES.map((st) => (
                        <PipelineColumn key={st} stage={st} apps={columns.get(st) ?? []} />
                      ))}
                    </div>
                    <DragOverlay>
                      {dragId ? (() => {
                        const a = (apps ?? []).find((x) => x.id === dragId);
                        return a ? <PipelineCard app={a} overlay /> : null;
                      })() : null}
                    </DragOverlay>
                  </DndContext>
                </Panel>
              )}

              {view === "list" && (
                <Panel title="Applications">
                  <div className="overflow-x-auto">
                    <table className="w-full text-[12.5px]">
                      <thead>
                        <tr className="border-b border-[var(--border)]">
                          <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Company</th>
                          <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Role</th>
                          <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Status</th>
                          <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Applied</th>
                          <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Priority</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(apps ?? []).filter((a) => !a.archived).map((a) => (
                          <tr key={a.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--hover)]">
                            <td className="px-3 py-1.5"><Link href={"/applications?id=" + a.id} className="text-[var(--text)] hover:text-[var(--gold)]">{a.companyName}</Link></td>
                            <td className="px-3 py-1.5 text-[var(--text-secondary)]">{a.jobTitle}</td>
                            <td className="px-3 py-1.5"><StatusPill status={a.status} label={statusLabel(a.status)} /></td>
                            <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{fmtDateShort(a.appliedDate)}</td>
                            <td className="px-3 py-1.5"><PriorityFlag priority={a.priority} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Panel>
              )}

              {view === "timeline" && (
                <Panel title="Timeline">
                  <ul className="divide-y divide-[var(--border)]">
                    {(apps ?? []).filter((a) => !a.archived)
                      .sort((a, b) => (b.appliedDate || "").localeCompare(a.appliedDate || ""))
                      .map((a) => (
                      <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <Link href={"/applications?id=" + a.id} className="truncate text-[13px] text-[var(--text)] hover:text-[var(--gold)]">{a.companyName} - {a.jobTitle}</Link>
                          <p className="text-[11px] text-[var(--muted)]">{statusLabel(a.status)}</p>
                        </div>
                        <span className="num shrink-0 text-[11px] text-[var(--text-secondary)]">{fmtDateShort(a.appliedDate)}</span>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
            </div>

            <div className="space-y-4">
              <Panel title="Follow-ups">
                {followUps.length === 0 ? (
                  <p className="px-3 py-6 text-center text-[12px] text-[var(--muted)]">No follow-ups due in the next 48 hours.</p>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {followUps.map(({ app, due }) => (
                      <li key={app.id} className="px-3 py-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <Link href={"/applications?id=" + app.id} className="truncate text-[12.5px] text-[var(--text)] hover:text-[var(--gold)]">{app.companyName}</Link>
                            <p className="text-[11px] text-[var(--muted)]">{app.jobTitle} - {app.nextAction || "Follow up"}</p>
                          </div>
                          <span className={"num shrink-0 text-[11px] " + (due.overdue ? "text-[var(--negative)]" : "text-[var(--text-secondary)]")}>{due.label}</span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          <Button size="xs" variant="ghost" onClick={() => void markFollowUp(app.id, "completed", app.userId, toast)}>Complete</Button>
                          <Button size="xs" variant="ghost" onClick={() => void markFollowUp(app.id, "snoozed", app.userId, toast)}>Snooze</Button>
                          <Button size="xs" variant="ghost" onClick={() => void markFollowUp(app.id, "skipped", app.userId, toast)}>Skip</Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>

              <Panel title="Upcoming interviews">
                {upNext.length === 0 ? (
                  <p className="px-3 py-6 text-center text-[12px] text-[var(--muted)]">No interviews scheduled.</p>
                ) : (
                  <ul className="divide-y divide-[var(--border)]">
                    {upNext.map((i) => (
                      <li key={i.id} className="flex items-center justify-between gap-2 px-3 py-2">
                        <div className="min-w-0">
                          <Link href={"/interviews"} className="truncate text-[12.5px] text-[var(--text)] hover:text-[var(--gold)]">{i.company}</Link>
                          <p className="text-[11px] text-[var(--muted)]">{i.type} - {i.jobTitle}</p>
                        </div>
                        <span className="num shrink-0 text-[11px] text-[var(--text-secondary)]">{fmtDateShort(i.date)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

async function markFollowUp(appId: string, status: "completed" | "snoozed" | "skipped", userId: string, toast: (m: string, t?: "info" | "success" | "error") => void) {
  const patch: Partial<Application> = { followUpStatus: status };
  if (status === "snoozed") {
    const d = new Date(Date.now() + 3 * 86400000);
    patch.followUpDate = d.toISOString().slice(0, 10);
    patch.followUpStatus = "pending";
  }
  await db.applications.update(appId, patch);
  await db.activities.add({
    id: newId("act"), userId, applicationId: appId, type: "note",
    title: status === "completed" ? "Follow-up completed" : status === "snoozed" ? "Follow-up snoozed" : "Follow-up skipped",
    detail: "", date: new Date().toISOString(),
  } satisfies Activity);
  toast("Follow-up " + status, "success");
}

function statusLabel(s: string): string {
  return STATUSES.find((x) => x.value === s)?.label ?? s;
}

function statusToActivity(s: AppStatus): string {
  switch (s) {
    case "interview":
    case "final-interview":
      return "interview-scheduled";
    case "offer":
      return "offer";
    case "rejected":
      return "rejected";
    case "screening":
      return "contacted";
    default:
      return "note";
  }
}

function PipelineColumn({ stage, apps }: { stage: AppStatus; apps: Application[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <div
      ref={setNodeRef}
      className={"flex w-[220px] shrink-0 flex-col rounded-[3px] border bg-[var(--bg-secondary)] " + (isOver ? "border-[var(--gold)]" : "border-[var(--border)]")}
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-2.5 py-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">{statusLabel(stage)}</span>
        <span className="num text-[11px] text-[var(--muted)]">{apps.length}</span>
      </div>
      <div className="flex flex-col gap-1.5 p-1.5">
        {apps.map((a) => <PipelineCard key={a.id} app={a} />)}
      </div>
    </div>
  );
}

function PipelineCard({ app, overlay }: { app: Application; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: app.id });
  return (
    <div
      ref={setNodeRef}
      {...attributes}
      {...listeners}
      className={"group rounded-[3px] border border-[var(--border)] bg-[var(--card)] p-2 text-left " + (isDragging ? "opacity-40" : "") + (overlay ? " shadow-xl" : "")}
    >
      <div className="flex items-start justify-between gap-1.5">
        <Link
          href={"/applications?id=" + app.id}
          onClick={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
          className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-[var(--text)] hover:text-[var(--gold)]"
        >
          {app.companyName}
        </Link>
        <PriorityFlag priority={app.priority} />
      </div>
      <p className="mt-0.5 truncate text-[11.5px] text-[var(--text-secondary)]">{app.jobTitle}</p>
      <div className="mt-1 flex items-center justify-between gap-1">
        <span className="num text-[10px] text-[var(--muted)]">{fmtDateShort(app.appliedDate)}</span>
        <StatusPill status={app.status} label={statusLabel(app.status)} />
      </div>
      {app.nextAction ? (
        <p className="mt-1 truncate text-[10px] text-[var(--muted)]">Next: {app.nextAction}</p>
      ) : null}
    </div>
  );
}
