"use client";

/* Tasks - lightweight manager with types, due dates, priorities,
   application links. Overdue surfaced in red. */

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
import { TASK_TYPES, PRIORITIES } from "@/lib/constants";
import { relativeDue, todayISO } from "@/lib/utils";
import type { Application, Contact, Task, Priority } from "@/lib/types";

export default function TasksPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <TasksRouter />
    </Suspense>
  );
}

function TasksRouter() {
  const sp = useSearchParams();
  return <TasksInner key={sp.toString()} />;
}

function TasksInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { userId, toast } = useAppShell();
  const tasks = useTable<Task>("tasks", userId);
  const apps = useTable<Application>("applications", userId);
  const contacts = useTable<Contact>("contacts", userId);
  const [mode, setMode] = useState(sp.get("done") ? "done" : "open");
  const [modalOpen, setModalOpen] = useState(Boolean(sp.get("new")));
  const [editInit, setEditInit] = useState<Task | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState("");

  const ready = tasks !== undefined && apps !== undefined;

  const rows = useMemo(() => {
    let list = (tasks ?? []).filter((t) => (mode === "done" ? t.status === "done" : t.status === "open"));
    if (typeFilter) list = list.filter((t) => t.type === typeFilter);
    const priorityRank: Record<string, number> = { dream: 0, high: 1, normal: 2, low: 3 };
    return [...list].sort((a, b) => {
      const ao = a.dueDate && a.dueDate < todayISO() ? 0 : 1;
      const bo = b.dueDate && b.dueDate < todayISO() ? 0 : 1;
      if (ao !== bo) return ao - bo;
      if (ao === 0) return (a.dueDate || "").localeCompare(b.dueDate || "");
      const pr = (priorityRank[a.priority] ?? 2) - (priorityRank[b.priority] ?? 2);
      if (pr !== 0) return pr;
      return (a.dueDate || "9999").localeCompare(b.dueDate || "9999");
    });
  }, [tasks, mode, typeFilter]);

  const overdueCount = useMemo(
    () => (tasks ?? []).filter((t) => t.status === "open" && t.dueDate && t.dueDate < todayISO()).length,
    [tasks]);

  function appOf(id: string): Application | undefined {
    return (apps ?? []).find((a) => a.id === id);
  }

  function contactOf(id: string): Contact | undefined {
    return (contacts ?? []).find((c) => c.id === id);
  }

  async function saveTask(d: TaskDraft) {
    if (!userId) return;
    const exists = await db.tasks.get(d.id);
    if (exists) {
      await db.tasks.update(d.id, { ...d });
      toast("Task updated", "success");
    } else {
      await db.tasks.add({ ...d, userId, createdAt: new Date().toISOString() });
      toast("Task added", "success");
    }
    setModalOpen(false);
    setEditInit(null);
    if (sp.get("new")) router.replace("/tasks");
  }

  async function toggleDone(t: Task) {
    await db.tasks.update(t.id, { status: t.status === "done" ? "open" : "done" });
  }

  async function snooze(t: Task) {
    const d = new Date(Date.now() + 3 * 86400000);
    await db.tasks.update(t.id, { dueDate: d.toISOString().slice(0, 10) });
    toast("Snoozed 3 days", "success");
  }

  async function deleteTask(id: string) {
    await db.tasks.delete(id);
    setConfirmDeleteId(null);
    toast("Task deleted", "success");
  }

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Tasks"
        sub={(ready ? rows.length : 0) + " shown" + (overdueCount ? " — " + overdueCount + " overdue" : "")}
        actions={<Button size="sm" variant="primary" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add task</Button>}
      />

      <div className="mb-3 flex flex-wrap items-center gap-3">
        <Tabs
          tabs={[{ id: "open", label: "Open" }, { id: "done", label: "Completed" }]}
          active={mode}
          onChange={setMode}
        />
        <Select className="h-7 w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter by type">
          <option value="">All types</option>
          {TASK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
        </Select>
        {typeFilter && <Button size="sm" variant="ghost" onClick={() => setTypeFilter("")}>Clear</Button>}
      </div>

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={mode === "done" ? "No completed tasks." : "No open tasks."}
          body={mode === "done"
            ? "Tasks you complete will be kept here for the record."
            : "Break the search into moves: apply, follow up, prepare, send thank-yous."}
          action={mode === "open" ? <Button size="sm" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add task</Button> : undefined}
        />
      ) : (
        <Panel>
          <ul className="divide-y divide-[var(--border)]">
            {rows.map((t) => {
              const due = t.dueDate ? relativeDue(t.dueDate) : null;
              const overdue = t.status === "open" && due?.overdue;
              const app = t.applicationId ? appOf(t.applicationId) : undefined;
              const contact = t.contactId ? contactOf(t.contactId) : undefined;
              return (
                <li key={t.id} className="flex items-start gap-3 px-3 py-2 hover:bg-[var(--hover)]">
                  <button
                    onClick={() => void toggleDone(t)}
                    aria-label={(t.status === "done" ? "Reopen" : "Complete") + " task: " + t.title}
                    aria-pressed={t.status === "done"}
                    className="mt-0.5 size-[15px] shrink-0 cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] hover:border-[var(--gold)]"
                    style={t.status === "done" ? { background: "var(--gold)", borderColor: "var(--gold)" } : undefined}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <p className={"text-[12.5px] " + (t.status === "done" ? "text-[var(--muted)] line-through" : "text-[var(--text)]")}>{t.title}</p>
                      <span className="rounded-[2px] border border-[var(--border)] px-1 py-px text-[10px] text-[var(--text-secondary)]">{t.type}</span>
                      {t.priority === "high" || t.priority === "dream" ? (
                        <span className="text-[10px] uppercase tracking-wide text-[var(--negative)]">{t.priority === "dream" ? "Dream" : "High"} priority</span>
                      ) : null}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-[var(--muted)]">
                      {due ? <span className={"num " + (overdue ? "text-[var(--negative)]" : "")}>{due.label}</span> : <span className="num">No due date</span>}
                      {app ? <Link href={"/applications?id=" + app.id} className="hover:text-[var(--gold)]">{app.companyName}</Link> : null}
                      {contact ? <span>{contact.name}</span> : null}
                      {t.notes ? <span className="max-w-[420px] truncate">{t.notes}</span> : null}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-1">
                    {t.status === "open" ? <Button size="xs" variant="ghost" onClick={() => void snooze(t)}>Snooze</Button> : null}
                    <Button size="xs" variant="ghost" onClick={() => { setEditInit(t); setModalOpen(true); }}>Edit</Button>
                    <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(t.id)}>Delete</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}

      <TaskModal
        key={editInit?.id ?? "new"}
        open={modalOpen}
        initial={editInit}
        apps={apps ?? []}
        contacts={contacts ?? []}
        onClose={() => { setModalOpen(false); setEditInit(null); if (sp.get("new")) router.replace("/tasks"); }}
        onSave={saveTask}
      />

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete task"
        body="Delete this task? This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => { if (confirmDeleteId) void deleteTask(confirmDeleteId); }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

/* ============================ Modal ============================ */

type TaskDraft = Omit<Task, "userId" | "createdAt">;

function blankTask(): TaskDraft {
  return {
    id: newId("tsk"),
    title: "",
    type: "Follow Up",
    dueDate: "",
    priority: "normal",
    status: "open",
    applicationId: "",
    contactId: "",
    notes: "",
  };
}

function TaskModal({ open, initial, apps, contacts, onClose, onSave }: {
  open: boolean;
  initial: Task | null;
  apps: Application[];
  contacts: Contact[];
  onClose: () => void;
  onSave: (d: TaskDraft) => void | Promise<void>;
}) {
  const [d, setD] = useState<TaskDraft>(() => (initial ? { ...initial } : blankTask()));
  const [err, setErr] = useState("");
  const set = <K extends keyof TaskDraft>(k: K, v: TaskDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  function submit() {
    if (!d.title.trim()) { setErr("Title is required."); return; }
    setErr("");
    onSave({ ...d, title: d.title.trim() });
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit task" : "Add task"}>
      <div className="space-y-4">
        {err ? <p role="alert" className="rounded-[3px] border border-[var(--negative)] px-2 py-1 text-[12px] text-[var(--negative)]">{err}</p> : null}
        <Field label="Title">
          <Input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Email recruiter about timeline" aria-label="Task title" />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Type">
            <Select value={d.type} onChange={(e) => set("type", e.target.value)} aria-label="Task type">
              {TASK_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={d.priority} onChange={(e) => set("priority", e.target.value as Priority)} aria-label="Task priority">
              {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
            </Select>
          </Field>
          <Field label="Due date">
            <Input type="date" value={d.dueDate.slice(0, 10)} onChange={(e) => set("dueDate", e.target.value)} aria-label="Due date" />
          </Field>
          <Field label="Status">
            <Select value={d.status} onChange={(e) => set("status", e.target.value as Task["status"])} aria-label="Task status">
              <option value="open">Open</option>
              <option value="done">Done</option>
            </Select>
          </Field>
          <Field label="Linked application">
            <Select value={d.applicationId} onChange={(e) => set("applicationId", e.target.value)} aria-label="Linked application">
              <option value="">None</option>
              {apps.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.companyName} — {a.jobTitle}</option>)}
            </Select>
          </Field>
          <Field label="Linked contact">
            <Select value={d.contactId} onChange={(e) => set("contactId", e.target.value)} aria-label="Linked contact">
              <option value="">None</option>
              {contacts.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Notes">
          <Textarea rows={3} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Details, links, context…" aria-label="Task notes" />
        </Field>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>{initial ? "Save changes" : "Add task"}</Button>
        </div>
      </div>
    </Modal>
  );
}
