@AGENTS.md

# CareerVault — Build Contract (READ FULLY BEFORE WRITING CODE)

## What this is
A local-first job application tracker. Static export (`output: 'export'`) — **no server code, no API routes, no dynamic server functions**. All data in IndexedDB via Dexie. Next.js 16, React 19, Tailwind 4, TypeScript strict.

## Architecture (FROZEN — do not modify these files)
- `src/lib/types.ts` — all entity types (Application, Interview, Contact, Offer, Task, Document, CalendarEvent, Profile, Education, Experience, Skill, Certification, LinkItem, Activity, Settings, SavedView, TagDef)
- `src/lib/db.ts` — Dexie instance `db` with tables
- `src/lib/auth.ts` — createUser/authenticate/resetPassword/createSession/getSession/signOut/newId/hashPassword/exportAll
- `src/lib/hooks.ts` — useUserId/useProfile/useApplications/useTable/useApplication (dexie-react-hooks)
- `src/lib/constants.ts` — STATUSES, STATUS_ORDER, PIPELINE_STAGES, PRIORITIES, SOURCES, INTERVIEW_TYPES, RELATIONSHIP_TYPES, TASK_TYPES, DOCUMENT_CATEGORIES, EMPLOYMENT_TYPES, EVENT_TYPES, PREP_CHECKLIST_ITEMS, STATUS_COLORS, ACTIVITY_TYPES
- `src/lib/utils.ts` — cx, initialsOf, formatMoney, salaryRange, todayISO, fmtDate, fmtDateShort, daysBetween, relativeDue, toCSV, downloadFile, sanitizeFilename, greeting
- `src/lib/seed.ts` — seedDemoData(userId)
- `src/components/ui/primitives.tsx` — Button, Input, Textarea, Select, Label, Field, StatusPill, statusColor, PriorityFlag, EmptyState, SkeletonRows, Modal, ConfirmDialog, Checkbox, Tabs
- `src/components/shell/AppShell.tsx` — AppShellProvider + useAppShell() → { userId, user, profile, ready, theme, setTheme, toasts, toast(msg, tone), signOutAndRedirect }
- `src/components/shell/AppShellChrome.tsx` — rail + context panel + command bar + palette (already built)

**Import them; NEVER rewrite or edit them.** If something you need is missing, define it locally in your own component file.

## Design language — BLACK FINANCIAL TERMINAL (violations = rejection)
This must feel like Bloomberg/Linear-grade professional software. NOT an AI dashboard.

**Palette (CSS vars — always use `var(--…)`):**
- Backgrounds: `--bg` #080A0B, `--bg-secondary` #0D1012, `--card` #111416, `--elevated` #15191C, `--hover` #1A1F23
- Border: `--border` #24292D, `--border-strong` #2E3439 — thin 1px borders everywhere
- Text: `--text` #F4F4F2, `--text-secondary` #9EA3A8, `--muted` #686E73
- Accent: `--gold` #D5AE57 (SPARINGLY — active states, primary CTA, key numbers only), `--gold-bright` #E5C36E hover
- Status: `--positive` #48B982, `--negative` #D86464, `--info` #5E8EC9

**Rules:**
- Border radius: 2-4px data surfaces, 6px inputs/buttons (primitives already do this), 8px modals. NEVER rounded-2xl cards.
- NO gradients, NO glassmorphism/backdrop-blur, NO glows, NO decorative illustrations, NO photos, NO rounded icon-chips.
- Typography: Inter (body 13-14px, labels 11px uppercase tracked), JetBrains Mono via `.num` class for all numbers/dates/ids. Use `.eyebrow` for section labels.
- Density: compact rows (py-1 to py-1.5), tight gaps, tables are the default. Stat cells = small number + tiny label, inline, not big cards.
- Empty states: typography only (use primitives EmptyState). No illustrations.
- Color never carries meaning alone — always dot/text/label together (StatusPill does this).
- Motion: none beyond color transitions. No entrance animations.
- Icons: inline SVG stroke icons 14-16px, stroke 1.7, only where functional.

**Layout inside pages:** full-bleed content area, `p-4 md:p-6`. Tables: `<table class="w-full text-[12.5px]">` with `.cell` rows. Column headers: 10px uppercase muted.

## Data access pattern (every page)
```tsx
"use client";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
// const { userId } = useAppShell();
// const apps = useTable<Application>("applications", userId);
```
- Reads: `useTable<T>(tableName, userId)` or `useLiveQuery` from dexie-react-hooks directly.
- Writes: `await db.applications.add(...)` / `.update(id, {...})` / `.delete(id)` — always set `userId`, ids via `newId("app")` from `@/lib/auth`.
- Dates: ISO strings. Empty = `""` (never null for strings).
- After writes, Dexie live queries auto-refresh — no manual state sync needed.
- Toast feedback: `toast("Saved", "success")` from useAppShell.

## Static export constraints
- Every page/component starts with `"use client"`.
- No `next/image`, no cookies/headers, no server actions, no API routes, no dynamic route segments.
- URL search params: use `useSearchParams()` from next/navigation.

## Accessibility floor (WCAG AA)
- Real `<button>`, `<label htmlFor>`, `aria-*` on interactive widgets, `role="dialog"` (primitives handle modals), visible focus (global gold outline exists).
- Tables: real `<th scope="col">`.
- All keyboard operable. Escape closes overlays.

## Verify before finishing
Run: `npx tsc --noEmit` — must pass with ZERO errors. Fix everything you broke. Do not run `npm run build` (integration runs it later).
