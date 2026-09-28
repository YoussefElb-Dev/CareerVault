"use client";

/* Contacts - CRM table, add/edit modal, application linking, follow-ups. */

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
  EmptyState, SkeletonRows,
} from "@/components/ui/primitives";
import { PageHeader, Panel, textOrDash } from "@/components/ui/page-bits";
import { RELATIONSHIP_TYPES } from "@/lib/constants";
import { fmtDateShort, todayISO, toCSV, downloadFile, initialsOf } from "@/lib/utils";
import type { Application, Contact, RelationshipType } from "@/lib/types";

export default function ContactsPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <ContactsRouter />
    </Suspense>
  );
}

function ContactsRouter() {
  const sp = useSearchParams();
  return <ContactsInner key={sp.toString()} />;
}

function ContactsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { userId, toast } = useAppShell();
  const contacts = useTable<Contact>("contacts", userId);
  const apps = useTable<Application>("applications", userId);
  const [search, setSearch] = useState("");
  const [relFilter, setRelFilter] = useState<string>("");
  const [modalOpen, setModalOpen] = useState(Boolean(sp.get("new")));
  const [editInit, setEditInit] = useState<Contact | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const ready = contacts !== undefined && apps !== undefined;

  const rows = useMemo(() => {
    let list = [...(contacts ?? [])];
    if (relFilter) list = list.filter((c) => c.relationshipType === relFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((c) =>
        c.name.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.role.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.notes.toLowerCase().includes(q));
    }
    return list.sort((a, b) => a.name.localeCompare(b.name));
  }, [contacts, relFilter, search]);

  function appOf(id: string): Application | undefined {
    return (apps ?? []).find((a) => a.id === id);
  }

  async function saveContact(d: ContactDraft) {
    if (!userId) return;
    const exists = await db.contacts.get(d.id);
    if (exists) {
      await db.contacts.update(d.id, { ...d });
      toast("Contact updated", "success");
    } else {
      await db.contacts.add({ ...d, userId });
      toast("Contact added", "success");
    }
    setModalOpen(false);
    setEditInit(null);
    if (sp.get("new")) router.replace("/contacts");
  }

  async function deleteContact(id: string) {
    await db.contacts.delete(id);
    setConfirmDeleteId(null);
    toast("Contact deleted", "success");
  }

  async function markContacted(c: Contact) {
    await db.contacts.update(c.id, { lastContacted: new Date().toISOString() });
    toast("Marked contacted today", "success");
  }

  function exportCSV() {
    const data = rows.map((c) => ({
      Name: c.name, Company: c.company, Role: c.role, Relationship: c.relationshipType,
      Email: c.email, Phone: c.phone, LinkedIn: c.linkedin,
      "Linked applications": c.applicationIds.join("; "),
      "Last contacted": c.lastContacted, "Next follow-up": c.nextFollowUp, Notes: c.notes,
    }));
    downloadFile("contacts-" + todayISO() + ".csv", toCSV(data), "text/csv");
    toast("Exported " + rows.length + " contact(s)", "success");
  }

  const followUpsDue = useMemo(() =>
    rows.filter((c) => c.nextFollowUp && c.nextFollowUp <= todayISO()).length,
    [rows]);

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Contacts"
        sub={(ready ? rows.length : 0) + " shown" + (followUpsDue ? " — " + followUpsDue + " follow-up(s) due" : "")}
        actions={
          <>
            <Button size="sm" onClick={exportCSV} disabled={!rows.length}>Export CSV</Button>
            <Button size="sm" variant="primary" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add contact</Button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search contacts"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, company, role, notes..."
          className="h-7 max-w-xs"
        />
        <Select className="h-7 w-44" value={relFilter} onChange={(e) => setRelFilter(e.target.value)} aria-label="Filter by relationship">
          <option value="">All relationships</option>
          {RELATIONSHIP_TYPES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </Select>
        {(relFilter || search) && (
          <Button size="sm" variant="ghost" onClick={() => { setRelFilter(""); setSearch(""); }}>Clear</Button>
        )}
      </div>

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={search || relFilter ? "No contacts match." : "No contacts yet."}
          body={search || relFilter
            ? "Try a different search or clear the relationship filter."
            : "Keep every recruiter, hiring manager, and referral in one place, linked to the applications they belong to."}
          action={<Button size="sm" onClick={() => { setModalOpen(true); setEditInit(null); }}>Add contact</Button>}
        />
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Name</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Company / role</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Relationship</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Reach</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Applications</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Last contacted</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Next follow-up</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => {
                  const due = c.nextFollowUp && c.nextFollowUp <= todayISO();
                  return (
                    <tr key={c.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--hover)]">
                      <td className="px-3 py-1.5">
                        <div className="flex items-center gap-2">
                          <span aria-hidden="true" className="num flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] text-[10px] text-[var(--gold)]">{initialsOf(c.name)}</span>
                          <span className="text-[var(--text)]">{c.name}</span>
                        </div>
                      </td>
                      <td className="px-3 py-1.5">
                        <p className="text-[var(--text-secondary)]">{textOrDash(c.company)}</p>
                        <p className="text-[11px] text-[var(--muted)]">{textOrDash(c.role)}</p>
                      </td>
                      <td className="px-3 py-1.5 text-[var(--text-secondary)]">{relLabel(c.relationshipType)}</td>
                      <td className="px-3 py-1.5">
                        <div className="space-y-0.5">
                          {c.email ? <a href={"mailto:" + c.email} className="block truncate text-[11.5px] text-[var(--info)] hover:underline max-w-[180px]">{c.email}</a> : null}
                          {c.phone ? <p className="num text-[11.5px] text-[var(--muted)]">{c.phone}</p> : null}
                          {c.linkedin ? <a href={c.linkedin} target="_blank" rel="noreferrer" className="block truncate text-[11.5px] text-[var(--info)] hover:underline max-w-[180px]">LinkedIn ↗</a> : null}
                          {!c.email && !c.phone && !c.linkedin ? <span className="text-[11px] text-[var(--muted)]">—</span> : null}
                        </div>
                      </td>
                      <td className="px-3 py-1.5">
                        {c.applicationIds.length === 0 ? (
                          <span className="text-[11px] text-[var(--muted)]">—</span>
                        ) : (
                          <div className="space-y-0.5">
                            {c.applicationIds.map((aid) => {
                              const a = appOf(aid);
                              return a ? (
                                <Link key={aid} href={"/applications?id=" + aid} className="block truncate text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--gold)] max-w-[160px]">{a.companyName}</Link>
                              ) : null;
                            })}
                          </div>
                        )}
                      </td>
                      <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{c.lastContacted ? fmtDateShort(c.lastContacted) : "—"}</td>
                      <td className="num px-3 py-1.5">
                        {c.nextFollowUp ? (
                          <span className={due ? "text-[var(--negative)]" : "text-[var(--text-secondary)]"}>{fmtDateShort(c.nextFollowUp)}</span>
                        ) : (
                          <span className="text-[var(--muted)]">—</span>
                        )}
                      </td>
                      <td className="px-3 py-1.5">
                        <div className="flex flex-wrap gap-1">
                          <Button size="xs" variant="ghost" onClick={() => void markContacted(c)}>Contacted</Button>
                          <Button size="xs" variant="ghost" onClick={() => { setEditInit(c); setModalOpen(true); }}>Edit</Button>
                          <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(c.id)}>Delete</Button>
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

      <ContactModal
        key={editInit?.id ?? "new"}
        open={modalOpen}
        initial={editInit}
        apps={apps ?? []}
        onClose={() => { setModalOpen(false); setEditInit(null); if (sp.get("new")) router.replace("/contacts"); }}
        onSave={saveContact}
      />

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete contact"
        body="Delete this contact? This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => { if (confirmDeleteId) void deleteContact(confirmDeleteId); }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

/* ============================ Modal ============================ */

type ContactDraft = Omit<Contact, "userId">;

function blankContact(): ContactDraft {
  return {
    id: newId("con"),
    name: "",
    company: "",
    role: "",
    email: "",
    phone: "",
    linkedin: "",
    relationshipType: "",
    applicationIds: [],
    lastContacted: "",
    nextFollowUp: "",
    notes: "",
  };
}

function ContactModal({ open, initial, apps, onClose, onSave }: {
  open: boolean;
  initial: Contact | null;
  apps: Application[];
  onClose: () => void;
  onSave: (d: ContactDraft) => void | Promise<void>;
}) {
  const [d, setD] = useState<ContactDraft>(() => (initial ? { ...initial } : blankContact()));
  const [err, setErr] = useState("");
  const set = <K extends keyof ContactDraft>(k: K, v: ContactDraft[K]) => setD((p) => ({ ...p, [k]: v }));

  function toggleApp(id: string) {
    setD((p) => ({
      ...p,
      applicationIds: p.applicationIds.includes(id)
        ? p.applicationIds.filter((x) => x !== id)
        : [...p.applicationIds, id],
    }));
  }

  function submit() {
    if (!d.name.trim()) { setErr("Name is required."); return; }
    setErr("");
    onSave({ ...d, name: d.name.trim() });
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit contact" : "Add contact"} wide>
      <div className="space-y-4">
        {err ? <p role="alert" className="rounded-[3px] border border-[var(--negative)] px-2 py-1 text-[12px] text-[var(--negative)]">{err}</p> : null}
        <section className="space-y-3">
          <p className="eyebrow">Person</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Name">
              <Input value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="Jane Smith" aria-label="Contact name" />
            </Field>
            <Field label="Relationship">
              <Select value={d.relationshipType} onChange={(e) => set("relationshipType", e.target.value as RelationshipType | "")} aria-label="Relationship type">
                <option value="">Select…</option>
                {RELATIONSHIP_TYPES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </Select>
            </Field>
            <Field label="Company">
              <Input value={d.company} onChange={(e) => set("company", e.target.value)} placeholder="Microsoft" aria-label="Contact company" />
            </Field>
            <Field label="Role / title">
              <Input value={d.role} onChange={(e) => set("role", e.target.value)} placeholder="Senior Engineer" aria-label="Contact role" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Reach</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Email">
              <Input type="email" value={d.email} onChange={(e) => set("email", e.target.value)} placeholder="jane@company.com" aria-label="Contact email" />
            </Field>
            <Field label="Phone">
              <Input type="tel" value={d.phone} onChange={(e) => set("phone", e.target.value)} placeholder="+1 555 0100" aria-label="Contact phone" />
            </Field>
            <Field label="LinkedIn URL">
              <Input value={d.linkedin} onChange={(e) => set("linkedin", e.target.value)} placeholder="https://linkedin.com/in/…" aria-label="LinkedIn URL" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Cadence</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Last contacted">
              <Input type="date" value={d.lastContacted.slice(0, 10)} onChange={(e) => set("lastContacted", e.target.value ? new Date(e.target.value).toISOString() : "")} aria-label="Last contacted date" />
            </Field>
            <Field label="Next follow-up">
              <Input type="date" value={d.nextFollowUp.slice(0, 10)} onChange={(e) => set("nextFollowUp", e.target.value ? new Date(e.target.value).toISOString() : "")} aria-label="Next follow-up date" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Linked applications</p>
          <div className="max-h-40 overflow-y-auto border border-[var(--border)] bg-[var(--bg-secondary)] p-2">
            {apps.filter((a) => !a.archived).length === 0 ? (
              <p className="px-1 py-1 text-[12px] text-[var(--muted)]">No applications yet.</p>
            ) : (
              apps.filter((a) => !a.archived).map((a) => (
                <label key={a.id} className="flex cursor-pointer items-center gap-2 px-1 py-1 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--hover)]">
                  <input
                    type="checkbox"
                    checked={d.applicationIds.includes(a.id)}
                    onChange={() => toggleApp(a.id)}
                    className="size-[13px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)]"
                  />
                  {a.companyName} — {a.jobTitle}
                </label>
              ))
            )}
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Notes</p>
          <Field label="Notes">
            <Textarea rows={3} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="How you met, what they care about, follow-up angles…" aria-label="Contact notes" />
          </Field>
        </section>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={submit}>{initial ? "Save changes" : "Add contact"}</Button>
        </div>
      </div>
    </Modal>
  );
}

function relLabel(t: string): string {
  return RELATIONSHIP_TYPES.find((x) => x.value === t)?.label ?? (t || "—");
}
