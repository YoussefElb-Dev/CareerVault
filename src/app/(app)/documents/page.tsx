"use client";

/* Documents - vault with upload (safe file restrictions), versions,
   rename, download, category filter, application linking. */

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { db } from "@/lib/db";
import { newId } from "@/lib/auth";
import {
  Button, Input, Select, Field, Modal, ConfirmDialog,
  EmptyState, SkeletonRows,
} from "@/components/ui/primitives";
import { PageHeader, Panel, textOrDash } from "@/components/ui/page-bits";
import { DOCUMENT_CATEGORIES } from "@/lib/constants";
import { fmtDateShort, sanitizeFilename } from "@/lib/utils";
import type { Application, Document } from "@/lib/types";

/* Safe file restrictions: documents only, bounded size. */
const ALLOWED_EXTENSIONS = [".pdf", ".doc", ".docx", ".txt", ".rtf", ".md", ".png", ".jpg", ".jpeg"];
const MAX_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export default function DocumentsPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <DocumentsRouter />
    </Suspense>
  );
}

function DocumentsRouter() {
  const sp = useSearchParams();
  return <DocumentsInner key={sp.toString()} />;
}

function DocumentsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { userId, toast } = useAppShell();
  const docs = useTable<Document>("documents", userId);
  const apps = useTable<Application>("applications", userId);
  const [category, setCategory] = useState(sp.get("category") ?? "");
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(Boolean(sp.get("upload")));
  const [renameDoc, setRenameDoc] = useState<Document | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const ready = docs !== undefined && apps !== undefined;

  const rows = useMemo(() => {
    let list = [...(docs ?? [])];
    if (category) list = list.filter((d) => d.category === category);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((d) =>
        d.filename.toLowerCase().includes(q) ||
        d.versionLabel.toLowerCase().includes(q));
    }
    return list.sort((a, b) => b.uploadDate.localeCompare(a.uploadDate));
  }, [docs, category, search]);

  function appLabel(id: string): string | undefined {
    const a = (apps ?? []).find((x) => x.id === id);
    return a ? a.companyName + " — " + a.jobTitle : undefined;
  }

  async function handleFiles(files: FileList | null) {
    if (!files || !userId) return;
    let added = 0;
    let rejected = "";
    for (const file of Array.from(files)) {
      const lower = file.name.toLowerCase();
      const extOk = ALLOWED_EXTENSIONS.some((ext) => lower.endsWith(ext));
      if (!extOk) { rejected = file.name + " (unsupported type)"; continue; }
      if (file.size > MAX_SIZE_BYTES) { rejected = file.name + " (over 10 MB)"; continue; }
      const guessed = guessCategory(file.name);
      await db.documents.add({
        id: newId("doc"),
        userId,
        filename: file.name,
        category: guessed,
        versionLabel: "v1",
        mimeType: file.type,
        size: file.size,
        uploadDate: new Date().toISOString(),
        lastUsed: "",
        applicationIds: [],
        blob: file,
      });
      added++;
    }
    if (fileRef.current) fileRef.current.value = "";
    setUploadOpen(false);
    if (added > 0) toast("Uploaded " + added + " document(s)", "success");
    if (rejected) toast("Skipped " + rejected, "error");
    if (sp.get("upload")) router.replace("/documents");
  }

  async function downloadDoc(d: Document) {
    if (!d.blob) { toast("File data missing for this record", "error"); return; }
    const url = URL.createObjectURL(d.blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = sanitizeFilename(d.filename);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  async function saveRename(d: Document, filename: string, versionLabel: string, category: Document["category"]) {
    await db.documents.update(d.id, { filename: filename.trim() || d.filename, versionLabel: versionLabel.trim() || d.versionLabel, category });
    setRenameDoc(null);
    toast("Document updated", "success");
  }

  async function markUsed(d: Document, appId: string) {
    if (!appId) {
      await db.documents.update(d.id, { applicationIds: [] });
      return;
    }
    const ids = d.applicationIds.includes(appId) ? d.applicationIds : [...d.applicationIds, appId];
    await db.documents.update(d.id, { applicationIds: ids, lastUsed: new Date().toISOString() });
    toast("Linked to application", "success");
  }

  async function deleteDoc(id: string) {
    await db.documents.delete(id);
    setConfirmDeleteId(null);
    toast("Document deleted", "success");
  }

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Documents"
        sub={(ready ? rows.length : 0) + " shown"}
        actions={
          <>
            <Button size="sm" onClick={() => setUploadOpen(true)}>Upload</Button>
            <label className="inline-flex h-7 cursor-pointer items-center gap-1.5 rounded-[4px] border border-transparent bg-[var(--gold)] px-2.5 text-xs font-medium text-[#080a0b] hover:bg-[var(--gold-bright)]">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
              Upload files
              <input
                ref={fileRef}
                type="file"
                multiple
                className="hidden"
                accept=".pdf,.doc,.docx,.txt,.rtf,.md,.png,.jpg,.jpeg"
                onChange={(e) => void handleFiles(e.target.files)}
              />
            </label>
          </>
        }
      />

      {/* Toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search documents"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search filename, version..."
          className="h-7 max-w-xs"
        />
        <Select className="h-7 w-44" value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Filter by category">
          <option value="">All categories</option>
          {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
        </Select>
        {(category || search) && (
          <Button size="sm" variant="ghost" onClick={() => { setCategory(""); setSearch(""); }}>Clear</Button>
        )}
      </div>

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={search || category ? "No documents match." : "The vault is empty."}
          body={search || category
            ? "Try a different search or clear the category filter."
            : "Upload resumes, cover letters, transcripts, and certificates. Files never leave this browser."}
          action={<Button size="sm" onClick={() => setUploadOpen(true)}>Upload document</Button>}
        />
      ) : (
        <Panel>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead>
                <tr className="border-b border-[var(--border)]">
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Filename</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Category</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Version</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Size</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Uploaded</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Last used</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Used in</th>
                  <th scope="col" className="px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--hover)]">
                    <td className="px-3 py-1.5">
                      <p className="truncate text-[var(--text)] max-w-[240px]">{d.filename}</p>
                    </td>
                    <td className="px-3 py-1.5 text-[var(--text-secondary)]">{catLabel(d.category)}</td>
                    <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{textOrDash(d.versionLabel)}</td>
                    <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{fmtSize(d.size)}</td>
                    <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{fmtDateShort(d.uploadDate)}</td>
                    <td className="num px-3 py-1.5 text-[var(--text-secondary)]">{d.lastUsed ? fmtDateShort(d.lastUsed) : "—"}</td>
                    <td className="px-3 py-1.5">
                      {d.applicationIds.length === 0 ? (
                        <span className="text-[11px] text-[var(--muted)]">—</span>
                      ) : (
                        <div className="space-y-0.5">
                          {d.applicationIds.map((aid) => appLabel(aid) ? (
                            <Link key={aid} href={"/applications?id=" + aid} className="block truncate text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--gold)] max-w-[160px]">{appLabel(aid)}</Link>
                          ) : null)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <div className="flex flex-wrap gap-1">
                        <Button size="xs" variant="ghost" onClick={() => void downloadDoc(d)} disabled={!d.blob}>Download</Button>
                        <Button size="xs" variant="ghost" onClick={() => setRenameDoc(d)}>Edit</Button>
                        <Button size="xs" variant="ghost" onClick={() => setConfirmDeleteId(d.id)}>Delete</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {/* Upload modal */}
      <Modal open={uploadOpen} onClose={() => { setUploadOpen(false); if (sp.get("upload")) router.replace("/documents"); }} title="Upload documents">
        <div className="space-y-3">
          <p className="text-[12px] leading-relaxed text-[var(--text-secondary)]">
            Files stay in this browser (IndexedDB). Allowed: PDF, DOC, DOCX, TXT, RTF, MD, PNG, JPG — up to 10 MB each.
          </p>
          <label className="flex cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-[var(--border-strong)] bg-[var(--bg-secondary)] px-4 py-8 text-center hover:border-[var(--gold)]">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-[var(--muted)]"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12" /></svg>
            <span className="text-[12.5px] text-[var(--text)]">Choose files to upload</span>
            <span className="text-[11px] text-[var(--muted)]">Click to browse</span>
            <input
              ref={fileRef}
              type="file"
              multiple
              className="hidden"
              accept=".pdf,.doc,.docx,.txt,.rtf,.md,.png,.jpg,.jpeg"
              onChange={(e) => void handleFiles(e.target.files)}
            />
          </label>
        </div>
      </Modal>

      {/* Rename / recategorize / link modal */}
      {renameDoc ? (
        <RenameModal
          key={renameDoc.id + renameDoc.filename}
          doc={renameDoc}
          apps={apps ?? []}
          onClose={() => setRenameDoc(null)}
          onSave={saveRename}
          onLink={markUsed}
        />
      ) : null}

      <ConfirmDialog
        open={confirmDeleteId !== null}
        title="Delete document"
        body="Delete this document and its stored file? This cannot be undone."
        confirmLabel="Delete"
        onConfirm={() => { if (confirmDeleteId) void deleteDoc(confirmDeleteId); }}
        onCancel={() => setConfirmDeleteId(null)}
      />
    </div>
  );
}

