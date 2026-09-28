"use client";

/* Help - how the workspace works, written for a first-time job seeker.
   Typography only; no illustrations (design contract). */

import Link from "next/link";
import { PageHeader, Panel } from "@/components/ui/page-bits";

export default function HelpPage() {
  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Help"
        sub="How CareerVault works — and the order to do things in."
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <Panel title="The idea in one paragraph">
          <div className="p-4">
            <p className="text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              CareerVault is a private command center for your job search. Everything you
              record — applications, interviews, contacts, offers, tasks, documents — lives
              in this browser only. There is no server, no account in the cloud, and no
              tracking. Each application carries a status, a next action, a date, and a
              paper trail, so you can always answer “what is happening with my search
              right now?” in seconds.
            </p>
          </div>
        </Panel>

        <Panel title="Start here">
          <ol className="divide-y divide-[var(--border)]">
            {[
              ["Create your account", "Pick an email and password. They are stored (hashed) in this browser only. Use “Try the demo workspace” on the sign-in screen to explore with sample data first."],
              ["Finish onboarding", "Eight short steps: basics, career targets, education, experience, skills, links, documents, preferences. Every optional step can be skipped."],
              ["Save postings as you find them", "Use Quick Add → Add Application. Status “Saved” is your to-apply queue; fill in details as you learn them."],
              ["Apply, then log it", "Set status to Applied with the date. The pipeline board on Home shows everything moving at once."],
              ["Never lose a thread", "Every application has a Next action and a Follow-up date. Home surfaces follow-ups due in the next 48 hours, in red when overdue."],
            ].map(([t, d], i) => (
              <li key={t} className="flex items-start gap-3 px-3 py-2.5">
                <span className="num mt-px shrink-0 text-[12px] text-[var(--gold)]">{String(i + 1).padStart(2, "0")}</span>
                <div>
                  <p className="text-[12.5px] text-[var(--text)]">{t}</p>
                  <p className="mt-0.5 text-[11.5px] leading-relaxed text-[var(--muted)]">{d}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel title="Where things live">
          <table className="w-full text-[12.5px]">
            <tbody>
              {[
                ["Home", "Dashboard: stats, pipeline board (drag to change status), follow-ups, upcoming interviews.", "/home"],
                ["Applications", "The database: table / board / timeline, filters, saved views, CSV export, full detail per application.", "/applications"],
                ["Calendar", "Month, week, and agenda views. Interviews, tasks, follow-ups, and your own events in one feed.", "/calendar"],
                ["Interviews", "Every round with prep checklist, questions to ask, questions asked, post-notes, confidence.", "/interviews"],
                ["Contacts", "A small CRM: recruiters, hiring managers, referrals — linked to applications.", "/contacts"],
                ["Offers", "Packages with full compensation facts, deadlines, and side-by-side comparison.", "/offers"],
                ["Tasks", "The small moves: apply, follow up, prepare, thank-you notes.", "/tasks"],
                ["Documents", "Resumes, cover letters, transcripts, certificates — stored in this browser, downloadable anytime.", "/documents"],
                ["Analytics", "Rates, funnel, timing, and breakdowns computed from your real records only.", "/analytics"],
                ["Search", "One query across everything (also Ctrl/Cmd+K anywhere).", "/search"],
              ].map(([name, desc, href]) => (
                <tr key={name} className="border-b border-[var(--border)] last:border-0">
                  <th scope="row" className="px-3 py-2 text-left align-top">
                    <Link href={href} className="text-[12.5px] font-medium text-[var(--text)] hover:text-[var(--gold)]">{name}</Link>
                  </th>
                  <td className="px-3 py-2 align-top text-[11.5px] leading-relaxed text-[var(--text-secondary)]">{desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Keyboard & controls">
          <div className="p-4">
            <ul className="space-y-2 text-[12.5px] text-[var(--text-secondary)]">
              <li className="flex items-center gap-2">
                <span className="kbd">Ctrl / Cmd + K</span>
                <span>Command palette — search everything, jump anywhere, quick-add.</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="kbd">Esc</span>
                <span>Closes any overlay.</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="kbd">Tab</span>
                <span>Every control is reachable by keyboard; focus shows as a gold outline.</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="kbd">Drag</span>
                <span>Pipeline cards move between stages by drag on Home and Applications → Board.</span>
              </li>
            </ul>
            <p className="mt-3 text-[11.5px] leading-relaxed text-[var(--muted)]">
              Status colors never carry meaning alone — every status is a dot plus a text label.
            </p>
          </div>
        </Panel>

        <Panel title="Your data & privacy">
          <div className="p-4">
            <ul className="space-y-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              <li>• All records live in this browser’s IndexedDB. Clearing site data deletes them permanently.</li>
              <li>• Export a full JSON backup from <Link href="/settings#import-export" className="text-[var(--info)] hover:underline">Settings → Import / Export</Link> regularly; restore it on any machine from the same tab.</li>
              <li>• CSV export exists for applications, contacts, interviews, and offers — files download locally, nothing is uploaded.</li>
              <li>• Documents are stored as files in the vault, with type and size limits. They never leave the browser except when you download them.</li>
              <li>• CareerVault never asks for government IDs, bank details, or passwords to other sites.</li>
            </ul>
          </div>
        </Panel>

        <Panel title="Conventions worth knowing">
          <div className="p-4">
            <ul className="space-y-2 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              <li>• <span className="text-[var(--text)]">Status flow:</span> Saved → Applied → Screening → Interview → Final Interview → Offer (plus Rejected / Withdrawn). Set it from the board, the table, or the detail page.</li>
              <li>• <span className="text-[var(--text)]">Dates:</span> application dates are the day you applied; follow-ups drive the “Follow-ups due” number; interview dates also appear on the calendar automatically.</li>
              <li>• <span className="text-[var(--text)]">Archive:</span> finished threads can be archived instead of deleted — they leave the board but stay searchable via the Archived toggle on Applications.</li>
              <li>• <span className="text-[var(--text)]">Offers:</span> the comparison shows facts only. It never tells you which offer is “best” — that decision is yours.</li>
              <li>• <span className="text-[var(--text)]">Analytics:</span> every number is computed from records you entered. Nothing is estimated, sampled, or invented.</li>
            </ul>
          </div>
        </Panel>

        <Panel title="Troubleshooting">
          <div className="p-4">
            <ul className="space-y-3 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              <li>
                <p className="text-[var(--text)]">Forgot your password?</p>
                <p>Use “Forgot password?” on the sign-in screen — it verifies the current password locally and sets a new one. There is no email recovery because there is no server.</p>
              </li>
              <li>
                <p className="text-[var(--text)]">Signed out unexpectedly?</p>
                <p>Sessions last 30 days in this browser. Private/incognito windows keep data only until the window closes.</p>
              </li>
              <li>
                <p className="text-[var(--text)]">Data looks missing?</p>
                <p>Check you are in the same browser and not a private window. If you cleared site storage, restore from your latest JSON backup.</p>
              </li>
              <li>
                <p className="text-[var(--text)]">Want a fresh start?</p>
                <p><Link href="/settings" className="text-[var(--info)] hover:underline">Settings → Danger zone</Link> can delete all applications or wipe the whole workspace while keeping the account.</p>
              </li>
            </ul>
          </div>
        </Panel>
      </div>
    </div>
  );
}
