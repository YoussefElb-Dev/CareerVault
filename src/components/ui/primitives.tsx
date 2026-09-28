"use client";

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";

/* Minimal, dependency-free UI primitives in the terminal design language. */

export function Button({
  children,
  variant = "default",
  size = "md",
  className = "",
  ...props
}: {
  variant?: "default" | "primary" | "ghost" | "danger";
  size?: "xs" | "sm" | "md";
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const sizeCls =
    size === "xs"
      ? "h-6 px-2 text-[11px]"
      : size === "sm"
        ? "h-7 px-2.5 text-xs"
        : "h-8 px-3 text-[13px]";
  const variantCls =
    variant === "primary"
      ? "bg-[var(--gold)] text-[#080a0b] hover:bg-[var(--gold-bright)] border-transparent font-medium"
      : variant === "danger"
        ? "bg-transparent text-[var(--negative)] hover:bg-[color-mix(in_srgb,var(--negative)_10%,transparent)] border-[color-mix(in_srgb,var(--negative)_40%,transparent)]"
        : variant === "ghost"
          ? "bg-transparent hover:bg-[var(--hover)] border-transparent"
          : "bg-[var(--card)] hover:bg-[var(--hover)] border-[var(--border)] text-[var(--text)]";
  return (
    <button
      className={`inline-flex items-center justify-center gap-1.5 rounded-[4px] border transition-colors disabled:opacity-50 disabled:pointer-events-none ${sizeCls} ${variantCls} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Input({
  className = "",
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 text-[13px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--gold)] focus-visible:outline-none ${className}`}
      {...props}
    />
  );
}

export function Textarea({
  className = "",
  ...props
}: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-[4px] border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 py-2 text-[13px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--gold)] focus-visible:outline-none ${className}`}
      {...props}
    />
  );
}

export function Select({
  className = "",
  children,
  ...props
}: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-8 w-full rounded-[4px] border border-[var(--border)] bg-[var(--bg-secondary)] px-2 text-[13px] text-[var(--text)] focus:border-[var(--gold)] focus-visible:outline-none ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({
  children,
  className = "",
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={`mb-1 block text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-secondary)] ${className}`}
      {...props}
    >
      {children}
    </label>
  );
}

export function Field({
  label,
  children,
  hint,
  className = "",
}: {
  label: string;
  children: ReactNode;
  hint?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      <Label>{label}</Label>
      {children}
      {hint ? <p className="mt-1 text-[11px] text-[var(--muted)]">{hint}</p> : null}
    </div>
  );
}

/* Status dot + label, color never alone (dot + text label always shown) */
export function StatusPill({ status, label }: { status: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-[11px]">
      <span
        aria-hidden="true"
        className="inline-block size-[7px] rounded-full"
        style={{ background: statusColor(status) }}
      />
      <span className="text-[var(--text-secondary)]">{label}</span>
    </span>
  );
}

export function statusColor(status: string): string {
  switch (status) {
    case "offer":
    case "accepted":
    case "done":
      return "var(--positive)";
    case "rejected":
    case "declined":
    case "expired":
      return "var(--negative)";
    case "interview":
    case "final-interview":
      return "var(--gold)";
    case "screening":
    case "saved":
      return "var(--info)";
    case "withdrawn":
      return "var(--muted)";
    default:
      return "var(--text-secondary)";
  }
}

export function PriorityFlag({ priority }: { priority: string }) {
  const label =
    priority === "dream" ? "Dream" : priority === "high" ? "High" : priority === "low" ? "Low" : "Normal";
  const color =
    priority === "dream"
      ? "var(--gold)"
      : priority === "high"
        ? "var(--negative)"
        : "var(--muted)";
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-[var(--text-secondary)]">
      <span aria-hidden="true" style={{ color }} className="leading-none">
        ▲
      </span>
      {label}
    </span>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center gap-2 border border-dashed border-[var(--border)] px-6 py-10 text-center">
      <p className="text-sm font-medium text-[var(--text)]">{title}</p>
      <p className="max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">{body}</p>
      {action ? <div className="mt-2">{action}</div> : null}
    </div>
  );
}

export function SkeletonRows({ rows = 6 }: { rows?: number }) {
  return (
    <div className="divide-y divide-[var(--border)]" aria-hidden="true">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-4 px-3 py-2.5">
          <div className="h-3 w-40 animate-pulse rounded-[2px] bg-[var(--hover)]" />
          <div className="h-3 w-24 animate-pulse rounded-[2px] bg-[var(--hover)]" />
          <div className="h-3 w-16 animate-pulse rounded-[2px] bg-[var(--hover)]" />
        </div>
      ))}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    // focus trap: focus first focusable
    const t = setTimeout(() => {
      ref.current
        ?.querySelector<HTMLElement>("input,select,textarea,button")
        ?.focus();
    }, 30);
    return () => {
      document.removeEventListener("keydown", onKey);
      clearTimeout(t);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-black/70 p-4 pt-[10vh]">
      <div
        aria-hidden="true"
        className="fixed inset-0"
        onClick={onClose}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 w-full ${wide ? "max-w-3xl" : "max-w-lg"} rounded-[8px] border border-[var(--border-strong)] bg-[var(--elevated)] shadow-2xl`}
      >
        <header className="flex items-center justify-between border-b border-[var(--border)] px-4 py-3">
          <h2 className="text-[13px] font-semibold text-[var(--text)]">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-[3px] p-1 text-[var(--muted)] hover:bg-[var(--hover)] hover:text-[var(--text)]"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>
        <div className="px-4 py-4">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel = "Delete",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="mb-4 text-[13px] leading-relaxed text-[var(--text-secondary)]">{body}</p>
      <div className="flex justify-end gap-2">
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button variant="danger" onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </div>
    </Modal>
  );
}

export function Checkbox({
  checked,
  onChange,
  label,
  className = "",
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  className?: string;
}) {
  return (
    <label className={`inline-flex cursor-pointer items-center gap-2 text-[12.5px] text-[var(--text-secondary)] ${className}`}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="size-[15px] cursor-pointer appearance-none rounded-[3px] border border-[var(--border-strong)] bg-[var(--bg-secondary)] checked:border-[var(--gold)] checked:bg-[var(--gold)] checked:bg-[url('data:image/svg+xml;utf8,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 24 24%22 fill=%22none%22 stroke=%22%23080a0b%22 stroke-width=%223%22><path d=%22M20 6 9 17l-5-5%22/></svg>')] checked:bg-[length:11px] checked:bg-center checked:bg-no-repeat focus-visible:outline-1 focus-visible:outline-[var(--gold)]"
      />
      {label}
    </label>
  );
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: { id: string; label: string }[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div
      role="tablist"
      className="flex items-center gap-0 overflow-x-auto border-b border-[var(--border)]"
    >
      {tabs.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-selected={active === t.id}
          onClick={() => onChange(t.id)}
          className={`whitespace-nowrap border-b-2 px-3 py-2 text-[12.5px] transition-colors ${
            active === t.id
              ? "border-[var(--gold)] text-[var(--text)]"
              : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text)]"
          }`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
