"use client";

/* Analytics - computed from real records only. No fake metrics.
   Funnel, response/interview/offer timing, source/role/location breakdowns. */

import { useMemo, useState } from "react";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { SkeletonRows, Tabs, StatusPill } from "@/components/ui/primitives";
import { PageHeader, Panel, StatStrip, StatCell } from "@/components/ui/page-bits";
import { STATUSES } from "@/lib/constants";
import type { Application, Interview, Offer, Activity } from "@/lib/types";

export default function AnalyticsPage() {
  const { userId } = useAppShell();
  const apps = useTable<Application>("applications", userId);
  const interviews = useTable<Interview>("interviews", userId);
  const offers = useTable<Offer>("offers", userId);
  const activities = useTable<Activity>("activities", userId);
  const [tab, setTab] = useState("overview");

  const ready = apps !== undefined && interviews !== undefined && offers !== undefined && activities !== undefined;

  /* ---------- Core derived metrics ---------- */
  const m = useMemo(() => {
    const all = apps ?? [];
    const active = all.filter((a) => !a.archived);
    const applied = active.filter((a) => a.appliedDate);
    const total = active.length;
    if (total === 0) return null;

    const interviewed = active.filter((a) => ["interview", "final-interview", "offer"].includes(a.status));
    const screening = active.filter((a) => ["screening", "interview", "final-interview", "offer"].includes(a.status));
    const rejectedAfterApply = active.filter((a) => a.status === "rejected");
    const offersWon = active.filter((a) => a.status === "offer");

    const responseRate = total ? Math.round((screening.length / total) * 100) : 0;
    const interviewRate = total ? Math.round((interviewed.length / total) * 100) : 0;
    const offerRate = total ? Math.round((offersWon.length / total) * 100) : 0;

    /* Time-to-X: appliedDate -> first activity of a type, or stage fields */
    const dayDiff = (fromISO: string, toISO: string) =>
      Math.round((new Date(toISO).getTime() - new Date(fromISO).getTime()) / 86400000);

    const toResponse: number[] = [];
    const toInterview: number[] = [];
    const toOffer: number[] = [];
    for (const a of applied) {
      if (!a.appliedDate) continue;
      const acts = (activities ?? []).filter((x) => x.applicationId === a.id);
      const firstScreen = acts.find((x) => x.type === "contacted" || x.type === "interview-scheduled");
      const firstOffer = acts.find((x) => x.type === "offer");
      if (firstScreen) {
        const n = dayDiff(a.appliedDate, firstScreen.date);
        if (n >= 0) toResponse.push(n);
      }
      if (a.interviewDate) {
        const n = dayDiff(a.appliedDate, a.interviewDate);
        if (n >= 0) toInterview.push(n);
      }
      if (firstOffer) {
        const n = dayDiff(a.appliedDate, firstOffer.date);
        if (n >= 0) toOffer.push(n);
      }
    }
    const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((s, n) => s + n, 0) / xs.length) : null);

    /* Weekly application volume, last 12 weeks */
    const weeks: { label: string; count: number }[] = [];
    for (let w = 11; w >= 0; w--) {
      const end = new Date(); end.setHours(23, 59, 59, 999); end.setDate(end.getDate() - w * 7);
      const start = new Date(end); start.setDate(start.getDate() - 6); start.setHours(0, 0, 0, 0);
      const count = applied.filter((a) => {
        const d = new Date(a.appliedDate);
        return d >= start && d <= end;
      }).length;
      weeks.push({ label: (start.getMonth() + 1) + "/" + start.getDate(), count });
    }

    /* Breakdowns */
    const bySource = countBy(applied, (a) => a.source || "Unknown");
    const byRole = countBy(active, (a) => a.jobTitle || "Unknown");
    const byLocation = countBy(active, (a) => a.location || "Unknown");
    const byStatus = countBy(active, (a) => a.status);

    return {
      total, appliedCount: applied.length,
      screening: screening.length, interviewed: interviewed.length,
      offersWon: offersWon.length, rejected: rejectedAfterApply.length,
      responseRate, interviewRate, offerRate,
      avgResponse: avg(toResponse), avgInterview: avg(toInterview), avgOffer: avg(toOffer),
      nResponse: toResponse.length, nInterview: toInterview.length, nOffer: toOffer.length,
      weeks, bySource, byRole, byLocation, byStatus,
      interviewsCount: (interviews ?? []).length,
      offersTableCount: (offers ?? []).length,
    };
  }, [apps, interviews, offers, activities]);

  if (!ready) {
    return (
      <div className="p-4 md:p-6">
        <PageHeader title="Analytics" sub="Loading…" />
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={8} /></div>
      </div>
    );
  }

  if (!m) {
    return (
      <div className="p-4 md:p-6">
        <PageHeader title="Analytics" sub="Every number here is computed from your records." />
        <Panel>
          <p className="px-3 py-12 text-center text-[12px] text-[var(--muted)]">
            No data yet. Analytics appear once you track applications.
          </p>
        </Panel>
      </div>
    );
  }

  const funnel = [
    { label: "Applications", value: m.total, pct: 100 },
    { label: "Screening", value: m.screening, pct: m.total ? (m.screening / m.total) * 100 : 0 },
    { label: "Interviews", value: m.interviewed, pct: m.total ? (m.interviewed / m.total) * 100 : 0 },
    { label: "Offers", value: m.offersWon, pct: m.total ? (m.offersWon / m.total) * 100 : 0 },
  ];

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Analytics"
        sub="Computed live from your records — nothing here is estimated or filled in."
        actions={
          <Tabs
            tabs={[
              { id: "overview", label: "Overview" },
              { id: "funnel", label: "Funnel" },
              { id: "breakdown", label: "Breakdowns" },
            ]}
            active={tab}
            onChange={setTab}
          />
        }
      />

      <StatStrip>
        <StatCell label="Applications" value={String(m.total)} hint={m.appliedCount + " with apply date"} />
        <StatCell label="Response rate" value={m.responseRate + "%"} hint={m.screening + " responded"} />
        <StatCell label="Interview rate" value={m.interviewRate + "%"} hint={m.interviewed + " interviewed"} />
        <StatCell label="Offer rate" value={m.offerRate + "%"} hint={m.offersWon + " offers"} />
        <StatCell label="Avg days to response" value={m.avgResponse != null ? String(m.avgResponse) : "—"} hint={m.nResponse + " sample(s)"} />
        <StatCell label="Avg days to interview" value={m.avgInterview != null ? String(m.avgInterview) : "—"} hint={m.nInterview + " sample(s)"} />
        <StatCell label="Avg days to offer" value={m.avgOffer != null ? String(m.avgOffer) : "—"} hint={m.nOffer + " sample(s)"} />
      </StatStrip>

      {tab === "overview" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <Panel title="Applications per week (last 12)">
            <BarChart
              data={m.weeks.map((w) => ({ label: w.label, value: w.count }))}
              max={Math.max(1, ...m.weeks.map((w) => w.count))}
            />
          </Panel>
          <Panel title="Pipeline status">
            <ul className="divide-y divide-[var(--border)]">
              {STATUSES.filter((s) => m.byStatus.get(s.value)).map((s) => {
                const count = m.byStatus.get(s.value) ?? 0;
                return (
                  <li key={s.value} className="flex items-center justify-between gap-2 px-3 py-2">
                    <StatusPill status={s.value} label={s.label} />
                    <div className="flex items-center gap-2">
                      <div className="h-1.5 w-24 overflow-hidden bg-[var(--bg-secondary)]" aria-hidden="true">
                        <div className="h-full bg-[var(--gold)]" style={{ width: (count / m.total) * 100 + "%" }} />
                      </div>
                      <span className="num text-[12px] text-[var(--text)]">{count}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          </Panel>
          <Panel title="Interview & offer volume">
            <div className="grid grid-cols-2 divide-x divide-[var(--border)]">
              <div className="p-4">
                <p className="num text-[22px] leading-none text-[var(--text)]">{m.interviewsCount}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">Interview rounds logged</p>
              </div>
              <div className="p-4">
                <p className="num text-[22px] leading-none text-[var(--text)]">{m.offersTableCount}</p>
                <p className="mt-1 text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">Offers recorded</p>
              </div>
            </div>
          </Panel>
          <Panel title="Outcomes">
            <ul className="divide-y divide-[var(--border)]">
              <li className="flex items-center justify-between px-3 py-2">
                <span className="text-[12.5px] text-[var(--text-secondary)]">Reached screening or further</span>
                <span className="num text-[12.5px] text-[var(--text)]">{m.screening} of {m.total}</span>
              </li>
              <li className="flex items-center justify-between px-3 py-2">
                <span className="text-[12.5px] text-[var(--text-secondary)]">Rejected after applying</span>
                <span className="num text-[12.5px] text-[var(--text)]">{m.rejected}</span>
              </li>
              <li className="flex items-center justify-between px-3 py-2">
                <span className="text-[12.5px] text-[var(--text-secondary)]">Currently interviewing</span>
                <span className="num text-[12.5px] text-[var(--text)]">{m.interviewed}</span>
              </li>
              <li className="flex items-center justify-between px-3 py-2">
                <span className="text-[12.5px] text-[var(--text-secondary)]">Active offers</span>
                <span className="num text-[12.5px] text-[var(--gold)]">{m.offersWon}</span>
              </li>
            </ul>
          </Panel>
        </div>
      )}

      {tab === "funnel" && (
        <Panel title="Conversion funnel">
          <div className="p-4">
            <ol className="space-y-3">
              {funnel.map((f, i) => (
                <li key={f.label} className="flex items-center gap-3">
                  <span className="w-24 shrink-0 text-[12px] text-[var(--text-secondary)]">{f.label}</span>
                  <div className="relative h-7 flex-1 overflow-hidden border border-[var(--border)] bg-[var(--bg-secondary)]">
                    <div
                      className={"h-full " + (i === funnel.length - 1 ? "bg-[var(--gold)]" : "bg-[var(--hover)] border-r border-[var(--border-strong)]")}
                      style={{ width: Math.max(2, f.pct) + "%" }}
                      aria-hidden="true"
                    />
                    <span className="num absolute inset-y-0 left-2.5 flex items-center text-[11px] text-[var(--text)]">
                      {f.value} <span className="ml-2 text-[var(--muted)]">{Math.round(f.pct)}%</span>
                    </span>
                  </div>
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[11px] leading-relaxed text-[var(--muted)]">
              Percentages are shares of all non-archived applications. A single application counts once per stage it has reached.
            </p>
          </div>
        </Panel>
      )}

      {tab === "breakdown" && (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
          <Panel title="By source">
            <BreakdownTable rows={sortedEntries(m.bySource)} />
          </Panel>
          <Panel title="By role">
            <BreakdownTable rows={sortedEntries(m.byRole)} />
          </Panel>
          <Panel title="By location">
            <BreakdownTable rows={sortedEntries(m.byLocation)} />
          </Panel>
        </div>
      )}
    </div>
  );
}

/* ============================ Chart primitives (dependency-free, terminal style) ============================ */

function BarChart({ data, max }: { data: { label: string; value: number }[]; max: number }) {
  return (
    <div className="p-3">
      <div className="flex h-36 items-end gap-1.5" role="img" aria-label="Bar chart of applications per week">
        {data.map((d, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col items-center gap-1">
            <span className="num text-[9px] text-[var(--muted)]">{d.value > 0 ? d.value : ""}</span>
            <div
              className="w-full border border-[var(--border-strong)] bg-[var(--hover)]"
              style={{ height: Math.max(2, (d.value / max) * 100) + "%", minHeight: d.value > 0 ? "4px" : "2px", background: d.value > 0 ? "var(--gold)" : "var(--hover)" }}
              aria-hidden="true"
            />
            <span className="num truncate text-[9px] text-[var(--muted)]">{d.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function BreakdownTable({ rows }: { rows: [string, number][] }) {
  const total = rows.reduce((s, [, n]) => s + n, 0);
  if (rows.length === 0) return <p className="px-3 py-8 text-center text-[12px] text-[var(--muted)]">No data.</p>;
  return (
    <table className="w-full text-[12.5px]">
      <tbody>
        {rows.map(([label, count]) => (
          <tr key={label} className="border-b border-[var(--border)] last:border-0">
            <th scope="row" className="max-w-[140px] truncate px-3 py-1.5 text-left font-normal text-[var(--text-secondary)]">{label}</th>
            <td className="px-3 py-1.5 text-right">
              <div className="inline-flex items-center gap-2">
                <div className="h-1.5 w-16 overflow-hidden bg-[var(--bg-secondary)]" aria-hidden="true">
                  <div className="h-full bg-[var(--gold)]" style={{ width: total ? (count / total) * 100 + "%" : 0 }} />
                </div>
                <span className="num text-[12px] text-[var(--text)]">{count}</span>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/* ============================ Helpers ============================ */

function countBy<T>(items: T[], key: (t: T) => string): Map<string, number> {
  const m = new Map<string, number>();
  for (const t of items) {
    const k = key(t);
    m.set(k, (m.get(k) ?? 0) + 1);
  }
  return m;
}

function sortedEntries(m: Map<string, number>, limit = 10): [string, number][] {
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, limit);
}
