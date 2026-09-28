"use client";

/* Offers - tracker with side-by-side comparison and total compensation.
   Facts only — never advice on which offer is "best" (product contract). */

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
import { PageHeader, Panel, textOrDash } from "@/components/ui/page-bits";
import { fmtDate, todayISO, daysBetween } from "@/lib/utils";
import type { Application, Offer } from "@/lib/types";

export default function OffersPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <OffersRouter />
    </Suspense>
  );
}

function OffersRouter() {
  const sp = useSearchParams();
  return <OffersInner key={sp.toString()} />;
}

type OfferStatus = Offer["status"];
const OFFER_STATUSES: { value: OfferStatus; label: string }[] = [
  { value: "pending", label: "Pending" },
  { value: "accepted", label: "Accepted" },
  { value: "declined", label: "Declined" },
  { value: "expired", label: "Expired" },
];

function OffersInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { userId, toast } = useAppShell();
  const offers = useTable<Offer>("offers", userId);
  const apps = useTable<Application>("applications", userId);
  const [mode, setMode] = useState(sp.get("view") === "compare" ? "compare" : "list");
  const [modalOpen, setModalOpen] = useState(Boolean(sp.get("new")));
  const [editInit, setEditInit] = useState<Offer | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const ready = offers !== undefined && apps !== undefined;

  const rows = useMemo(() =>
    [...(offers ?? [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [offers]);

  const pending = useMemo(() => rows.filter((o) => o.status === "pending"), [rows]);
  const today = todayISO();

  function appOf(id: string): Application | undefined {
    return (apps ?? []).find((a) => a.id === id);
  }

  async function saveOffer(d: OfferDraft) {
    if (!userId) return;
    const exists = await db.offers.get(d.id);
    if (exists) {
      await db.offers.update(d.id, { ...d });
      toast("Offer updated", "success");
    } else {
      await db.offers.add({ ...d, userId, createdAt: new Date().toISOString() });
      if (d.applicationId) {
        const now = new Date().toISOString();
        await db.applications.update(d.applicationId, { status: "offer", updatedAt: now });
        await db.activities.add({
          id: newId("act"), userId, applicationId: d.applicationId,
          type: "offer", title: "Offer recorded — " + d.company,
          detail: totalComp(d), date: now,
        });
      }
      toast("Offer added", "success");
    }
    setModalOpen(false);
    setEditInit(null);
    if (sp.get("new")) router.replace("/offers");
  }

  async function setStatus(o: Offer, status: OfferStatus) {
    await db.offers.update(o.id, { status });
    if (o.applicationId && status !== "pending") {
      const now = new Date().toISOString();
      if (status === "accepted") {
        await db.applications.update(o.applicationId, { status: "offer", updatedAt: now });
      }
      await db.activities.add({
        id: newId("act"), userId: o.userId, applicationId: o.applicationId,
        type: "note",
        title: "Offer " + status + " — " + o.company,
        detail: "", date: now,
      });
    }
    toast("Offer marked " + status, "success");
  }

  async function deleteOffer(id: string) {
    await db.offers.delete(id);
    setConfirmDeleteId(null);
    setCompareIds((ids) => ids.filter((x) => x !== id));
    toast("Offer deleted", "success");
  }

  function toggleCompare(id: string) {
    setCompareIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : ids.length < 3 ? [...ids, id] : ids);
  }

  const compareOffers = rows.filter((o) => compareIds.includes(o.id));

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Offers"
        sub={(ready ? rows.length : 0) + " total — " + (ready ? pending.length : 0) + " pending"}
        actions={
          <>
            <Tabs
              tabs={[{ id: "list", label: "List" }, { id: "compare", label: "Compare" }]}
              active={mode}
              onChange={setMode}
            />
            <Button size="sm" variant="primary" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add offer</Button>
          </>
        }
      />

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No offers yet."
          body="When a company comes through, record the full package here — base, bonus, equity, dates — and compare offers side by side."
          action={<Button size="sm" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add offer</Button>}
        />
      ) : mode === "list" ? (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Company / role</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Base</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Bonus</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Signing</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Total (yr 1)</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Deadline</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Status</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Compare</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((o) => {
                  const dl = o.deadline;
                  const expiredSoon = dl && o.status === "pending" && dl >= today && (daysBetween(today, dl) ?? 99) <= 7;
                  return (
                    <tr key={o.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--hover)]">
                      <td className="px-3 py-1.5">
                        {o.applicationId ? (
                          <Link href={"/applications?id=" + o.applicationId} className="text-[var(--text)] hover:text-[var(--gold)]">{o.company}</Link>
                        ) : (
                          <span className="text-[var(--text)]">{o.company}</span>
                        )}
                        <p className="text-[11px] text-[var(--muted)]">{o.role || appOf(o.applicationId)?.jobTitle || "—"}</p>
                      </td>
                      <td className="num px-3 py-1.5 text-[var(--text)]">{fmtMoneyCell(o.baseSalary, o.hourlyRate)}</td>
                      <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{o.bonus != null ? "$" + o.bonus.toLocaleString("en-US") : "—"}</td>
                      <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{o.signingBonus != null ? "$" + o.signingBonus.toLocaleString("en-US") : "—"}</td>
                      <td className="num px-3 py-1.5 text-[var(--gold)]">{totalComp(o)}</td>
                      <td className="num px-3 py-1.5">
                        {dl ? (
                          <span className={expiredSoon ? "text-[var(--negative)]" : "text-[var(--text-secondary)]"}>{fmtDate(dl)}</span>
                        ) : <span className="text-[var(--muted)]">—</span>}
                      </td>
                      <td className="px-3 py-1.5">
                        <span className="inline-flex items-center gap-1.5 text-[11px]">
                          <span aria-hidden="true" className="inline-block size-[7px] rounded-full" style={{ background: statusColorOf(o.status) }} />
                          <span className="text-[var(--text-secondary)]">{OFFER_STATUSES.find((s) => s.value === o.status)?.label ?? o.status}</span>
                        </span>
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="checkbox"
                          checked={compareIds.includes(o.id)}
                          onChange={() => toggleCompare(o.id)}
                          aria-label={"Compare " + o.company}
                          className="size-[13px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)]"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {o.status === "pending" ? (
                            <>
                              <Button size="xs" variant="ghost" onClick={() => void setStatus(o, "accepted")}>Accept</Button>
                              <Button size="xs" variant="ghost" onClick={() => void setStatus(o, "declined")}>Decline</Button>
                            </>
                          ) : null}
                          <Button size="xs" variant="ghost" onClick={() => { setEditInit(o); setModalOpen(true); }}>Edit</Button>
                          <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(o.id)}>Delete</Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      ) : (
        /* -------- Compare view -------- */
        compareOffers.length === 0 ? (
          <EmptyState
            title="Select offers to compare."
            body="Check the Compare box on up to three offers in the list, then switch to Compare. Facts side by side — no scoring, no advice."
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {compareOffers.map((o) => (
              <Panel key={o.id} title={o.company} actions={
                <span className="inline-flex items-center gap-1.5 text-[11px]">
                  <span aria-hidden="true" className="inline-block size-[7px] rounded-full" style={{ background: statusColorOf(o.status) }} />
                  <span className="text-[var(--text-secondary)]">{OFFER_STATUSES.find((s) => s.value === o.status)?.label ?? o.status}</span>
                </span>
              }>
                <table className="w-full text-[12.5px]">
                  <tbody>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Role</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{textOrDash(o.role)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Base</th><td className="num px-3 py-1.5 text-[var(--text)]">{fmtMoneyCell(o.baseSalary, o.hourlyRate)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Bonus</th><td className="num px-3 py-1.5 text-[var(--text-secondary)]">{o.bonus != null ? "$" + o.bonus.toLocaleString("en-US") : "—"}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Signing bonus</th><td className="num px-3 py-1.5 text-[var(--text-secondary)]">{o.signingBonus != null ? "$" + o.signingBonus.toLocaleString("en-US") : "—"}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Total (yr 1)</th><td className="num px-3 py-1.5 text-[var(--gold)]">{totalComp(o)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Commission</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{textOrDash(o.commission)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Equity</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{textOrDash(o.equity)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Vacation</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{textOrDash(o.vacation)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Benefits</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{textOrDash(o.benefits)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Remote policy</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{textOrDash(o.remotePolicy)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Start date</th><td className="num px-3 py-1.5 text-[var(--text-secondary)]">{o.startDate ? fmtDate(o.startDate) : "—"}</td></tr>
                    <tr><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Deadline</th><td className="num px-3 py-1.5 text-[var(--text-secondary)]">{o.deadline ? fmtDate(o.deadline) : "—"}</td></tr>
                  </tbody>
                </table>
                {o.notes ? <p className="border-t border-[var(--border)] px-3 py-2 text-[12px] leading-relaxed text-[var(--text-secondary)]">{o.notes}</p> : null}
              </Panel>
            ))}
          </div>
        )
      )}

      <OfferModal
        key={editInit?.id ?? "new"}
        open={modalOpen}
        initial={editInit}
        apps={apps ?? []}
        onClose={() => { setModalOpen(false); setEditInit(null); if (sp.get("new")) router.replace("/offers"); }}
        onSave={saveOffer}
      />

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete offer"
        body="Delete this offer? This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => { if (confirmDeleteId) void deleteOffer(confirmDeleteId); }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

/* ============================ Modal ============================ */

type OfferDraft = Omit<Offer, "userId" | "createdAt">;

function blankOffer(): OfferDraft {
  return {
    id: newId("off"),
    applicationId: "",
    company: "",
    role: "",
    baseSalary: null,
    hourlyRate: null,
    bonus: null,
    signingBonus: null,
    commission: "",
    equity: "",
    vacation: "",
    benefits: "",
    remotePolicy: "",
    startDate: "",
    deadline: "",
    notes: "",
    status: "pending",
  };
}

function OfferModal({ open, initial, apps, onClose, onSave }: {
  open: boolean;
  initial: Offer | null;
  apps: Application[];
  onClose: () => void;
  onSave: (d: OfferDraft) => void | Promise<void>;
}) {
  const [d, setD] = useState<OfferDraft>(() => (initial ? { ...initial } : blankOffer()));
  const [err, setErr] = useState("");
  const set = <K extends keyof OfferDraft>(k: K, v: OfferDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  function submit() {
    if (!d.company.trim()) { setErr("Company is required."); return; }
    setErr("");
    onSave({ ...d, company: d.company.trim() });
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit offer" : "Add offer"} wide>
      <div className="space-y-4">
        {err ? <p role="alert" className="rounded-[3px] border border-[var(--negative)] px-2 py-1 text-[12px] text-[var(--negative)]">{err}</p> : null}
        <section className="space-y-3">
          <p className="eyebrow">Offer</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Application">
              <Select value={d.applicationId} onChange={(e) => {
                const app = apps.find((a) => a.id === e.target.value);
                setD((p) => ({ ...p, applicationId: e.target.value, company: p.company || app?.companyName || "", role: p.role || app?.jobTitle || "" }));
              }} aria-label="Linked application">
                <option value="">None — standalone</option>
                {apps.filter((a) => !a.archived).map((a) => <option key={a.id} value={a.id}>{a.companyName} — {a.jobTitle}</option>)}
              </Select>
            </Field>
            <Field label="Status">
              <Select value={d.status} onChange={(e) => set("status", e.target.value as Offer["status"])} aria-label="Offer status">
                {OFFER_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            </Field>
            <Field label="Company">
              <Input value={d.company} onChange={(e) => set("company", e.target.value)} placeholder="Spotify" aria-label="Offer company" />
            </Field>
            <Field label="Role">
              <Input value={d.role} onChange={(e) => set("role", e.target.value)} placeholder="Backend Engineering Intern" aria-label="Offer role" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Compensation</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Base salary (annual)">
              <Input type="number" value={d.baseSalary ?? ""} onChange={(e) => set("baseSalary", e.target.value === "" ? null : Number(e.target.value))} placeholder="85000" aria-label="Base salary" />
            </Field>
            <Field label="Hourly rate">
              <Input type="number" value={d.hourlyRate ?? ""} onChange={(e) => set("hourlyRate", e.target.value === "" ? null : Number(e.target.value))} placeholder="40.87" aria-label="Hourly rate" />
            </Field>
            <Field label="Annual bonus">
              <Input type="number" value={d.bonus ?? ""} onChange={(e) => set("bonus", e.target.value === "" ? null : Number(e.target.value))} placeholder="5000" aria-label="Annual bonus" />
            </Field>
            <Field label="Signing bonus">
              <Input type="number" value={d.signingBonus ?? ""} onChange={(e) => set("signingBonus", e.target.value === "" ? null : Number(e.target.value))} placeholder="3000" aria-label="Signing bonus" />
            </Field>
            <Field label="Commission">
              <Input value={d.commission} onChange={(e) => set("commission", e.target.value)} placeholder="N/A" aria-label="Commission" />
            </Field>
            <Field label="Equity">
              <Input value={d.equity} onChange={(e) => set("equity", e.target.value)} placeholder="RSUs / options / N/A" aria-label="Equity" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Terms</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Vacation">
              <Input value={d.vacation} onChange={(e) => set("vacation", e.target.value)} placeholder="Unlimited PTO / 15 days" aria-label="Vacation" />
            </Field>
            <Field label="Remote policy">
              <Input value={d.remotePolicy} onChange={(e) => set("remotePolicy", e.target.value)} placeholder="Hybrid — 3 days in office" aria-label="Remote policy" />
            </Field>
            <Field label="Benefits">
              <Input value={d.benefits} onChange={(e) => set("benefits", e.target.value)} placeholder="Health, dental, 401k…" aria-label="Benefits" />
            </Field>
            <Field label="Start date">
              <Input type="date" value={d.startDate.slice(0, 10)} onChange={(e) => set("startDate", e.target.value ? new Date(e.target.value).toISOString() : "")} aria-label="Start date" />
            </Field>
            <Field label="Deadline">
              <Input type="date" value={d.deadline.slice(0, 10)} onChange={(e) => set("deadline", e.target.value ? new Date(e.target.value).toISOString() : "")} aria-label="Offer deadline" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Notes</p>
          <Field label="Notes">
            <Textarea rows={3} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Anything factual worth recording about this offer…" aria-label="Offer notes" />
          </Field>
        </section>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>{initial ? "Save changes" : "Add offer"}</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============================ Helpers ============================ */

function fmtMoneyCell(base: number | null, hourly: number | null): string {
  if (base != null) return "$" + base.toLocaleString("en-US");
  if (hourly != null) return "$" + hourly.toFixed(2) + "/hr";
  return "—";
}

function totalComp(o: Pick<Offer, "baseSalary" | "bonus" | "signingBonus" | "hourlyRate">): string {
  const base = o.baseSalary ?? 0;
  const bonus = o.bonus ?? 0;
  const signing = o.signingBonus ?? 0;
  const total = base + bonus + signing;
  if (total === 0) return o.hourlyRate != null ? "$" + o.hourlyRate.toFixed(2) + "/hr" : "—";
  return "$" + total.toLocaleString("en-US");
}

function statusColorOf(s: string): string {
  switch (s) {
    case "accepted": return "var(--positive)";
    case "declined":
    case "expired": return "var(--negative)";
    default: return "var(--gold)";
  }
}
