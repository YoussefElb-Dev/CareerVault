"use client";

/* Interviews - upcoming/all/follow-up lists, full form, prep panel. */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { db } from "@/lib/db";
import { newId } from "@/lib/auth";
import {
  Button, Input, Textarea, Select, Field, Checkbox, Modal, ConfirmDialog,
  EmptyState, SkeletonRows, Tabs,
} from "@/components/ui/primitives";
import { PageHeader, Panel } from "@/components/ui/page-bits";
import { INTERVIEW_TYPES, PREP_CHECKLIST_ITEMS } from "@/lib/constants";
import { cx, fmtDate, fmtDateShort, todayISO, relativeDue } from "@/lib/utils";
import type { Application, Interview, InterviewType, Activity } from "@/lib/types";

export default function InterviewsPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <InterviewsRouter />
    </Suspense>
  );
}

function InterviewsRouter() {
  const sp = useSearchParams();
  return <InterviewsInner key={sp.toString()} />;
}

function InterviewsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { userId, toast } = useAppShell();
  const apps = useTable<Application>("applications", userId);
  const interviews = useTable<Interview>("interviews", userId);
  const [mode, setMode] = useState(sp.get("all") ? "all" : sp.get("followup") ? "followup" : "upcoming");
  const [modalOpen, setModalOpen] = useState(Boolean(sp.get("new")));
  const [editInit, setEditInit] = useState<Interview | null>(null);
  const [prepFor, setPrepFor] = useState<Interview | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const ready = interviews !== undefined && apps !== undefined;
  const today = todayISO();

  const rows = useMemo(() => {
    const list = [...(interviews ?? [])].sort((a, b) => (a.date + (a.time || "")).localeCompare(b.date + (b.time || "")));
    if (mode === "upcoming") return list.filter((i) => i.date >= today && !i.completed);
    if (mode === "followup") return list.filter((i) => !i.followUpSent && !i.completed);
    return list;
  }, [interviews, mode, today]);

  function appOf(id: string): Application | undefined {
    return (apps ?? []).find((a) => a.id === id);
  }

  async function saveInterview(d: InterviewDraft) {
    if (!userId) return;
    const now = new Date().toISOString();
    const exists = await db.interviews.get(d.id);
    if (exists) {
      await db.interviews.update(d.id, { ...d, });
      toast("Interview updated", "success");
    } else {
      await db.interviews.add({ ...d, userId });
      if (d.applicationId) {
        const app = appOf(d.applicationId);
        if (app) {
          await db.activities.add({
            id: newId("act"), userId, applicationId: app.id,
            type: "interview-scheduled", title: "Interview scheduled - " + typeLabel(d.type),
            detail: d.date + (d.time ? " " + d.time : ""), date: now,
          } satisfies Activity);
          await db.applications.update(app.id, { interviewDate: d.date, updatedAt: now });
        }
      }
      toast("Interview added", "success");
    }
    setModalOpen(false);
    setEditInit(null);
    if (sp.get("new")) router.replace("/interviews");
  }

  async function deleteInterview(id: string) {
    await db.interviews.delete(id);
    setConfirmDeleteId(null);
    toast("Interview deleted", "success");
  }

  async function markCompleted(i: Interview) {
    const now = new Date().toISOString();
    await db.interviews.update(i.id, { completed: true, followUpSent: i.followUpSent });
    if (i.applicationId) {
      await db.activities.add({
        id: newId("act"), userId: i.userId, applicationId: i.applicationId,
        type: "interview-completed", title: "Interview completed - " + typeLabel(i.type),
        detail: "", date: now,
      } satisfies Activity);
    }
    toast("Marked completed", "success");
  }

  async function markFollowUpSent(i: Interview) {
    await db.interviews.update(i.id, { followUpSent: true });
    if (i.applicationId) {
      await db.activities.add({
        id: newId("act"), userId: i.userId, applicationId: i.applicationId,
        type: "thank-you", title: "Thank-you sent - " + typeLabel(i.type),
        detail: "", date: new Date().toISOString(),
      } satisfies Activity);
    }
    toast("Follow-up marked sent", "success");
  }

  async function toggleChecklistItem(i: Interview, item: string) {
    const next = { ...i.prepChecklist, [item]: !i.prepChecklist[item] };
    await db.interviews.update(i.id, { prepChecklist: next });
  }

  const current = prepFor ? (interviews ?? []).find((x) => x.id === prepFor.id) ?? null : null;

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Interviews"
        sub={(ready ? rows.length : 0) + " shown"}
        actions={<Button size="sm" variant="primary" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add interview</Button>}
      />

      <div className="mb-3">
        <Tabs
          tabs={[
            { id: "upcoming", label: "Upcoming" },
            { id: "all", label: "All rounds" },
            { id: "followup", label: "Needs follow-up" },
          ]}
          active={mode}
          onChange={setMode}
        />
      </div>

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={mode === "followup" ? "No follow-ups pending." : "No interviews yet."}
          body={mode === "followup" ? "Completed rounds without a sent thank-you will appear here." : "Track each round, keep prep notes, and record how it went."}
          action={<Button size="sm" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add interview</Button>}
        />
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Company</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Type</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Date</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Interviewer</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Status</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((i) => {
                  const app = appOf(i.applicationId);
                  const due = relativeDue(i.date);
                  return (
                    <tr key={i.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--hover)]">
                      <td className="px-3 py-1.5">
                        <Link href={i.applicationId ? "/applications?id=" + i.applicationId : "/interviews"} className="text-[var(--text)] hover:text-[var(--gold)]">{i.company || app?.companyName || "—"}</Link>
                        <p className="text-[11px] text-[var(--muted)]">{i.jobTitle || app?.jobTitle || ""}</p>
                      </td>
                      <td className="px-3 py-1.5 text-[var(--text-secondary)]">{typeLabel(i.type)}</td>
                      <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{fmtDate(i.date)}{i.time ? " " + i.time : ""}</td>
                      <td className="px-3 py-1.5 text-[var(--text-secondary)]">{i.interviewer || "—"}</td>
                      <td className="px-3 py-1.5">
                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                          <span aria-hidden="true" className="inline-block size-[7px] rounded-full" style={{ background: i.completed ? "var(--positive)" : due.overdue ? "var(--negative)" : "var(--gold)" }} />
                          <span className="text-[var(--text-secondary)]">{i.completed ? "Completed" : due.overdue ? due.label : due.label}</span>
                        </span>
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          <Button size="xs" variant="ghost" onClick={() => setPrepFor(i)}>Prep</Button>
                          {!i.completed && <Button size="xs" variant="ghost" onClick={() => void markCompleted(i)}>Done</Button>}
                          {!i.followUpSent && <Button size="xs" variant="ghost" onClick={() => void markFollowUpSent(i)}>Thank-you</Button>}
                          <Button size="xs" variant="ghost" onClick={() => { setEditInit(i); setModalOpen(true); }}>Edit</Button>
                          <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(i.id)}>Delete</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Modal + prep panel + confirm */}
      <InterviewModal
        key={(editInit?.id ?? "new")}
        open={modalOpen}
        initial={editInit}
        apps={apps ?? []}
        onClose={() => { setModalOpen(false); setEditInit(null); if (sp.get("new")) router.replace("/interviews"); }}
        onSave={saveInterview}
      />

      {current ? (
        <PrepPanel
          key={current.id}
          interview={current}
          app={appOf(current.applicationId)}
          onToggle={(item) => void toggleChecklistItem(current, item)}
          onClose={() => setPrepFor(null)}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete interview"
        body="Delete this interview round? This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => { if (confirmDeleteId) void deleteInterview(confirmDeleteId); }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

/* ============================ Interview modal ============================ */

type InterviewDraft = Omit<Interview, "userId">;

function blankInterview(): InterviewDraft {
  return {
    id: newId("int"),
    applicationId: "",
    company: "",
    jobTitle: "",
    type: "phone-screen",
    date: "",
    time: "",
    duration: 30,
    location: "",
    meetingUrl: "",
    interviewer: "",
    interviewerRole: "",
    notes: "",
    prepChecklist: {},
    questionsToAsk: [],
    questionsAsked: [],
    postNotes: "",
    confidence: 3,
    followUpSent: false,
    nextStep: "",
    completed: false,
  };
}

function InterviewModal({ open, initial, apps, onClose, onSave }: {
  open: boolean;
  initial: Interview | null;
  apps: Application[];
  onClose: () => void;
  onSave: (d: InterviewDraft) => void | Promise<void>;
}) {
  const [d, setD] = useState<InterviewDraft>(() => (initial ? { ...initial } : blankInterview()));
  const [askText, setAskText] = useState((initial?.questionsToAsk ?? []).join("\n"));
  const [askedText, setAskedText] = useState((initial?.questionsAsked ?? []).join("\n"));
  const set = <K extends keyof InterviewDraft>(k: K, v: InterviewDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  function submit() {
    const questionsToAsk = askText.split("\n").map((s) => s.trim()).filter(Boolean);
    const questionsAsked = askedText.split("\n").map((s) => s.trim()).filter(Boolean);
    onSave({ ...d, questionsToAsk, questionsAsked });
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit interview" : "Add interview"} wide>
      <div className="space-y-4">
        <section className="space-y-3">
          <p className="eyebrow">Round</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Application">
              <Select value={d.applicationId} onChange={(e) => {
                const app = apps.find((a) => a.id === e.target.value);
                setD((p) => ({ ...p, applicationId: e.target.value, company: p.company || app?.companyName || "", jobTitle: p.jobTitle || app?.jobTitle || "" }));
              }} aria-label="Application">
                <option value="">None — standalone</option>
                {apps.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.companyName} — {a.jobTitle}</option>)}
              </Select>
            </Field>
            <Field label="Interview type">
              <Select value={d.type} onChange={(e) => set("type", e.target.value as InterviewType)} aria-label="Interview type">
                {INTERVIEW_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
              </Select>
            </Field>
            <Field label="Company">
              <Input value={d.company} onChange={(e) => set("company", e.target.value)} placeholder="Microsoft" aria-label="Company" />
            </Field>
            <Field label="Job title">
              <Input value={d.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} placeholder="Software Engineer" aria-label="Job title" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Schedule</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Date">
              <Input type="date" value={d.date} onChange={(e) => set("date", e.target.value)} aria-label="Interview date" />
            </Field>
            <Field label="Time">
              <Input type="time" value={d.time} onChange={(e) => set("time", e.target.value)} aria-label="Interview time" />
            </Field>
            <Field label="Duration (min)">
              <Input type="number" value={d.duration} onChange={(e) => set("duration", Number(e.target.value) || 0)} aria-label="Duration in minutes" />
            </Field>
            <Field label="Location">
              <Input value={d.location} onChange={(e) => set("location", e.target.value)} placeholder="New York, NY" aria-label="Location" />
            </Field>
            <Field label="Meeting URL">
              <Input value={d.meetingUrl} onChange={(e) => set("meetingUrl", e.target.value)} placeholder="https://meet…" aria-label="Meeting URL" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Interviewer</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Interviewer name">
              <Input value={d.interviewer} onChange={(e) => set("interviewer", e.target.value)} placeholder="Jane Smith" aria-label="Interviewer name" />
            </Field>
            <Field label="Interviewer role">
              <Input value={d.interviewerRole} onChange={(e) => set("interviewerRole", e.target.value)} placeholder="Engineering Manager" aria-label="Interviewer role" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Questions & notes</p>
          <Field label="Questions to ask" hint="One per line">
            <Textarea rows={3} value={askText} onChange={(e) => setAskText(e.target.value)} placeholder={"What does success look like in 90 days?\nHow is the team structured?"} aria-label="Questions to ask" />
          </Field>
          <Field label="Notes">
            <Textarea rows={3} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Context for this round…" aria-label="Notes" />
          </Field>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Post-interview</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Post-interview notes">
              <Textarea rows={3} value={d.postNotes} onChange={(e) => set("postNotes", e.target.value)} placeholder="How it went, what to improve…" aria-label="Post-interview notes" />
            </Field>
            <Field label="Questions asked">
              <Textarea rows={3} value={askedText} onChange={(e) => setAskedText(e.target.value)} placeholder={"Walk me through your resume.\nDescribe a hard bug you fixed."} aria-label="Questions asked" />
            </Field>
            <Field label="Confidence (1–5)">
              <Select value={String(d.confidence)} onChange={(e) => set("confidence", Number(e.target.value))} aria-label="Confidence rating">
                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
              </Select>
            </Field>
            <Field label="Next step">
              <Input value={d.nextStep} onChange={(e) => set("nextStep", e.target.value)} placeholder="Await decision" aria-label="Next step" />
            </Field>
          </div>
          <div className="flex gap-4">
            <Checkbox checked={d.followUpSent} onChange={(v) => set("followUpSent", v)} label="Follow-up sent" />
            <Checkbox checked={d.completed} onChange={(v) => set("completed", v)} label="Completed" />
          </div>
        </section>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>{initial ? "Save changes" : "Add interview"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============================ Prep panel ============================ */

function PrepPanel({ interview, app, onToggle, onClose }: {
  interview: Interview;
  app: Application | undefined;
  onToggle: (item: string) => void;
  onClose: () => void;
}) {
  const done = PREP_CHECKLIST_ITEMS.filter((item) => interview.prepChecklist[item]).length;
  return (
    <Modal open onClose={onClose} title={"Prep — " + (interview.company || app?.companyName || "Interview")} wide>
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div>
            <p className="text-[13px] text-[var(--text)]">{typeLabel(interview.type)}{interview.interviewer ? " — " + interview.interviewer : ""}</p>
            <p className="num text-[11px] text-[var(--muted)]">{fmtDate(interview.date)}{interview.time ? " " + interview.time : ""}{interview.duration ? " — " + interview.duration + "min" : ""}</p>
          </div>
          <span className="num text-[12px] text-[var(--gold)]">{done}/{PREP_CHECKLIST_ITEMS.length} ready</span>
        </div>
        <section>
          <p className="eyebrow mb-2">Checklist</p>
          <ul className="space-y-1">
            {PREP_CHECKLIST_ITEMS.map((item) => (
              <li key={item}>
                <Checkbox
                  checked={Boolean(interview.prepChecklist[item])}
                  onChange={() => onToggle(item)}
                  label={item}
                />
              </li>
            ))}
          </ul>
        </section>
        {app ? (
          <section>
            <p className="eyebrow mb-2">Role & company</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <div className="border border-[var(--border)] bg-[var(--bg-secondary)] p-2">
                <p className="eyebrow">Job description</p>
                <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--text-secondary)]">{app.description || "No description saved."}</p>
              </div>
              <div className="space-y-2">
                <div className="border border-[var(--border)] bg-[var(--bg-secondary)] p-2">
                  <p className="eyebrow">Company</p>
                  <p className="text-[12px] text-[var(--text-secondary)]">{app.companyName}</p>
                </div>
                <div className="border border-[var(--border)] bg-[var(--bg-secondary)] p-2">
                  <p className="eyebrow">Location</p>
                  <p className="text-[12px] text-[var(--text-secondary)]">{app.location || "—"}</p>
                </div>
                {app.jobUrl ? (
                  <div className="border border-[var(--border)] bg-[var(--bg-secondary)] p-2">
                    <p className="eyebrow">Posting</p>
                    <a href={app.jobUrl} target="_blank" rel="noreferrer" className="text-[12px] text-[var(--info)] hover:underline">Open posting ↗</a>
                  </div>
                ) : null}
              </div>
            </div>
          </section>
        ) : null}
        {interview.questionsToAsk.length > 0 ? (
          <section>
            <p className="eyebrow mb-2">Questions I want to ask</p>
            <ul className="list-inside list-disc space-y-0.5 pl-1 text-[12px] text-[var(--text-secondary)]">
              {interview.questionsToAsk.map((q) => <li key={q}>{q}</li>)}
            </ul>
          </section>
        ) : null}
        {interview.notes ? (
          <section>
            <p className="eyebrow mb-2">Notes</p>
            <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--text-secondary)]">{interview.notes}</p>
          </section>
        ) : null}
        {interview.postNotes ? (
          <section>
            <p className="eyebrow mb-2">Post-interview notes</p>
            <p className="whitespace-pre-wrap text-[12px] leading-relaxed text-[var(--text-secondary)]">{interview.postNotes}</p>
          </section>
        ) : null}
      </div>
    </Modal>
  );
}

function typeLabel(t: string): string {
  return INTERVIEW_TYPES.find((x) => x.value === t)?.label ?? t;
}
