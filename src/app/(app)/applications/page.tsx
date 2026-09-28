"use client";

/* Applications - table/board/timeline, filter builder, saved views,
   add/edit modal, detail workspace. */

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import {
  DndContext, DragOverlay, PointerSensor, closestCorners, useSensor, useSensors,
  useDraggable, useDroppable,
} from "@dnd-kit/core";
import type { DragEndEvent } from "@dnd-kit/core";
import { flexRender, type SortingState, type ColumnVisibilityState } from "@tanstack/react-table";
import { getCoreRowModel, getSortedRowModel, useLegacyTable, type LegacyColumnDef as ColumnDef } from "@tanstack/react-table/legacy";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { db } from "@/lib/db";
import { newId } from "@/lib/auth";
import {
  Button, Input, Textarea, Select, Field, StatusPill, PriorityFlag,
  EmptyState, SkeletonRows, Modal, ConfirmDialog, Checkbox, Tabs,
} from "@/components/ui/primitives";
import { PageHeader, Panel, ViewSwitcher } from "@/components/ui/page-bits";
import {
  STATUSES, PIPELINE_STAGES, PRIORITIES, SOURCES,
  EMPLOYMENT_TYPES, ACTIVITY_TYPES,
} from "@/lib/constants";
import {
  salaryRange, fmtDate, fmtDateShort, todayISO, toCSV, downloadFile,
} from "@/lib/utils";
import type {
  Application, AppStatus, Priority, Activity, Interview, Contact, Document,
  SavedView, FilterClause,
} from "@/lib/types";

export default function ApplicationsPage() {
  return (
    <Suspense fallback={<div className="p-4"><SkeletonRows rows={8} /></div>}>
      <ApplicationsRouter />
    </Suspense>
  );
}

/* URL params drive fresh state on every navigation via key-remount. */
function ApplicationsRouter() {
  const sp = useSearchParams();
  return <ApplicationsInner key={sp.toString()} />;
}

