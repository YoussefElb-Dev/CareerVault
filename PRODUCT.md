# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js 16 (App Router, static export), React 19, TypeScript strict, Tailwind CSS 4, Dexie/IndexedDB for all data, WebCrypto (PBKDF2) for credentials. The original request suggested Prisma/PostgreSQL/NextAuth, but this repository's build contract (CLAUDE.md) froze a local-first architecture before this pass: no server code, no API routes, everything persists in the user's own browser. "Finish this project" means completing that committed trajectory. — inferred from repo state.

## Users

Job seekers who want their search run like a professional operation. The brief names students and first-time job seekers as the bar for comprehensibility ("simple enough for a student or first-time job seeker"), while the tone targets anyone who wants Bloomberg/Linear-grade seriousness: employed professionals, career changers, and graduating students tracking many applications at once.

## Product Purpose

CareerVault is a private command center for the entire job search: applications, pipeline, interviews, contacts, offers, tasks, documents, follow-ups, and analytics in one workspace. Success means the user never loses track of a thread — every application has a status, a next action, a date, and a paper trail — and can answer "what is happening with my job search right now?" in seconds.

## Positioning

A personal career CRM with terminal-grade information density and local-first privacy: no servers, no accounts in the cloud, no tracking. Every record lives in the user's own browser and exports cleanly. Neighboring products (spreadsheets, job-trackers-as-a-service) either lack density or own your data.

## Operating Context

- A search spans weeks/months: dozens of applications, multiple interviews per application, recruiter contacts, follow-up cadences, offer deadlines that expire.
- Core rituals: save a posting, apply, log the application, schedule interviews, prepare (research, STAR stories, questions), follow up, compare offers, accept/decline.
- Users arrive with artifacts: resumes, cover letters, transcripts, certificates — versioned per role type.
- Demo workspace: realistic seed data with mixed statuses across companies like Microsoft, Google, Spotify, IBM, Salesforce, Notion, Figma, Adobe, Dropbox.

## Capabilities and Constraints

- Multi-step onboarding (basic info, career info, education, experience, skills, links, documents, preferences) with skip for optional sections.
- Dashboard: compact stats strip (applications, interviews, offers, response rate, follow-ups due), drag-and-drop pipeline across Saved → Applied → Screening → Interview → Final Interview → Offer (+ Rejected), List/Board/Timeline views.
- Application database: sortable/filterable/searchable table (14+ columns), column show/hide/reorder, saved views, bulk edit/archive/delete, CSV export, powerful filter clauses (AND/OR), detailed add/edit form, full detail workspace with activity timeline.
- Interview center with preparation tooling: types, rounds, checklist, questions to ask/asked, post-notes, confidence.
- Contact CRM linked to applications. Calendar (month/week/agenda) with events tied to applications. Follow-up system with overdue surfacing and completed/snoozed/skipped states. Task manager with types and due dates.
- Offer tracker with side-by-side comparison, total compensation, facts only (never advice on which offer is "best").
- Document vault: upload/versions/rename/download, categories, safe file restrictions.
- Analytics from real data only: rates, funnel conversions, time-to-response/interview/offer, source/role/location breakdowns. No fake metrics.
- Global search + command palette (Ctrl/Cmd+K), quick add menu, notifications.
- Settings: account, notifications, appearance (dark flagship, light, system), density, import/export (CSV applications, contacts, interviews; JSON backup; CSV import with column mapping + preview), keyboard shortcuts, danger zone.
- Constraints: static export only (no dynamic route segments — detail pages via query params), every component client-side, WCAG AA, no sensitive data collection (no SSN, bank details, government IDs, passwords beyond credentials).

## Brand Commitments

- Name: CareerVault. Monogram "CV".
- Voice: precise, factual, professional. "Your job search, run like a trading desk."
- Visual direction is binding and committed (CLAUDE.md "Black Financial Terminal" contract + globals.css tokens): near-black surfaces, thin 1px borders, restrained gold, compact density, Inter + JetBrains Mono, 2–8px radii. No gradients, glass, glows, decorative illustration, or AI-dashboard styling.

## Evidence on Hand

- Realistic seed data in src/lib/seed.ts (9 applications across mixed statuses, activities, 2 interviews, 3 contacts, 1 offer, 2 tasks, calendar events).
- Frozen design tokens and primitives in globals.css and src/components/ui/primitives.tsx.
- No testimonials, press, or invented metrics: none may be fabricated.

## Product Principles

1. Density with discipline — show a lot, decorate nothing.
2. Every control works; every number is real data.
3. Color is information (status, priority), never decoration; gold is spent like money.
4. The user owns their data: local-first, exportable, deletable.
5. Keyboard-first and accessible; a first-time seeker can still find everything in seconds.

## Accessibility & Inclusion

WCAG AA minimum: keyboard navigation, visible focus, semantic tables and labels, color never sole carrier of meaning, screen-reader support on interactive widgets.