/* ============================ Rename modal ============================ */

function RenameModal({ doc, apps, onClose, onSave, onLink }: {
  doc: Document;
  apps: Application[];
  onClose: () => void;
  onSave: (d: Document, filename: string, versionLabel: string, category: Document["category"]) => void | Promise<void>;
  onLink: (d: Document, appId: string) => void | Promise<void>;
}) {
  const [filename, setFilename] = useState(doc.filename);
  const [version, setVersion] = useState(doc.versionLabel);
  const [cat, setCat] = useState<Document["category"]>(doc.category);

  function toggleApp(id: string) {
    const has = doc.applicationIds.includes(id);
    void onLink(doc, has ? "" : id);
  }

  return (
    <Modal open onClose={onClose} title="Edit document">
      <div className="space-y-4">
        <Field label="Filename">
          <Input value={filename} onChange={(e) => setFilename(e.target.value)} aria-label="Filename" />
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Version label">
            <Input value={version} onChange={(e) => setVersion(e.target.value)} placeholder="v2 — tailored" aria-label="Version label" />
          </Field>
          <Field label="Category">
            <Select value={cat} onChange={(e) => setCat(e.target.value as Document["category"])} aria-label="Category">
              {DOCUMENT_CATEGORIES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
          </Field>
        </div>
        <div>
          <p className="eyebrow mb-1.5">Used in applications</p>
          <div className="max-h-40 overflow-y-auto border border-[var(--border)] bg-[var(--bg-secondary)] p-2">
            {apps.filter((a) => !a.archived).length === 0 ? (
              <p className="px-1 py-1 text-[12px] text-[var(--muted)]">No applications yet.</p>
            ) : (
              apps.filter((a) => !a.archived).map((a) => {
                const checked = doc.applicationIds.includes(a.id);
                return (
                  <div key={a.id} className="flex items-center justify-between gap-2 px-1 py-1">
                    <label className="flex cursor-pointer items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleApp(a.id)}
                        className="size-[13px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)]"
                      />
                      {a.companyName} — {a.jobTitle}
                    </label>
                    {checked ? <span className="num text-[10px] text-[var(--muted)]">linked</span> : null}
                  </div>
                );
              })
            )}
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={() => void onSave(doc, filename, version, cat)}>Save</Button>
        </div>
      </div>
    </Modal>
  );
}

/* ============================ Helpers ============================ */

function guessCategory(filename: string): Document["category"] {
  const lower = filename.toLowerCase();
  if (lower.includes("resume") || lower.includes("cv")) return "resume";
  if (lower.includes("cover") || lower.includes("letter")) return "cover-letter";
  if (lower.includes("transcript")) return "transcript";
  if (lower.includes("cert") || lower.includes("license")) return "certificate";
  if (lower.includes("portfolio") || lower.includes("project")) return "portfolio";
  return "other";
}

function catLabel(c: string): string {
  return DOCUMENT_CATEGORIES.find((x) => x.value === c)?.label ?? c;
}

function fmtSize(bytes: number): string {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}