function ApplicationsInner() {
  const sp = useSearchParams();
  const router = useRouter();
  const { userId, toast } = useAppShell();

  const apps = useTable<Application>("applications", userId);
  const docs = useTable<Document>("documents", userId);
  const savedViews = useTable<SavedView>("savedViews", userId);
  const defaultStatus = (sp.get("status") ?? "") as AppStatus | "";
  const [view, setView] = useState<"list" | "board" | "timeline">("list");
  const [modalOpen, setModalOpen] = useState(Boolean(sp.get("new")));
  const [editApp, setEditApp] = useState<Application | null>(null);
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState<FilterClause[]>([]);
  const [savedViewName, setSavedViewName] = useState("");
  const [activeSavedView, setActiveSavedView] = useState<string | null>(null);
  const [showArchived, setShowArchived] = useState(Boolean(sp.get("archived")));
  const [showFilterBuilder, setShowFilterBuilder] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [sorting, setSorting] = useState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = useState<ColumnVisibilityState>({});
  const [columnOrder, setColumnOrder] = useState<string[]>([]);
  const [columnSizing, setColumnSizing] = useState<Record<string, number>>({});
  const [showColumns, setShowColumns] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);
  const [status, setStatus] = useState(sp.get("status") ?? "");

  /* URL params are read once per navigation (key-remount in ApplicationsRouter). */
  const detailId = sp.get("id");

  const ready = apps !== undefined;

  /* ---- Derived rows ---- */
  const rows = useMemo(() => {
    if (!apps) return [];
    let list = [...apps];
    if (!showArchived) list = list.filter((a) => !a.archived);
    else list = list.filter((a) => a.archived);
    if (status) list = list.filter((a) => a.status === status);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((a) =>
        a.companyName.toLowerCase().includes(q) ||
        a.jobTitle.toLowerCase().includes(q) ||
        a.location.toLowerCase().includes(q) ||
        a.notes.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q)));
    }
    for (const f of filters) {
      list = list.filter((a) => {
        const v = appFieldValue(a, f.field);
        return applyClause(v, f);
      });
    }
    return list;
  }, [apps, showArchived, status, search, filters]);

  /* ---- TanStack table ---- */
  const columns = useMemo<ColumnDef<Application>[]>(() => [
    {
      id: "select", enableSorting: false, enableHiding: false,
      header: ({ table }) => (
        <input
          type="checkbox"
          aria-label="Select all rows"
          checked={table.getIsAllRowsSelected()}
          onChange={table.getToggleAllRowsSelectedHandler()}
          className="size-[13px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)]"
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          aria-label={"Select " + row.original.companyName}
          checked={row.getIsSelected()}
          onChange={row.getToggleSelectedHandler()}
          className="size-[13px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)]"
        />
      ),
    },
    {
      accessorKey: "companyName", header: "Company",
      cell: ({ row }) => (
        <Link href={"/applications?id=" + row.original.id} className="text-[var(--text)] hover:text-[var(--gold)]">{row.original.companyName}</Link>
      ),
    },
    { accessorKey: "jobTitle", header: "Position" },
    {
      accessorKey: "status", header: "Status",
      cell: ({ row }) => <StatusPill status={row.original.status} label={statusLabelOf(row.original.status)} />,
    },
    {
      accessorKey: "priority", header: "Priority",
      cell: ({ row }) => <PriorityFlag priority={row.original.priority} />,
    },
    { accessorKey: "location", header: "Location" },
    {
      accessorKey: "salary", id: "salary", header: "Salary",
      cell: ({ row }) => <span className="num">{salaryRange(row.original.salaryMin, row.original.salaryMax, row.original.salaryType)}</span>,
    },
    { accessorKey: "employmentType", header: "Type" },
    {
      accessorKey: "appliedDate", header: "Applied",
      cell: ({ row }) => <span className="num">{fmtDateShort(row.original.appliedDate)}</span>,
    },
    {
      accessorKey: "updatedAt", header: "Last Activity",
      cell: ({ row }) => <span className="num">{fmtDateShort(row.original.updatedAt)}</span>,
    },
    { accessorKey: "nextAction", header: "Next Step" },
    { accessorKey: "contactName", header: "Recruiter" },
    { accessorKey: "source", header: "Source" },
    {
      accessorKey: "tags", header: "Tags",
      cell: ({ row }) => (
        <span className="flex flex-wrap gap-1">
          {row.original.tags.map((t) => (
            <span key={t} className="rounded-[2px] border border-[var(--border)] px-1 py-px text-[10px] text-[var(--text-secondary)]">{t}</span>
          ))}
        </span>
      ),
    },
  ], []);

  const table = useLegacyTable({
    data: rows,
    columns,
    state: { sorting, columnVisibility, columnOrder, columnSizing, rowSelection: Object.fromEntries([...selected].map((id) => [id, true])) },
    onSortingChange: setSorting,
    onColumnVisibilityChange: setColumnVisibility,
    onColumnOrderChange: setColumnOrder,
    onColumnSizingChange: setColumnSizing,
    getRowId: (r) => r.id,
    enableRowSelection: true,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    columnResizeMode: "onChange",
  });

  /* ---- Board columns ---- */
  const boardColumns = useMemo(() => {
    const map = new Map<AppStatus, Application[]>();
    for (const st of PIPELINE_STAGES) map.set(st, []);
    for (const a of rows) {
      const arr = map.get(a.status);
      if (arr) arr.push(a);
    }
    return map;
  }, [rows]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));

  async function handleDragEnd(e: DragEndEvent) {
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
      type: statusToActivityType(target), title: "Moved to " + statusLabelOf(target),
      detail: "Status changed on the board", date: new Date().toISOString(),
    } satisfies Activity);
    toast("Status updated", "success");
  }

  /* ---- Actions ---- */
  async function saveApp(data: AppDraft) {
    if (!userId) return;
    const exists = await db.applications.get(data.id);
    const now = new Date().toISOString();
    if (exists) {
      await db.applications.update(data.id, { ...data, updatedAt: now });
      toast("Application updated", "success");
    } else {
      await db.applications.add({ ...data, userId, createdAt: now, updatedAt: now });
      await db.activities.add({
        id: newId("act"), userId, applicationId: data.id, type: "created",
        title: "Application created", detail: "", date: now,
      } satisfies Activity);
      toast("Application added", "success");
    }
    setModalOpen(false);
    setEditApp(null);
    if (sp.get("new")) router.replace("/applications");
  }

  async function bulkDelete(ids: string[]) {
    for (const id of ids) await db.applications.delete(id);
    setSelected(new Set());
    setConfirmDeleteIds(null);
    toast("Deleted " + ids.length + " application(s)", "success");
  }

  async function bulkArchive(ids: string[]) {
    for (const id of ids) await db.applications.update(id, { archived: true, updatedAt: new Date().toISOString() });
    setSelected(new Set());
    toast("Archived " + ids.length + " application(s)", "success");
  }

  async function bulkStatus(ids: string[], status: AppStatus) {
    for (const id of ids) await db.applications.update(id, { status, updatedAt: new Date().toISOString() });
    setSelected(new Set());
    toast("Status updated for " + ids.length + " application(s)", "success");
  }

  function exportCSV() {
    const data = rows.map((a) => ({
      Company: a.companyName, Position: a.jobTitle, Status: a.status, Priority: a.priority,
      Location: a.location, Salary: salaryRange(a.salaryMin, a.salaryMax, a.salaryType),
      Type: a.employmentType, Applied: a.appliedDate, "Last Activity": a.updatedAt,
      "Next Step": a.nextAction, Recruiter: a.contactName, Source: a.source, Tags: a.tags.join("; "),
    }));
    downloadFile("applications-" + todayISO() + ".csv", toCSV(data), "text/csv");
    toast("Exported " + rows.length + " row(s)", "success");
  }

  async function saveView(name: string) {
    if (!userId || !name.trim()) return;
    await db.savedViews.add({
      id: newId("svw"), userId, name: name.trim(), section: "applications",
      filters: { status, search, clauses: filters, showArchived },
    });
    setSavedViewName("");
    toast("View saved", "success");
  }

  async function applySavedView(v: SavedView) {
    const f = v.filters as { status?: string; search?: string; clauses?: FilterClause[]; showArchived?: boolean };
    setStatus(f.status ?? "");
    setSearch(f.search ?? "");
    setFilters(f.clauses ?? []);
    setShowArchived(Boolean(f.showArchived));
    setActiveSavedView(v.id);
  }

  function clearFilters() {
    setStatus(""); setSearch(""); setFilters([]); setShowArchived(false); setActiveSavedView(null);
  }

  const viewNames = (savedViews ?? []).filter((v) => v.section === "applications");

  /* ---- Detail workspace ---- */
  if (detailId) {
    return <DetailWorkspace id={detailId} docs={docs ?? []} onBack={() => router.replace("/applications")} />;
  }

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Applications"
        sub={(ready ? rows.length : 0) + " shown"}
        actions={
          <>
            <ViewSwitcher
              views={[{ id: "list", label: "List" }, { id: "board", label: "Board" }, { id: "timeline", label: "Timeline" }]}
              active={view}
              onChange={(v) => setView(v as typeof view)}
            />
            <Button size="sm" onClick={exportCSV}>Export CSV</Button>
            <Button size="sm" variant="primary" onClick={() => { setModalOpen(true); setEditApp(null); }}>Add application</Button>
          </>
        }
      />

      {/* Toolbar */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Input
          aria-label="Search applications"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search company, role, notes..."
          className="h-7 max-w-xs"
        />
        <div className="relative">
          <Button size="sm" onClick={() => setShowColumns((o) => !o)} aria-expanded={showColumns}>Columns</Button>
          {showColumns && (
            <div className="absolute left-0 top-8 z-40 w-64 rounded-[6px] border border-[var(--border-strong)] bg-[var(--elevated)] p-2 shadow-xl">
              <p className="eyebrow px-1 pb-1">Show / order</p>
              {table.getAllLeafColumns().filter((c) => c.getCanHide()).map((c, idx, arr) => {
                const label = typeof c.columnDef.header === "string" ? c.columnDef.header : c.id;
                return (
                  <div key={c.id} className="flex items-center gap-1 px-1 py-0.5 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--hover)]">
                    <input
                      type="checkbox"
                      checked={c.getIsVisible()}
                      onChange={c.getToggleVisibilityHandler()}
                      aria-label={"Show column " + label}
                      className="size-[13px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)]"
                    />
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    <button
                      onClick={() => { if (idx > 0) setColumnOrder(swapOrder(table, c.id, -1)); }}
                      disabled={idx === 0}
                      aria-label={"Move " + label + " up"}
                      className="px-1 text-[10px] text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-30"
                    >
                      ▲
                    </button>
                    <button
                      onClick={() => { if (idx < arr.length - 1) setColumnOrder(swapOrder(table, c.id, 1)); }}
                      disabled={idx === arr.length - 1}
                      aria-label={"Move " + label + " down"}
                      className="px-1 text-[10px] text-[var(--muted)] hover:text-[var(--text)] disabled:opacity-30"
                    >
                      ▼
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <Button size="sm" onClick={() => setShowFilterBuilder((o) => !o)} aria-expanded={showFilterBuilder}>Filters ({filters.length})</Button>
        <div className="relative">
          <Button size="sm" onClick={() => setShowFilterBuilder(false)} className="hidden">x</Button>
        </div>
        <label className="flex items-center gap-1.5 text-[12px] text-[var(--text-secondary)]">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            aria-label="Show archived"
            className="size-[13px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)]"
          />
          Archived
        </label>
        {(status || search || filters.length > 0) && (
          <Button size="sm" variant="ghost" onClick={clearFilters}>Clear</Button>
        )}
        {viewNames.length > 0 && (
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-[var(--muted)]">Views:</span>
            {viewNames.map((v) => (
              <button
                key={v.id}
                onClick={() => void applySavedView(v)}
                className={"rounded-[3px] border px-2 py-0.5 text-[11px] " + (activeSavedView === v.id ? "border-[var(--gold)] text-[var(--gold)]" : "border-[var(--border)] text-[var(--text-secondary)] hover:bg-[var(--hover)]")}
              >
                {v.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter builder */}
      {showFilterBuilder && (
        <Panel title="Filter builder" className="mb-3">
          <div className="space-y-2 p-3">
            {filters.map((f, idx) => (
              <div key={f.id} className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] text-[var(--muted)]">{idx === 0 ? "Where" : f.join === "and" ? "AND" : "OR"}</span>
                <Select value={f.field} onChange={(e) => setFilters(filters.map((x) => x.id === f.id ? { ...x, field: e.target.value } : x))} className="h-7 w-36" aria-label="Filter field">
                  {FILTER_FIELDS.map((ff) => <option key={ff.id} value={ff.id}>{ff.label}</option>)}
                </Select>
                <Select value={f.op} onChange={(e) => setFilters(filters.map((x) => x.id === f.id ? { ...x, op: e.target.value as FilterClause["op"] } : x))} className="h-7 w-28" aria-label="Filter operator">
                  <option value="is">is</option>
                  <option value="is-not">is not</option>
                  <option value="contains">contains</option>
                  <option value="gt">greater than</option>
                  <option value="lt">less than</option>
                  <option value="within">within (days)</option>
                  <option value="within">within</option>
                </Select>
                <Input value={f.value} onChange={(e) => setFilters(filters.map((x) => x.id === f.id ? { ...x, value: e.target.value } : x))} className="h-7 w-40" aria-label="Filter value" placeholder="Value" />
                <Select value={f.join} onChange={(e) => setFilters(filters.map((x) => x.id === f.id ? { ...x, join: e.target.value as FilterClause["join"] } : x))} className="h-7 w-24" aria-label="Join with next">
                  <option value="and">AND next</option>
                  <option value="or">OR next</option>
                </Select>
                <Button size="xs" variant="ghost" onClick={() => setFilters(filters.filter((x) => x.id !== f.id))}>Remove</Button>
              </div>
            ))}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" onClick={() => setFilters([...filters, { id: newId("flt"), field: "status", op: "is", value: "", join: "and" }])}>Add clause</Button>
              <Input value={savedViewName} onChange={(e) => setSavedViewName(e.target.value)} placeholder="Save view as..." className="h-7 w-40" aria-label="Saved view name" />
              <Button size="sm" onClick={() => void saveView(savedViewName)}>Save view</Button>
            </div>
          </div>
        </Panel>
      )}

      {/* Bulk bar */}
      {selected.size > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2 border border-[var(--gold)] bg-[var(--card)] px-3 py-2">
          <span className="text-[12px] text-[var(--text)]">{selected.size} selected</span>
          <Select className="h-7 w-36" defaultValue="" onChange={(e) => { if (e.target.value) void bulkStatus([...selected], e.target.value as AppStatus); e.target.value = ""; }} aria-label="Bulk status">
            <option value="">Set status…</option>
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
          <Button size="sm" onClick={() => void bulkArchive([...selected])}>Archive</Button>
          <Button size="sm" variant="danger" onClick={() => setConfirmDeleteIds([...selected])}>Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear selection</Button>
        </div>
      )}

      {!ready ? (
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={8} /></div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={showArchived ? "No archived applications." : "No applications match."}
          body={showArchived ? "Archived applications will appear here." : "Try adjusting filters, or add a new application to start tracking."}
          action={<Button size="sm" onClick={() => { setModalOpen(true); setEditApp(null); }}>Add application</Button>}
        />
      ) : (
        <>
          {view === "list" && (
            <Panel>
              <div className="overflow-x-auto">
                <table className="w-full text-[12.5px]">
                  <thead>
                    {table.getHeaderGroups().map((hg) => (
                      <tr key={hg.id} className="border-b border-[var(--border)]">
                        {hg.headers.map((h) => (
                          <th
                            key={h.id}
                            scope="col"
                            style={h.column.getCanResize() ? { width: h.column.getSize() } : undefined}
                            className="relative px-3 py-1.5 text-left text-[10px] uppercase tracking-wider text-[var(--muted)]"
                          >
                            {h.column.getCanSort() ? (
                              <button onClick={h.column.getToggleSortingHandler()} className="flex items-center gap-1 hover:text-[var(--text)]">
                                {flexRender(h.column.columnDef.header, h.getContext())}
                                <span className="num text-[9px]">{h.column.getIsSorted() === "asc" ? "▲" : h.column.getIsSorted() === "desc" ? "▼" : ""}</span>
                              </button>
                            ) : (
                              flexRender(h.column.columnDef.header, h.getContext())
                            )}
                            {h.column.getCanResize() && (
                              <span
                                role="separator"
                                tabIndex={0}
                                aria-label={"Resize " + (typeof h.column.columnDef.header === "string" ? h.column.columnDef.header : h.column.id)}
                                onMouseDown={h.getResizeHandler() as unknown as React.MouseEventHandler<HTMLSpanElement>}
                                className="absolute right-0 top-0 h-full w-1 cursor-col-resize hover:bg-[var(--gold)]"
                              />
                            )}
                          </th>
                        ))}
                      </tr>
                    ))}
                  </thead>
                  <tbody>
                    {table.getRowModel().rows.map((r) => (
                      <tr key={r.id} className="border-b border-[var(--border)] last:border-0 hover:bg-[var(--hover)]">
                        {r.getVisibleCells().map((c) => (
                          <td key={c.id} className="px-3 py-1.5 text-[var(--text-secondary)]">
                            {flexRender(c.column.columnDef.cell, c.getContext())}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}

          {view === "board" && (
            <Panel title="Pipeline">
              <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={(e) => setDragId(String(e.active.id))} onDragEnd={handleDragEnd}>
                <div className="flex gap-2 overflow-x-auto p-2">
                  {PIPELINE_STAGES.map((st) => (
                    <BoardColumn key={st} stage={st} apps={boardColumns.get(st) ?? []} />
                  ))}
                </div>
                <DragOverlay>
                  {dragId ? (() => {
                    const a = rows.find((x) => x.id === dragId);
                    return a ? <BoardCard app={a} overlay /> : null;
                  })() : null}
                </DragOverlay>
              </DndContext>
            </Panel>
          )}

          {view === "timeline" && (
            <Panel title="Timeline">
              <ul className="divide-y divide-[var(--border)]">
                {rows.sort((a, b) => (b.appliedDate || "").localeCompare(a.appliedDate || "")).map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <Link href={"/applications?id=" + a.id} className="truncate text-[13px] text-[var(--text)] hover:text-[var(--gold)]">{a.companyName} - {a.jobTitle}</Link>
                      <p className="text-[11px] text-[var(--muted)]">{statusLabelOf(a.status)} - {a.location || "No location"}</p>
                    </div>
                    <span className="num shrink-0 text-[11px] text-[var(--text-secondary)]">{fmtDate(a.appliedDate)}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
        </>
      )}

      {/* Add/Edit modal */}
      <AppModal
        key={(editApp?.id ?? "new") + "-" + defaultStatus}
        open={modalOpen}
        initial={editApp}
        docs={docs ?? []}
        defaultStatus={defaultStatus}
        onClose={() => { setModalOpen(false); setEditApp(null); if (sp.get("new")) router.replace("/applications"); }}
        onSave={saveApp}
      />

      <ConfirmDialog
        open={confirmDeleteIds !== null}
        title="Delete applications"
        body={"Delete " + (confirmDeleteIds?.length ?? 0) + " selected application(s)? This cannot be undone."}
        confirmLabel="Delete"
        onConfirm={() => { if (confirmDeleteIds) void bulkDelete(confirmDeleteIds); }}
        onCancel={() => setConfirmDeleteIds(null)}
      />
    </div>
  );
}

/* ============================ Detail workspace ============================ */

function DetailWorkspace({ id, docs, onBack }: { id: string; docs: Document[]; onBack: () => void }) {
  const { userId, toast } = useAppShell();
  const [tab, setTab] = useState("overview");
  const [editOpen, setEditOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [notesDraft, setNotesDraft] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  /* Live reads, derived directly (no state mirroring) */
  const appQ = useTable<Application>("applications", userId);
  const actQ = useTable<Activity>("activities", userId);
  const intQ = useTable<Interview>("interviews", userId);
  const conQ = useTable<Contact>("contacts", userId);
  const app = useMemo(() => (appQ ?? []).find((a) => a.id === id) ?? null, [appQ, id]);
  const activities = useMemo(
    () => (actQ ?? []).filter((x) => x.applicationId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [actQ, id],
  );
  const interviews = useMemo(
    () => (intQ ?? []).filter((x) => x.applicationId === id).sort((a, b) => b.date.localeCompare(a.date)),
    [intQ, id],
  );
  const contacts = useMemo(
    () => (conQ ?? []).filter((c) => c.applicationIds.includes(id)),
    [conQ, id],
  );

  const linkedDocs = useMemo(() => docs.filter((d) => d.applicationIds.includes(id)), [docs, id]);

  async function addNote() {
    if (!app || !noteDraft.trim()) return;
    await db.activities.add({
      id: newId("act"), userId: app.userId, applicationId: app.id,
      type: "note", title: "Note", detail: noteDraft.trim(), date: new Date().toISOString(),
    } satisfies Activity);
    setNoteDraft("");
    toast("Note added", "success");
  }

  async function addManualActivity(type: string, title: string, detail: string) {
    if (!app) return;
    await db.activities.add({
      id: newId("act"), userId: app.userId, applicationId: app.id,
      type, title, detail, date: new Date().toISOString(),
    } satisfies Activity);
    toast("Activity logged", "success");
  }

  async function changeStatus(status: AppStatus) {
    if (!app) return;
    await db.applications.update(app.id, { status, updatedAt: new Date().toISOString() });
    await db.activities.add({
      id: newId("act"), userId: app.userId, applicationId: app.id,
      type: statusToActivityType(status), title: "Moved to " + statusLabelOf(status),
      detail: "", date: new Date().toISOString(),
    } satisfies Activity);
    toast("Status updated", "success");
  }

  async function deleteApp() {
    if (!app) return;
    await db.applications.delete(app.id);
    onBack();
    toast("Application deleted", "success");
  }

  if (!app) {
    return (
      <div className="p-4 md:p-6">
        <Button size="sm" variant="ghost" onClick={onBack}>Back to applications</Button>
        <div className="mt-4 border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={6} /></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6">
      <Button size="sm" variant="ghost" onClick={onBack} className="mb-3">Back to applications</Button>

      {/* Header */}
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border)] pb-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="num flex h-8 w-8 items-center justify-center rounded-[4px] border border-[var(--border-strong)] text-[11px] text-[var(--gold)]">
              {app.companyName.slice(0, 2).toUpperCase()}
            </span>
            <h1 className="truncate text-[15px] font-semibold tracking-tight text-[var(--text)]">{app.companyName}</h1>
            <StatusPill status={app.status} label={statusLabelOf(app.status)} />
          </div>
          <p className="mt-1 text-[12.5px] text-[var(--text-secondary)]">{app.jobTitle}{app.location ? " - " + app.location : ""}</p>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--muted)]">
            {app.jobUrl ? <a href={app.jobUrl} target="_blank" rel="noreferrer" className="text-[var(--info)] hover:underline">View posting ↗</a> : null}
            {app.appliedDate ? <span className="num">Applied {fmtDate(app.appliedDate)}</span> : null}
            {app.salaryMin || app.salaryMax ? <span className="num">{salaryRange(app.salaryMin, app.salaryMax, app.salaryType)}</span> : null}
            <span>{app.source || "No source"}</span>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Select className="h-7 w-36" value={app.status} onChange={(e) => void changeStatus(e.target.value as AppStatus)} aria-label="Change status">
            {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
          </Select>
          <Button size="sm" onClick={() => setEditOpen(true)}>Edit</Button>
          <Button size="sm" variant="danger" onClick={() => setConfirmDelete(true)}>Delete</Button>
        </div>
      </div>

      {/* Tabs */}
      <Tabs
        tabs={[
          { id: "overview", label: "Overview" },
          { id: "activity", label: "Activity" },
          { id: "interviews", label: "Interviews" },
          { id: "contacts", label: "Contacts" },
          { id: "documents", label: "Documents" },
          { id: "notes", label: "Notes" },
        ]}
        active={tab}
        onChange={setTab}
      />

      <div className="mt-4">
        {tab === "overview" && (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Panel title="Job description">
              <div className="p-3">
                {app.description ? (
                  <p className="whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--text-secondary)]">{app.description}</p>
                ) : (
                  <p className="text-[12px] text-[var(--muted)]">No description saved.</p>
                )}
              </div>
            </Panel>
            <div className="space-y-4">
              <Panel title="Compensation">
                <table className="w-full text-[12.5px]">
                  <tbody>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Salary range</th><td className="num px-3 py-1.5 text-[var(--text)]">{salaryRange(app.salaryMin, app.salaryMax, app.salaryType)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Salary type</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{app.salaryType || "—"}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Employment type</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{app.employmentType || "—"}</td></tr>
                    <tr><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Remote</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{app.remoteType || "—"}</td></tr>
                  </tbody>
                </table>
              </Panel>
              <Panel title="Application information">
                <table className="w-full text-[12.5px]">
                  <tbody>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Current stage</th><td className="px-3 py-1.5"><StatusPill status={app.status} label={statusLabelOf(app.status)} /></td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Next action</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{app.nextAction || "—"}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Recruiter</th><td className="px-3 py-1.5 text-[var(--text-secondary)]">{app.contactName || "—"}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Applied</th><td className="num px-3 py-1.5 text-[var(--text-secondary)]">{fmtDate(app.appliedDate)}</td></tr>
                    <tr className="border-b border-[var(--border)]"><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Follow-up</th><td className="num px-3 py-1.5 text-[var(--text-secondary)]">{app.followUpDate ? fmtDate(app.followUpDate) : "—"}</td></tr>
                    <tr><th scope="row" className="px-3 py-1.5 text-left text-[11px] uppercase text-[var(--muted)]">Interview</th><td className="num px-3 py-1.5 text-[var(--text-secondary)]">{app.interviewDate ? fmtDate(app.interviewDate) : "—"}</td></tr>
                  </tbody>
                </table>
              </Panel>
            </div>
          </div>
        )}

        {tab === "activity" && (
          <Panel title="Activity timeline">
            <div className="border-b border-[var(--border)] p-3">
              <div className="flex flex-wrap gap-2">
                <Select className="h-7 w-44" defaultValue="" onChange={(e) => { if (e.target.value) { const [type, title] = e.target.value.split("::"); void addManualActivity(type, title, ""); e.target.value = ""; } }} aria-label="Log activity">
                  <option value="">Log activity…</option>
                  {ACTIVITY_TYPES.filter((t) => t.value !== "created").map((t) => (
                    <option key={t.value} value={t.value + "::" + t.label}>{t.label}</option>
                  ))}
                </Select>
                <Input
                  className="h-7 flex-1"
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Quick note…"
                  aria-label="Quick note"
                />
                <Button size="sm" onClick={() => void addNote()} disabled={!noteDraft.trim()}>Add note</Button>
              </div>
            </div>
            {(activities ?? []).length === 0 ? (
              <p className="px-3 py-8 text-center text-[12px] text-[var(--muted)]">No activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {(activities ?? []).map((a) => (
                  <li key={a.id} className="flex items-start justify-between gap-3 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] text-[var(--text)]">{a.title}</p>
                      {a.detail ? <p className="mt-0.5 text-[11px] text-[var(--muted)]">{a.detail}</p> : null}
                    </div>
                    <span className="num shrink-0 text-[11px] text-[var(--muted)]">{fmtDate(a.date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {tab === "interviews" && (
          <Panel title="Interview rounds">
            {(interviews ?? []).length === 0 ? (
              <p className="px-3 py-8 text-center text-[12px] text-[var(--muted)]">No interviews for this application.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {(interviews ?? []).map((i) => (
                  <li key={i.id} className="px-3 py-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[12.5px] text-[var(--text)]">{i.type} - {i.interviewer || "Interviewer TBD"}</p>
                        <p className="num text-[11px] text-[var(--muted)]">{fmtDate(i.date)}{i.time ? " " + i.time : ""}</p>
                      </div>
                      <Link href="/interviews" className="text-[11px] text-[var(--info)] hover:underline">Open Interviews</Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {tab === "contacts" && (
          <Panel title="Contacts">
            {(contacts ?? []).length === 0 ? (
              <p className="px-3 py-8 text-center text-[12px] text-[var(--muted)]">No contacts linked to this application.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {(contacts ?? []).map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[12.5px] text-[var(--text)]">{c.name}</p>
                      <p className="text-[11px] text-[var(--muted)]">{c.role}{c.company ? " - " + c.company : ""}</p>
                    </div>
                    <Link href="/contacts" className="text-[11px] text-[var(--info)] hover:underline">Open Contacts</Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {tab === "documents" && (
          <Panel title="Documents">
            {linkedDocs.length === 0 ? (
              <p className="px-3 py-8 text-center text-[12px] text-[var(--muted)]">No documents linked to this application.</p>
            ) : (
              <ul className="divide-y divide-[var(--border)]">
                {linkedDocs.map((d) => (
                  <li key={d.id} className="flex items-center justify-between gap-2 px-3 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] text-[var(--text)]">{d.filename}</p>
                      <p className="text-[11px] text-[var(--muted)]">{d.category} - {d.versionLabel}</p>
                    </div>
                    <Link href="/documents" className="text-[11px] text-[var(--info)] hover:underline">Open Documents</Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {tab === "notes" && (
          <Panel title="Notes">
            <div className="space-y-3 p-3">
              <Textarea
                value={notesDraft ?? app.notes}
                onChange={(e) => setNotesDraft(e.target.value)}
                rows={6}
                aria-label="Application notes"
                placeholder="Anything worth remembering about this application..."
              />
              <div className="flex justify-end">
                <Button size="sm" variant="primary" onClick={async () => { await db.applications.update(app.id, { notes: notesDraft ?? app.notes, updatedAt: new Date().toISOString() }); setNotesDraft(null); toast("Notes saved", "success"); }}>Save notes</Button>
              </div>
            </div>
          </Panel>
        )}
      </div>

      {/* Edit + delete */}
      <AppModal
        open={editOpen}
        initial={app}
        docs={docs}
        defaultStatus={app.status}
        onClose={() => setEditOpen(false)}
        onSave={(data) => { void db.applications.update(data.id, { ...data, updatedAt: new Date().toISOString() }); toast("Application updated", "success"); setEditOpen(false); }}
      />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete application"
        body={"Delete " + app.companyName + " — " + app.jobTitle + "? This cannot be undone."}
        confirmLabel="Delete"
        onConfirm={() => { void deleteApp(); }}
        onCancel={() => setConfirmDelete(false)}
      />
    </div>
  );
}
/* ============================ Add / Edit modal ============================ */

type AppDraft = Omit<Application, "userId" | "createdAt" | "updatedAt">;

function blankDraft(status: AppStatus | ""): AppDraft {
  return {
    id: newId("app"),
    companyName: "", companyWebsite: "", jobTitle: "", jobUrl: "", jobId: "",
    department: "", location: "", remoteType: "", employmentType: "",
    description: "", salaryMin: null, salaryMax: null, salaryType: "",
    status: status || "saved",
    appliedDate: "", source: "", contactName: "", recruiterEmail: "",
    recruiterPhone: "", hiringManager: "", priority: "normal",
    resumeId: "", coverLetterId: "", notes: "", tags: [],
    nextAction: "", followUpDate: "", followUpStatus: "none",
    interviewDate: "", archived: false,
  };
}

function AppModal({ open, initial, docs, defaultStatus, onClose, onSave }: {
  open: boolean;
  initial: Application | null;
  docs: Document[];
  defaultStatus: AppStatus | "";
  onClose: () => void;
  onSave: (a: AppDraft) => void | Promise<void>;
}) {
  const [d, setD] = useState<AppDraft>(() => (initial ? { ...initial } : blankDraft(defaultStatus)));
  const [tagText, setTagText] = useState((initial?.tags ?? []).join(", "));
  const [err, setErr] = useState("");
  const set = <K extends keyof AppDraft>(k: K, v: AppDraft[K]) => setD((p) => ({ ...p, [k]: v }));
  const resumes = docs.filter((x) => x.category === "resume");
  const letters = docs.filter((x) => x.category === "cover-letter");
  function submit() {
    if (!d.companyName.trim()) { setErr("Company name is required."); return; }
    if (!d.jobTitle.trim()) { setErr("Job title is required."); return; }
    const tags = tagText.split(",").map((t) => t.trim()).filter(Boolean);
    onSave({ ...d, tags });
  }
  return (
    <Modal open={open} onClose={onClose} title={initial ? "Edit application" : "Add application"} wide>
      <div className="space-y-4">
        {err ? <p role="alert" className="rounded-[3px] border border-[var(--negative)] px-2 py-1 text-[12px] text-[var(--negative)]">{err}</p> : null}
        <section className="space-y-3">
          <p className="eyebrow">Company & role</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Company name" className="sm:col-span-1">
              <Input value={d.companyName} onChange={(e) => set("companyName", e.target.value)} placeholder="Microsoft" aria-label="Company name" />
            </Field>
            <Field label="Company website">
              <Input value={d.companyWebsite} onChange={(e) => set("companyWebsite", e.target.value)} placeholder="https://example.com" aria-label="Company website" />
            </Field>
            <Field label="Job title">
              <Input value={d.jobTitle} onChange={(e) => set("jobTitle", e.target.value)} placeholder="Software Engineer" aria-label="Job title" />
            </Field>
            <Field label="Department">
              <Input value={d.department} onChange={(e) => set("department", e.target.value)} placeholder="Platform" aria-label="Department" />
            </Field>
            <Field label="Location">
              <Input value={d.location} onChange={(e) => set("location", e.target.value)} placeholder="New York, NY" aria-label="Location" />
            </Field>
            <Field label="Remote type">
              <Select value={d.remoteType} onChange={(e) => set("remoteType", e.target.value as AppDraft["remoteType"])} aria-label="Remote type">
                <option value="">Select…</option>
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </Select>
            </Field>
            <Field label="Employment type">
              <Select value={d.employmentType} onChange={(e) => set("employmentType", e.target.value)} aria-label="Employment type">
                <option value="">Select…</option>
                {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Job posting URL">
              <Input value={d.jobUrl} onChange={(e) => set("jobUrl", e.target.value)} placeholder="https://…" aria-label="Job posting URL" />
            </Field>
            <Field label="Job ID">
              <Input value={d.jobId} onChange={(e) => set("jobId", e.target.value)} placeholder="REQ-1234" aria-label="Job ID" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Application</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Status">
              <Select value={d.status} onChange={(e) => set("status", e.target.value as AppStatus)} aria-label="Application status">
                {STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </Select>
            </Field>
            <Field label="Application date">
              <Input type="date" value={d.appliedDate} onChange={(e) => set("appliedDate", e.target.value)} aria-label="Application date" />
            </Field>
            <Field label="Source">
              <Select value={d.source} onChange={(e) => set("source", e.target.value)} aria-label="Source">
                <option value="">Select…</option>
                {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={d.priority} onChange={(e) => set("priority", e.target.value as Priority)} aria-label="Priority">
                {PRIORITIES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
              </Select>
            </Field>
            <Field label="Next action">
              <Input value={d.nextAction} onChange={(e) => set("nextAction", e.target.value)} placeholder="Email recruiter" aria-label="Next action" />
            </Field>
            <Field label="Follow-up date">
              <Input type="date" value={d.followUpDate} onChange={(e) => set("followUpDate", e.target.value)} aria-label="Follow-up date" />
            </Field>
            <Field label="Interview date">
              <Input type="date" value={d.interviewDate} onChange={(e) => set("interviewDate", e.target.value)} aria-label="Interview date" />
            </Field>
            <Field label="Follow-up status">
              <Select value={d.followUpStatus} onChange={(e) => set("followUpStatus", e.target.value as AppDraft["followUpStatus"])} aria-label="Follow-up status">
                <option value="none">None</option>
                <option value="pending">Pending</option>
                <option value="completed">Completed</option>
                <option value="skipped">Skipped</option>
                <option value="snoozed">Snoozed</option>
              </Select>
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Compensation</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label="Salary minimum">
              <Input type="number" value={d.salaryMin ?? ""} onChange={(e) => set("salaryMin", e.target.value === "" ? null : Number(e.target.value))} placeholder="60000" aria-label="Salary minimum" />
            </Field>
            <Field label="Salary maximum">
              <Input type="number" value={d.salaryMax ?? ""} onChange={(e) => set("salaryMax", e.target.value === "" ? null : Number(e.target.value))} placeholder="90000" aria-label="Salary maximum" />
            </Field>
            <Field label="Salary type">
              <Select value={d.salaryType} onChange={(e) => set("salaryType", e.target.value as AppDraft["salaryType"])} aria-label="Salary type">
                <option value="">Select…</option>
                <option value="hourly">Hourly</option>
                <option value="annual">Annual</option>
                <option value="contract">Contract</option>
              </Select>
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Contacts</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Contact person">
              <Input value={d.contactName} onChange={(e) => set("contactName", e.target.value)} placeholder="Jane Smith" aria-label="Contact person" />
            </Field>
            <Field label="Hiring manager">
              <Input value={d.hiringManager} onChange={(e) => set("hiringManager", e.target.value)} placeholder="Alex Doe" aria-label="Hiring manager" />
            </Field>
            <Field label="Recruiter email">
              <Input type="email" value={d.recruiterEmail} onChange={(e) => set("recruiterEmail", e.target.value)} placeholder="recruiter@company.com" aria-label="Recruiter email" />
            </Field>
            <Field label="Recruiter phone">
              <Input type="tel" value={d.recruiterPhone} onChange={(e) => set("recruiterPhone", e.target.value)} placeholder="+1 555 0100" aria-label="Recruiter phone" />
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Documents</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Resume used">
              <Select value={d.resumeId} onChange={(e) => set("resumeId", e.target.value)} aria-label="Resume used">
                <option value="">None selected</option>
                {resumes.map((x) => <option key={x.id} value={x.id}>{x.filename}{x.versionLabel ? " — " + x.versionLabel : ""}</option>)}
              </Select>
            </Field>
            <Field label="Cover letter used">
              <Select value={d.coverLetterId} onChange={(e) => set("coverLetterId", e.target.value)} aria-label="Cover letter used">
                <option value="">None selected</option>
                {letters.map((x) => <option key={x.id} value={x.id}>{x.filename}{x.versionLabel ? " — " + x.versionLabel : ""}</option>)}
              </Select>
            </Field>
          </div>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Job description</p>
          <Field label="Description">
            <Textarea rows={4} value={d.description} onChange={(e) => set("description", e.target.value)} placeholder="Paste the job description, requirements, or anything worth remembering…" aria-label="Job description" />
          </Field>
        </section>
        <section className="space-y-3">
          <p className="eyebrow">Notes & tags</p>
          <div className="grid grid-cols-1 gap-3">
            <Field label="Tags" hint="Comma-separated">
              <Input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="internship, frontend, remote" aria-label="Tags" />
            </Field>
            <Field label="Notes">
              <Textarea rows={3} value={d.notes} onChange={(e) => set("notes", e.target.value)} placeholder="Anything worth remembering about this application…" aria-label="Notes" />
            </Field>
          </div>
        </section>
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border)] pt-3">
          <Checkbox checked={d.archived} onChange={(v) => set("archived", v)} label="Archived" />
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Cancel</Button>
            <Button variant="primary" onClick={submit}>{initial ? "Save changes" : "Add application"}</Button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

/* ============================ Board ============================ */

function BoardColumn({ stage, apps }: { stage: AppStatus; apps: Application[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: stage });
  return (
    <div
      ref={setNodeRef}
      className={"flex w-[220px] shrink-0 flex-col rounded-[3px] border bg-[var(--bg-secondary)] " + (isOver ? "border-[var(--gold)]" : "border-[var(--border)]")}
    >
      <div className="flex items-center justify-between border-b border-[var(--border)] px-2.5 py-1.5">
        <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--text-secondary)]">{statusLabelOf(stage)}</span>
        <span className="num text-[11px] text-[var(--muted)]">{apps.length}</span>
      </div>
      <div className="flex flex-col gap-1.5 p-1.5">
        {apps.map((a) => <BoardCard key={a.id} app={a} />)}
      </div>
    </div>
  );
}

function BoardCard({ app, overlay }: { app: Application; overlay?: boolean }) {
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
        <StatusPill status={app.status} label={statusLabelOf(app.status)} />
      </div>
      {app.nextAction ? (
        <p className="mt-1 truncate text-[10px] text-[var(--muted)]">Next: {app.nextAction}</p>
      ) : null}
    </div>
  );
}

/* ============================ Helpers ============================ */

function statusLabelOf(s: string): string {
  return STATUSES.find((x) => x.value === s)?.label ?? s;
}

/* Reorder helper for the Columns dropdown: rebuild the full order array with
   one column shifted by delta. */
function swapOrder(table: { getAllLeafColumns(): { id: string; getCanHide(): boolean }[] }, colId: string, delta: number): string[] {
  const cols = table.getAllLeafColumns().filter((c) => c.getCanHide());
  const ids = cols.map((c) => c.id);
  const i = ids.indexOf(colId);
  const j = i + delta;
  if (i < 0 || j < 0 || j >= ids.length) return ids;
  const out = [...ids];
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

function statusToActivityType(s: AppStatus): string {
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

const FILTER_FIELDS: { id: string; label: string }[] = [
  { id: "status", label: "Status" },
  { id: "priority", label: "Priority" },
  { id: "remoteType", label: "Remote" },
  { id: "source", label: "Source" },
  { id: "location", label: "Location" },
  { id: "companyName", label: "Company" },
  { id: "jobTitle", label: "Role" },
  { id: "salaryMin", label: "Salary min" },
  { id: "appliedDate", label: "Applied date" },
  { id: "tags", label: "Tags" },
];

function appFieldValue(a: Application, field: string): string {
  switch (field) {
    case "status": return a.status;
    case "priority": return a.priority;
    case "remoteType": return a.remoteType;
    case "source": return a.source;
    case "location": return a.location;
    case "companyName": return a.companyName;
    case "jobTitle": return a.jobTitle;
    case "salaryMin": return a.salaryMin == null ? "" : String(a.salaryMin);
    case "appliedDate": return a.appliedDate;
    case "tags": return a.tags.join(", ");
    default: return "";
  }
}

function applyClause(v: string, f: FilterClause): boolean {
  const q = f.value.trim().toLowerCase();
  const val = (v ?? "").toString().toLowerCase();
  if (f.op === "within") {
    const n = Number(q);
    if (!Number.isFinite(n) || !v) return false;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) return false;
    const days = (Date.now() - d.getTime()) / 86400000;
    return days >= 0 && days <= n;
  }
  if (!q) return true;
  switch (f.op) {
    case "is": return val === q;
    case "is-not": return val !== q;
    case "contains": return val.includes(q);
    case "gt": return Number(v) > Number(q);
    case "lt": return Number(v) < Number(q);
    default: return false;
  }
}
