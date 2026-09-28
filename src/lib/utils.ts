import { clsx } from "clsx";

/* Small shared helpers used across the app. */

export function cx(...parts: (string | false | null | undefined)[]): string {
  return clsx(...parts);
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 0 || parts[0] === "") return "—";
  const first = parts[0][0] ?? "";
  const second = parts.length > 1 ? parts[parts.length - 1][0] ?? "" : "";
  return (first + second).toUpperCase();
}

export function formatMoney(n: number | null | undefined, type?: string): string {
  if (n === null || n === undefined) return "—";
  if (type === "hourly") return `$${n.toFixed(2)}/hr`;
  return `$${Intl.NumberFormat("en-US").format(n)}`;
}

export function salaryRange(
  min: number | null,
  max: number | null,
  type?: string,
): string {
  if (min == null && max == null) return "—";
  const t = type === "hourly" ? "/hr" : type === "contract" ? "/contract" : "";
  const fmt = (n: number) =>
    `$${Intl.NumberFormat("en-US").format(n)}${t}`;
  if (min != null && max != null) return `${fmt(min)}–${fmt(max)}`;
  if (min != null) return `${fmt(min)}+`;
  return fmt(max as number);
}

export function todayISO(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function pad(n: number): string {
  return String(n).padStart(2, "0");
}

export function isoOf(d: Date): string {
  return d.toISOString();
}

export function dateOf(iso: string): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function fmtDate(iso: string): string {
  const d = dateOf(iso);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export function fmtDateShort(iso: string): string {
  const d = dateOf(iso);
  if (!d) return "—";
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function daysBetween(aISO: string, bISO: string): number | null {
  const a = dateOf(aISO);
  const b = dateOf(bISO);
  if (!a || !b) return null;
  return Math.round((b.getTime() - a.getTime()) / 86_400_000);
}

export function relativeDue(iso: string): { label: string; overdue: boolean } {
  const d = dateOf(iso);
  if (!d) return { label: "—", overdue: false };
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(d);
  target.setHours(0, 0, 0, 0);
  const diff = Math.round(
    (target.getTime() - today.getTime()) / 86_400_000,
  );
  if (diff < 0) return { label: `${-diff}d overdue`, overdue: true };
  if (diff === 0) return { label: "Today", overdue: false };
  if (diff === 1) return { label: "Tomorrow", overdue: false };
  if (diff <= 7) return { label: `In ${diff}d`, overdue: false };
  return { label: fmtDateShort(iso), overdue: false };
}

export function toCSV(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) return "";
  const headers = Object.keys(rows[0]);
  const escape = (v: unknown) => {
    const s =
      v === null || v === undefined
        ? ""
        : Array.isArray(v)
          ? v.join("; ")
          : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [headers.join(",")];
  for (const row of rows) lines.push(headers.map((h) => escape(row[h])).join(","));
  return lines.join("\n");
}

export function downloadFile(
  filename: string,
  content: string | Blob,
  mime = "text/plain",
) {
  const blob =
    content instanceof Blob ? content : new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function sanitizeFilename(name: string): string {
  return name.replace(/[^\w.\- ]+/g, "_").slice(0, 120);
}

export function greeting(d = new Date()): string {
  const h = d.getHours();
  if (h < 5) return "Working late";
  if (h < 12) return "Good morning";
  if (h < 18) return "Good afternoon";
  return "Good evening";
}
