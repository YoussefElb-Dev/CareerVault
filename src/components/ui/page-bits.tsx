"use client";

/* Shared page-level building blocks for CareerVault pages.
   Complements primitives.tsx (frozen) without editing it. */

import type { ReactNode } from "react";
import { useSearchParams as useNextSearchParams } from "next/navigation";
import { Suspense } from "react";
import { cx } from "@/lib/utils";

/* ---------- Page header: title + optional right-side actions ---------- */

export function PageHeader({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        <h1 className="text-[15px] font-semibold tracking-tight text-[var(--text)]">{title}</h1>
        {sub ? <p className="mt-0.5 text-[12px] text-[var(--text-secondary)]">{sub}</p> : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

/* ---------- Compact inline stats strip (financial-terminal style) ---------- */

export function StatCell({ label, value, hint, onClick }: { label: string; value: string; hint?: string; onClick?: () => void }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={cx(
        "flex min-w-[104px] flex-col gap-0.5 border-l border-[var(--border)] px-3 py-2 text-left first:border-l-0",
        onClick && "cursor-pointer hover:bg-[var(--hover)]",
      )}
    >
      <span className="num text-[15px] leading-none text-[var(--text)]">{value}</span>
      <span className="text-[10px] uppercase tracking-[0.08em] text-[var(--muted)]">{label}</span>
      {hint ? <span className="text-[10px] text-[var(--muted)]">{hint}</span> : null}
    </Tag>
  );
}

export function StatStrip({ children }: { children: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap overflow-x-auto border-y border-[var(--border)] bg-[var(--card)]">
      {children}
    </div>
  );
}

/* ---------- Panel: bordered section container ---------- */

export function Panel({ title, actions, children, className }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cx("border border-[var(--border)] bg-[var(--card)]", className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 border-b border-[var(--border)] px-3 py-2">
          <p className="eyebrow">{title}</p>
          {actions}
        </header>
      )}
      <div>{children}</div>
    </section>
  );
}

/* ---------- Query-param page wrapper (Suspense-safe for static export) ---------- */

export function QueryPage({ render }: { render: (params: Record<string, string>) => ReactNode }) {
  const sp = useNextSearchParams();
  const obj: Record<string, string> = {};
  sp.forEach((v, k) => { obj[k] = v; });
  return render(obj);
}

export function SuspenseQueryPage({ render }: { render: (params: Record<string, string>) => ReactNode }) {
  return (
    <Suspense fallback={<div className="p-4 text-[12px] text-[var(--muted)]">Loading…</div>}>
      <QueryPage render={render} />
    </Suspense>
  );
}

/* ---------- View switcher (List / Board / Timeline) ---------- */

export function ViewSwitcher({ views, active, onChange }: { views: { id: string; label: string }[]; active: string; onChange: (id: string) => void }) {
  return (
    <div role="tablist" aria-label="View" className="inline-flex overflow-hidden rounded-[4px] border border-[var(--border)]">
      {views.map((v) => (
        <button
          key={v.id}
          role="tab"
          aria-selected={active === v.id}
          onClick={() => onChange(v.id)}
          className={cx(
            "px-2.5 py-1 text-[11.5px] transition-colors",
            active === v.id
              ? "bg-[var(--gold)] font-medium text-[#080a0b]"
              : "text-[var(--text-secondary)] hover:bg-[var(--hover)] hover:text-[var(--text)]",
          )}
        >
          {v.label}
        </button>
      ))}
    </div>
  );
}

/* ---------- Ternary inline text ---------- */

export function textOrDash(v: string | null | undefined): string {
  const s = (v ?? "").toString().trim();
  return s.length ? s : "—";
}

/* ---------- Link that renders as a subtle button ---------- */

export function LinkButton({ href, children, onClick }: { href: string; children: ReactNode; onClick?: () => void }) {
  return (
    <a
      href={href}
      onClick={onClick}
      className="inline-flex h-7 items-center gap-1.5 rounded-[4px] border border-[var(--border)] bg-[var(--card)] px-2.5 text-xs text-[var(--text)] transition-colors hover:bg-[var(--hover)]"
    >
      {children}
    </a>
  );
}
