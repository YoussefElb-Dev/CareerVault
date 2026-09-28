"use client";

/* Settings - account, notifications, appearance, density, import/export,
   keyboard shortcuts, danger zone. Everything persists in IndexedDB. */

import { useEffect, useRef, useState } from "react";
import { useAppShell } from "@/components/shell/AppShell";
import { db } from "@/lib/db";
import { resetPassword, exportAll, newId } from "@/lib/auth";
import {
  Button, Input, Select, Field, Checkbox, ConfirmDialog, SkeletonRows, Tabs,
} from "@/components/ui/primitives";
import { PageHeader, Panel } from "@/components/ui/page-bits";
import { downloadFile, todayISO, toCSV } from "@/lib/utils";
import type { Application, Contact, Interview } from "@/lib/types";

export default function SettingsPage() {
  const { userId, user, ready, theme, setTheme, toast, signOutAndRedirect } = useAppShell();
  const [tab, setTab] = useState("account");

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [pwMsg, setPwMsg] = useState("");

  const [confirmWipe, setConfirmWipe] = useState(false);
  const [confirmDeleteAllApps, setConfirmDeleteAllApps] = useState(false);

  const csvInputRef = useRef<HTMLInputElement>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const [importPreview, setImportPreview] = useState<{ headers: string[]; rows: Record<string, string>[]; mapTo: Record<string, string> } | null>(null);
  const [importTarget, setImportTarget] = useState<"applications" | "contacts" | "interviews">("applications");
  const [importing, setImporting] = useState(false);

  if (!ready || !user) {
    return (
      <div className="p-4 md:p-6">
        <PageHeader title="Settings" />
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={8} /></div>
      </div>
    );
  }

  async function changePassword() {
    setPwMsg("");
    try {
      if (newPw.length < 8) throw new Error("New password must be at least 8 characters.");
      await resetPassword(user!.email, currentPw, newPw);
      setCurrentPw(""); setNewPw("");
      setPwMsg("Password updated.");
      toast("Password updated", "success");
    } catch (e) {
      setPwMsg(e instanceof Error ? e.message : "Could not update password.");
    }
  }

  /* ---------- Settings row helpers (settings keyed by userId) ---------- */
  async function patchSettings(patch: Record<string, unknown>) {
    if (!userId) return;
    const s = await db.settings.get(userId);
    if (s) await db.settings.update(userId, patch);
    else await db.settings.add({ userId, theme: "dark", notifyInterviews: true, notifyFollowUps: true, notifyDeadlines: true, notifyOffers: true, notifyEvents: false, density: "compact", ...patch });
  }

  /* ---------- Export ---------- */
  async function exportJSON() {
    if (!userId) return;
    const data = await exportAll(userId);
    downloadFile("careervault-backup-" + todayISO() + ".json", JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), data }, null, 2), "application/json");
    toast("Backup exported", "success");
  }

  function exportTableCSV() {
    void (async () => {
      if (!userId) return;
      const map: Record<string, Record<string, unknown>[]> = {
        applications: (await db.applications.where("userId").equals(userId).toArray()) as unknown as Record<string, unknown>[],
        contacts: (await db.contacts.where("userId").equals(userId).toArray()) as unknown as Record<string, unknown>[],
        interviews: (await db.interviews.where("userId").equals(userId).toArray()) as unknown as Record<string, unknown>[],
        offers: (await db.offers.where("userId").equals(userId).toArray()) as unknown as Record<string, unknown>[],
      };
      const rows = map[importTarget] ?? [];
      if (rows.length === 0) { toast("Nothing to export in " + importTarget, "info"); return; }
      downloadFile(importTarget + "-" + todayISO() + ".csv", toCSV(rows), "text/csv");
      toast("Exported " + rows.length + " row(s)", "success");
    })();
  }

  /* ---------- CSV import with column mapping + preview ---------- */
  function parseCSV(text: string): { headers: string[]; rows: Record<string, string>[] } {
    const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length === 0) return { headers: [], rows: [] };
    const splitLine = (line: string) => {
      const out: string[] = [];
      let cur = "";
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQuotes && line[i + 1] === '"') { cur += '"'; i++; }
          else inQuotes = !inQuotes;
        } else if (ch === "," && !inQuotes) {
          out.push(cur); cur = "";
        } else cur += ch;
      }
      out.push(cur);
      return out;
    };
    const headers = splitLine(lines[0]);
    const rows = lines.slice(1).map((l) => {
      const cells = splitLine(l);
      const row: Record<string, string> = {};
      headers.forEach((h, i) => { row[h] = cells[i] ?? ""; });
      return row;
    });
    return { headers, rows };
  }

  function handleCSVFile(file: File) {
    void file.text().then((text) => {
      const { headers, rows } = parseCSV(text);
      if (headers.length === 0 || rows.length === 0) { toast("Could not read any rows from this CSV", "error"); return; }
      const auto = autoMap(headers, importTarget);
      setImportPreview({ headers, rows, mapTo: auto });
    });
  }

  function autoMap(headers: string[], target: string): Record<string, string> {
    const lower = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "");
    const map: Record<string, string> = {};
    for (const h of headers) {
      const l = lower(h);
      if (target === "applications") {
        if (l === "company" || l === "companyname") map[h] = "companyName";
        else if (l === "role" || l === "title" || l === "jobtitle" || l === "position") map[h] = "jobTitle";
        else if (l === "status") map[h] = "status";
        else if (l === "location") map[h] = "location";
        else if (l === "applied" || l === "applieddate" || l === "dateapplied") map[h] = "appliedDate";
        else if (l === "source") map[h] = "source";
        else if (l === "notes") map[h] = "notes";
        else if (l === "priority") map[h] = "priority";
        else if (l === "salarymin" || l === "salaryminimum") map[h] = "salaryMin";
        else if (l === "salarymax" || l === "salarymaximum") map[h] = "salaryMax";
        else if (l === "remote" || l === "remotetype") map[h] = "remoteType";
        else if (l === "employmenttype" || l === "type") map[h] = "employmentType";
        else if (l === "url" || l === "joburl" || l === "link") map[h] = "jobUrl";
        else map[h] = "";
      } else if (target === "contacts") {
        if (l === "name" || l === "contactname") map[h] = "name";
        else if (l === "company") map[h] = "company";
        else if (l === "role" || l === "title" || l === "jobtitle") map[h] = "role";
        else if (l === "email") map[h] = "email";
        else if (l === "phone") map[h] = "phone";
        else if (l === "linkedin") map[h] = "linkedin";
        else if (l === "notes") map[h] = "notes";
        else map[h] = "";
      } else {
        if (l === "company") map[h] = "company";
        else if (l === "role" || l === "jobtitle" || l === "title") map[h] = "jobTitle";
        else if (l === "type" || l === "interviewtype") map[h] = "type";
        else if (l === "date") map[h] = "date";
        else if (l === "time") map[h] = "time";
        else if (l === "interviewer") map[h] = "interviewer";
        else if (l === "notes") map[h] = "notes";
        else map[h] = "";
      }
    }
    return map;
  }

  const FIELD_OPTIONS: Record<string, { value: string; label: string }[]> = {
    applications: [
      { value: "companyName", label: "Company name" }, { value: "jobTitle", label: "Job title" },
      { value: "status", label: "Status" }, { value: "location", label: "Location" },
      { value: "appliedDate", label: "Applied date" }, { value: "source", label: "Source" },
      { value: "notes", label: "Notes" }, { value: "priority", label: "Priority" },
      { value: "salaryMin", label: "Salary min" }, { value: "salaryMax", label: "Salary max" },
      { value: "remoteType", label: "Remote type" }, { value: "employmentType", label: "Employment type" },
      { value: "jobUrl", label: "Job URL" }, { value: "contactName", label: "Recruiter name" },
    ],
    contacts: [
      { value: "name", label: "Name" }, { value: "company", label: "Company" },
      { value: "role", label: "Role" }, { value: "email", label: "Email" },
      { value: "phone", label: "Phone" }, { value: "linkedin", label: "LinkedIn" },
      { value: "notes", label: "Notes" },
    ],
    interviews: [
      { value: "company", label: "Company" }, { value: "jobTitle", label: "Job title" },
      { value: "type", label: "Type" }, { value: "date", label: "Date" },
      { value: "time", label: "Time" }, { value: "interviewer", label: "Interviewer" },
      { value: "notes", label: "Notes" },
    ],
  };

  async function runImport() {
    if (!importPreview || !userId) return;
    setImporting(true);
    try {
      let added = 0;
      if (importTarget === "applications") {
        for (const row of importPreview.rows) {
          const app = recordFromMap(row, importPreview.mapTo, blankApplication());
          if (!app.companyName && !app.jobTitle) continue;
          const now = new Date().toISOString();
          await db.applications.add({ ...app, id: newId("app"), userId, createdAt: now, updatedAt: now } as unknown as Application);
          added++;
        }
      } else if (importTarget === "contacts") {
        for (const row of importPreview.rows) {
          const c = recordFromMap(row, importPreview.mapTo, blankContact());
          if (!c.name) continue;
          await db.contacts.add({ ...c, id: newId("con"), userId } as unknown as Contact);
          added++;
        }
      } else {
        for (const row of importPreview.rows) {
          const i = recordFromMap(row, importPreview.mapTo, blankInterview());
          if (!i.company && !i.date) continue;
          await db.interviews.add({ ...i, id: newId("int"), userId } as unknown as Interview);
          added++;
        }
      }
      setImportPreview(null);
      if (csvInputRef.current) csvInputRef.current.value = "";
      toast("Imported " + added + " row(s)", "success");
    } finally {
      setImporting(false);
    }
  }

  async function importJSONFile(file: File) {
    if (!userId) return;
    try {
      const parsed = JSON.parse(await file.text()) as { version?: number; data?: Record<string, unknown[]> };
      const data = parsed.data;
      if (!data || typeof data !== "object") throw new Error("Not a CareerVault backup file.");
      let count = 0;
      const tableMap: Record<string, keyof typeof db> = {
        profiles: "profiles", education: "education", experiences: "experiences",
        skills: "skills", certifications: "certifications", links: "links",
        applications: "applications", activities: "activities", interviews: "interviews",
        contacts: "contacts", offers: "offers", tasks: "tasks", documents: "documents",
        events: "events", savedViews: "savedViews", tags: "tags",
      };
      for (const [key, rows] of Object.entries(data)) {
        const table = tableMap[key];
        if (!table || !Array.isArray(rows)) continue;
        for (const row of rows) {
          const r = row as Record<string, unknown>;
          if (r.userId && r.userId !== userId) continue; // only own rows
          count++;
          const store = (db as unknown as Record<string, { add(v: unknown): Promise<unknown> }>)[table];
          await store.add({ ...r, userId } as never);
        }
      }
      toast("Restored " + count + " record(s)", "success");
    } catch (e) {
      toast(e instanceof Error ? e.message : "Import failed", "error");
    }
  }

  async function wipeEverything() {
    if (!userId) return;
    const tables = ["activities", "applications", "calendar", "certifications", "contacts", "documents", "education", "events", "experiences", "interviews", "links", "offers", "profileItems", "savedViews", "skills", "tags", "tasks"] as const;
    for (const t of tables) {
      const table = (db as unknown as Record<string, { where(k: string): { equals(v: string): { delete(): Promise<unknown> } } }>)[t];
      await table.where("userId").equals(userId).delete();
    }
    setConfirmWipe(false);
    toast("All workspace data deleted", "success");
  }

  async function deleteAllApplications() {
    if (!userId) return;
    await db.applications.where("userId").equals(userId).delete();
    setConfirmDeleteAllApps(false);
    toast("All applications deleted", "success");
  }

  return (
    <div className="p-4 md:p-6">
      <PageHeader title="Settings" sub="Account, appearance, data, and the danger zone." />
      <div className="mb-4">
        <Tabs
          tabs={[
            { id: "account", label: "Account" },
            { id: "appearance", label: "Appearance" },
            { id: "notifications", label: "Notifications" },
            { id: "data", label: "Import / Export" },
            { id: "shortcuts", label: "Shortcuts" },
            { id: "danger", label: "Danger zone" },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {tab === "account" && (
        <div className="space-y-4" id="account">
          <Panel title="Account">
            <div className="space-y-3 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Email (account key)">
                  <Input value={user.email} disabled aria-label="Account email" />
                </Field>
                <Field label="Display name">
                  <Input defaultValue={user.displayName} onBlur={(e) => {
                    const v = e.target.value.trim();
                    if (v && v !== user.displayName) void db.users.update(user.id, { displayName: v }).then(() => toast("Display name updated", "success"));
                  }} aria-label="Display name" />
                </Field>
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--muted)]">
                Accounts live only in this browser. There is no server and no recovery email — export a backup from Import / Export regularly.
              </p>
            </div>
          </Panel>
          <Panel title="Change password">
            <div className="space-y-3 p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Current password">
                  <Input type="password" value={currentPw} onChange={(e) => setCurrentPw(e.target.value)} autoComplete="current-password" aria-label="Current password" />
                </Field>
                <Field label="New password" hint="At least 8 characters">
                  <Input type="password" value={newPw} onChange={(e) => setNewPw(e.target.value)} autoComplete="new-password" aria-label="New password" />
                </Field>
              </div>
              {pwMsg ? <p role="status" className="text-[12px] text-[var(--text-secondary)]">{pwMsg}</p> : null}
              <div className="flex justify-end">
                <Button variant="primary" onClick={() => void changePassword()} disabled={!currentPw || !newPw}>Update password</Button>
              </div>
            </div>
          </Panel>
          <Panel title="Session">
            <div className="flex items-center justify-between gap-3 p-4">
              <p className="text-[12px] text-[var(--text-secondary)]">Sign out of this browser session.</p>
              <Button onClick={() => void signOutAndRedirect()}>Sign out</Button>
            </div>
          </Panel>
        </div>
      )}

      {tab === "appearance" && (
        <Panel title="Appearance">
          <div className="space-y-4 p-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Theme">
                <Select value={theme} onChange={(e) => { setTheme(e.target.value as "dark" | "light" | "system"); void patchSettings({ theme: e.target.value }); }} aria-label="Theme">
                  <option value="dark">Dark (flagship)</option>
                  <option value="light">Light</option>
                  <option value="system">Follow system</option>
                </Select>
              </Field>
              <Field label="Density" hint="Applies on next load">
                <Select defaultValue="compact" onChange={(e) => void patchSettings({ density: e.target.value })} aria-label="Density">
                  <option value="compact">Compact (terminal)</option>
                  <option value="comfortable">Comfortable</option>
                </Select>
              </Field>
            </div>
            <p className="text-[11px] leading-relaxed text-[var(--muted)]">
              Dark is the flagship surface. Light and system themes adjust colors only — density, borders, and typography stay terminal-grade.
            </p>
          </div>
        </Panel>
      )}

      {tab === "notifications" && (
        <Panel title="Notifications">
          <div className="p-4">
            <NotifToggles onPatch={patchSettings} userId={userId ?? ""} />
          </div>
        </Panel>
      )}

      {tab === "data" && (
        <div className="space-y-4" id="import-export">
          <Panel title="Export">
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" onClick={() => void exportJSON()}>Download full backup (JSON)</Button>
                <Select className="h-7 w-40" value={importTarget} onChange={(e) => setImportTarget(e.target.value as typeof importTarget)} aria-label="CSV export target">
                  <option value="applications">Applications CSV</option>
                  <option value="contacts">Contacts CSV</option>
                  <option value="interviews">Interviews CSV</option>
                  <option value="offers">Offers CSV</option>
                </Select>
                <Button size="sm" onClick={exportTableCSV}>Export CSV</Button>
              </div>
              <p className="text-[11px] leading-relaxed text-[var(--muted)]">
                The JSON backup contains everything (profile, applications, activities, contacts, offers, tasks, calendar). CSV exports contain the fields shown in each table.
              </p>
            </div>
          </Panel>

          <Panel title="Import">
            <div className="space-y-3 p-4">
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs text-[var(--text)] hover:bg-[var(--hover)]">
                  Choose CSV…
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) handleCSVFile(f); }}
                  />
                </label>
                <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs text-[var(--text)] hover:bg-[var(--hover)]">
                  Restore JSON backup…
                  <input
                    ref={jsonInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) void importJSONFile(f); }}
                  />
                </label>
              </div>

              {importPreview && (
                <div className="space-y-3 border border-[var(--border)] bg-[var(--bg-secondary)] p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[12px] text-[var(--text)]">Preview — {importPreview.rows.length} row(s) as {importTarget}</p>
                    <Select className="h-7 w-40" value={importTarget} onChange={(e) => {
                      setImportTarget(e.target.value as typeof importTarget);
                      setImportPreview({ ...importPreview, mapTo: autoMap(importPreview.headers, e.target.value) });
                    }} aria-label="Import target">
                      <option value="applications">Applications</option>
                      <option value="contacts">Contacts</option>
                      <option value="interviews">Interviews</option>
                    </Select>
                  </div>
                  <div className="max-h-44 overflow-auto border border-[var(--border)]">
                    <table className="w-full text-[11px]">
                      <thead>
                        <tr className="border-b border-[var(--border)] bg-[var(--card)]">
                          {importPreview.headers.slice(0, 6).map((h) => (
                            <th key={h} scope="col" className="px-2 py-1 text-left font-medium text-[var(--muted)]">{h}</th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {importPreview.rows.slice(0, 4).map((r, i) => (
                          <tr key={i} className="border-b border-[var(--border)] last:border-0">
                            {importPreview.headers.slice(0, 6).map((h) => (
                              <td key={h} className="max-w-[140px] truncate px-2 py-1 text-[var(--text-secondary)]">{r[h]}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="space-y-1.5">
                    <p className="eyebrow">Column mapping</p>
                    {importPreview.headers.map((h) => (
                      <div key={h} className="flex flex-wrap items-center gap-2">
                        <span className="w-32 truncate text-[11.5px] text-[var(--text-secondary)]">{h}</span>
                        <span className="text-[10px] text-[var(--muted)]">→</span>
                        <Select
                          className="h-6 w-44 text-[11px]"
                          value={importPreview.mapTo[h] ?? ""}
                          onChange={(e) => setImportPreview({ ...importPreview, mapTo: { ...importPreview.mapTo, [h]: e.target.value } })}
                          aria-label={"Map column " + h}
                        >
                          <option value="">Skip</option>
                          {FIELD_OPTIONS[importTarget].map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
                        </Select>
                      </div>
                    ))}
                  </div>
                  <div className="flex items-center justify-end gap-2">
                    <Button size="sm" variant="ghost" onClick={() => { setImportPreview(null); if (csvInputRef.current) csvInputRef.current.value = ""; }}>Cancel</Button>
                    <Button size="sm" variant="primary" onClick={() => void runImport()} disabled={importing}>{importing ? "Importing…" : "Import " + importPreview.rows.length + " row(s)"}</Button>
                  </div>
                </div>
              )}
            </div>
          </Panel>
        </div>
      )}

      {tab === "shortcuts" && (
        <Panel title="Keyboard shortcuts">
          <table className="w-full text-[12.5px]">
            <tbody>
              {[
                ["Ctrl / Cmd + K", "Open the command palette (search + go)"],
                ["Esc", "Close overlays (palette, dialogs, menus)"],
                ["Tab / Shift+Tab", "Move between controls"],
                ["Enter", "Activate focused button or link"],
              ].map(([k, d]) => (
                <tr key={k} className="border-b border-[var(--border)] last:border-0">
                  <th scope="row" className="px-3 py-2 text-left"><span className="kbd">{k}</span></th>
                  <td className="px-3 py-2 text-[var(--text-secondary)]">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      )}

      {tab === "danger" && (
        <div className="space-y-4" id="data">
          <Panel title="Danger zone">
            <div className="divide-y divide-[var(--border)]">
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-[12.5px] text-[var(--text)]">Delete all applications</p>
                  <p className="text-[11px] text-[var(--muted)]">Removes every application, but keeps contacts, interviews, and documents.</p>
                </div>
                <Button size="sm" variant="danger" onClick={() => setConfirmDeleteAllApps(true)}>Delete applications</Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-[12.5px] text-[var(--text)]">Wipe workspace data</p>
                  <p className="text-[11px] text-[var(--muted)]">Deletes every record in this browser: applications, contacts, interviews, offers, tasks, documents, calendar. Your account stays.</p>
                </div>
                <Button size="sm" variant="danger" onClick={() => setConfirmWipe(true)}>Wipe data</Button>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 p-4">
                <div>
                  <p className="text-[12.5px] text-[var(--text)]">Delete account</p>
                  <p className="text-[11px] text-[var(--muted)]">Deletes the account, its session, and all its data from this browser. Cannot be undone.</p>
                </div>
                <Button size="sm" variant="danger" onClick={() => setConfirmWipe(true)}>Delete everything</Button>
              </div>
            </div>
          </Panel>
        </div>
      )}

      <ConfirmDialog
        open={confirmWipe}
        title="Wipe workspace data"
        body="Delete every application, contact, interview, offer, task, document, and event in this browser? Your account will remain. This cannot be undone."
        confirmLabel="Wipe data"
        onConfirm={() => void wipeEverything()}
        onCancel={() => setConfirmWipe(false)}
      />
      <ConfirmDialog
        open={confirmDeleteAllApps}
        title="Delete all applications"
        body="Delete every application record? Contacts, interviews, and documents are kept. This cannot be undone."
        confirmLabel="Delete applications"
        onConfirm={() => void deleteAllApplications()}
        onCancel={() => setConfirmDeleteAllApps(false)}
      />
    </div>
  );
}

/* ============================ Notification toggles ============================ */

function NotifToggles({ onPatch, userId }: { onPatch: (p: Record<string, unknown>) => Promise<void>; userId: string }) {
  const [s, setS] = useState<{
    notifyInterviews: boolean; notifyFollowUps: boolean; notifyDeadlines: boolean;
    notifyOffers: boolean; notifyEvents: boolean;
  } | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const row = await db.settings.get(userId);
      if (!alive) return;
      setS({
        notifyInterviews: row?.notifyInterviews ?? true,
        notifyFollowUps: row?.notifyFollowUps ?? true,
        notifyDeadlines: row?.notifyDeadlines ?? true,
        notifyOffers: row?.notifyOffers ?? true,
        notifyEvents: row?.notifyEvents ?? false,
      });
    })();
    return () => { alive = false; };
  }, [userId]);

  if (!s) return <p className="px-3 py-4 text-[12px] text-[var(--muted)]">Loading…</p>;

  const rows: [keyof NonNullable<typeof s>, string, string][] = [
    ["notifyInterviews", "Interview reminders", "Surfaces interviews happening today or tomorrow."],
    ["notifyFollowUps", "Follow-up reminders", "Surfaces follow-ups that are due or overdue."],
    ["notifyDeadlines", "Deadlines", "Surfaces offer and application deadlines."],
    ["notifyOffers", "Offer updates", "Surfaces new and pending offers."],
    ["notifyEvents", "Calendar events", "Also surface custom calendar events."],
  ];

  return (
    <ul className="divide-y divide-[var(--border)]">
      {rows.map(([key, label, desc]) => (
        <li key={key} className="flex items-start justify-between gap-3 py-2.5 first:pt-0 last:pb-0">
          <div className="min-w-0">
            <p className="text-[12.5px] text-[var(--text)]">{label}</p>
            <p className="text-[11px] text-[var(--muted)]">{desc}</p>
          </div>
          <Checkbox
            checked={s[key]}
            onChange={(v) => { setS({ ...s, [key]: v }); void onPatch({ [key]: v }); }}
            label={""}
          />
        </li>
      ))}
    </ul>
  );
}

/* ============================ Import helpers ============================ */

function recordFromMap<T extends Record<string, unknown>>(row: Record<string, string>, mapTo: Record<string, string>, blank: T): T {
  const out = { ...blank } as Record<string, unknown>;
  for (const [col, field] of Object.entries(mapTo)) {
    if (!field) continue;
    const raw = row[col] ?? "";
    const current = out[field];
    if (typeof current === "number" || current === null) {
      if (raw.trim() === "") continue;
      const n = Number(raw.replace(/[$,]/g, ""));
      out[field] = Number.isFinite(n) ? n : null;
    } else if (typeof current === "boolean") {
      out[field] = raw.toLowerCase() === "true" || raw === "1";
    } else {
      out[field] = raw;
    }
  }
  return out as T;
}

function blankApplication(): Record<string, unknown> {
  return {
    companyName: "", companyWebsite: "", jobTitle: "", jobUrl: "", jobId: "",
    department: "", location: "", remoteType: "", employmentType: "",
    description: "", salaryMin: null, salaryMax: null, salaryType: "",
    status: "applied", appliedDate: "", source: "", contactName: "", recruiterEmail: "",
    recruiterPhone: "", hiringManager: "", priority: "normal",
    resumeId: "", coverLetterId: "", notes: "", tags: [],
    nextAction: "", followUpDate: "", followUpStatus: "none",
    interviewDate: "", archived: false,
  };
}

function blankContact(): Record<string, unknown> {
  return {
    name: "", company: "", role: "", email: "", phone: "", linkedin: "",
    relationshipType: "", applicationIds: [], lastContacted: "", nextFollowUp: "", notes: "",
  };
}

function blankInterview(): Record<string, unknown> {
  return {
    applicationId: "", company: "", jobTitle: "", type: "phone-screen",
    date: "", time: "", duration: 30, location: "", meetingUrl: "",
    interviewer: "", interviewerRole: "", notes: "", prepChecklist: {},
    questionsToAsk: [], questionsAsked: [], postNotes: "", confidence: 3,
    followUpSent: false, nextStep: "", completed: false,
  };
}
