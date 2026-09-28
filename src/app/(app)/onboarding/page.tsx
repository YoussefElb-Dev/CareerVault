"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { db } from "@/lib/db";
import { newId } from "@/lib/auth";
import { Button, Input, Label, Select, Checkbox, EmptyState } from "@/components/ui/primitives";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { EMPLOYMENT_TYPES } from "@/lib/constants";
import type { Education, Experience, Skill, LinkItem, Profile } from "@/lib/types";

const STEPS = [
  { id: 0, title: "Basic information", sub: "How recruiters reach you." },
  { id: 1, title: "Career information", sub: "What you are looking for next." },
  { id: 2, title: "Education", sub: "Schools, degrees, and dates." },
  { id: 3, title: "Experience", sub: "Roles you have held." },
  { id: 4, title: "Skills", sub: "What you bring to the work." },
  { id: 5, title: "Links", sub: "Where your work lives online." },
  { id: 6, title: "Documents", sub: "Upload resumes and letters." },
  { id: 7, title: "Preferences", sub: "Salary, company size, mobility." },
] as const;

const TIME_ZONES = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "America/Anchorage", "Pacific/Honolulu", "Europe/London", "Europe/Berlin",
  "Asia/Tokyo", "Asia/Singapore", "Australia/Sydney", "UTC",
];

export default function OnboardingPage() {
  const router = useRouter();
  const { userId, profile, ready } = useAppShell();

  /* Auth guard (top-level hook discipline) */
  useEffect(() => {
    if (ready && !userId) router.replace("/signin");
  }, [ready, userId, router]);

  if (!ready || !userId || !profile) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="eyebrow">Loading profile…</div>
      </div>
    );
  }

  /* Remount the flow whenever the persisted profile changes so the form
     hydrates from props instead of syncing via effect. */
  const flowKey = profile.id + ":" + profile.onboardingStep + ":" + profile.updatedAt;
  return <OnboardingFlow key={flowKey} userId={userId} profile={profile} />;
}

function OnboardingFlow({ userId, profile }: { userId: string; profile: Profile }) {
  const router = useRouter();
  const { toast } = useAppShell();
  const [step, setStep] = useState(() => Math.min(profile.onboardingStep, 7));
  const [busy, setBusy] = useState(false);

  const [f, setF] = useState(() => ({
    firstName: profile.firstName, lastName: profile.lastName,
    preferredName: profile.preferredName, email: profile.email, phone: profile.phone,
    city: profile.city, state: profile.state, country: profile.country,
    timeZone: profile.timeZone, currentStatus: profile.currentStatus,
    targetTitles: profile.targetTitles.join(", "), industries: profile.industries.join(", "),
    employmentTypes: profile.employmentTypes,
    preferredLocations: profile.preferredLocations.join(", "),
    remotePreference: profile.remotePreference,
    minSalary: profile.minSalary?.toString() ?? "", desiredSalary: profile.desiredSalary?.toString() ?? "",
    preferredIndustries: profile.industries.join(", "),
    preferredCompanySize: profile.preferredCompanySize,
    travelWillingness: profile.travelWillingness,
    relocationWillingness: profile.relocationWillingness,
  }));

  const [docs, setDocs] = useState<{ id: string; label: string; file: File | null }[]>([]);
  const education = useTable<Education>("education", userId);
  const experiences = useTable<Experience>("experiences", userId);
  const skills = useTable<Skill>("skills", userId);
  const links = useTable<LinkItem>("links", userId);

  function splitList(v: string): string[] {
    return v.split(",").map((s) => s.trim()).filter(Boolean);
  }

  async function persistStep(nextStep: number, completed: boolean) {
    if (!userId) return;
    const rows = await db.profiles.where("userId").equals(userId).toArray();
    const p = rows[0];
    if (!p) return;
    await db.profiles.update(p.id, {
      firstName: f.firstName.trim(),
      lastName: f.lastName.trim(),
      preferredName: f.preferredName.trim(),
      email: f.email, phone: f.phone, city: f.city, state: f.state,
      country: f.country, timeZone: f.timeZone,
      currentStatus: f.currentStatus as Profile["currentStatus"],
      targetTitles: splitList(f.targetTitles),
      industries: splitList(f.preferredIndustries || f.industries),
      employmentTypes: f.employmentTypes,
      preferredLocations: splitList(f.preferredLocations),
      remotePreference: f.remotePreference as Profile["remotePreference"],
      minSalary: f.minSalary ? Number(f.minSalary) : null,
      desiredSalary: f.desiredSalary ? Number(f.desiredSalary) : null,
      preferredCompanySize: f.preferredCompanySize,
      travelWillingness: f.travelWillingness,
      relocationWillingness: f.relocationWillingness,
      onboardingStep: nextStep,
      onboardingCompleted: completed,
      updatedAt: new Date().toISOString(),
    });
  }

  async function saveDocs() {
    if (!userId) return;
    for (const d of docs) {
      if (!d.file) continue;
      const lower = d.label.toLowerCase();
      const category = lower.includes("resume") ? "resume"
        : lower.includes("cover") ? "cover-letter"
        : lower.includes("transcript") ? "transcript"
        : lower.includes("certificate") ? "certificate"
        : "portfolio";
      await db.documents.add({
        id: newId("doc"), userId, filename: d.file.name, category: category as "resume",
        versionLabel: "v1", mimeType: d.file.type, size: d.file.size,
        uploadDate: new Date().toISOString(), lastUsed: "", applicationIds: [],
        blob: d.file,
      });
    }
  }

  async function next() {
    setBusy(true);
    if (step === 6) await saveDocs();
    if (step === 7) {
      await persistStep(7, true);
      toast("Profile set up. Welcome to CareerVault.", "success");
      router.push("/home");
      setBusy(false);
      return;
    }
    await persistStep(step + 1, false);
    setStep((s) => Math.min(s + 1, 7));
    setBusy(false);
  }

  async function back() {
    await persistStep(step - 1, false);
    setStep((s) => Math.max(0, s - 1));
  }

  async function skip() {
    if (step === 7) {
      await persistStep(7, true);
      router.push("/home");
      return;
    }
    await persistStep(step + 1, false);
    setStep((s) => Math.min(s + 1, 7));
  }

  const s = STEPS[step];

  return (
    <div className="mx-auto max-w-[760px] px-4 py-8 md:px-6">
      <div className="mb-6 flex items-end justify-between gap-4">
        <div>
          <h1 className="text-lg font-semibold tracking-tight text-[var(--text)]">Set up your vault</h1>
          <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{s.sub} Saved to this browser only.</p>
        </div>
        <p className="num text-xs text-[var(--muted)]">{step + 1} / 8</p>
      </div>

      <ol className="mb-6 flex gap-1.5" aria-label="Onboarding progress">
        {STEPS.map((st) => (
          <li key={st.id} className="flex-1">
            <button
              onClick={() => setStep(st.id)}
              aria-label={st.title}
              aria-current={step === st.id ? "step" : undefined}
              className={
                st.id < step ? "h-1.5 w-full rounded-[2px] bg-[var(--gold)]"
                : st.id === step ? "h-1.5 w-full rounded-[2px] bg-[var(--gold-bright)]"
                : "h-1.5 w-full rounded-[2px] bg-[var(--border-strong)]"
              }
            />
          </li>
        ))}
      </ol>

      <section className="border border-[var(--border)] bg-[var(--card)] p-4 md:p-5">
        {step === 0 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Fld label="First name"><Input id="ob-first" value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} autoComplete="given-name" /></Fld>
            <Fld label="Last name"><Input id="ob-last" value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} autoComplete="family-name" /></Fld>
            <Fld label="Preferred name"><Input id="ob-pref" value={f.preferredName} onChange={(e) => setF({ ...f, preferredName: e.target.value })} /></Fld>
            <Fld label="Email"><Input id="ob-email" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" /></Fld>
            <Fld label="Phone"><Input id="ob-phone" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" /></Fld>
            <Fld label="City"><Input id="ob-city" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} /></Fld>
            <Fld label="State / Region"><Input id="ob-state" value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} /></Fld>
            <Fld label="Country"><Input id="ob-country" value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} /></Fld>
            <Fld label="Time zone">
              <Select id="ob-tz" value={f.timeZone} onChange={(e) => setF({ ...f, timeZone: e.target.value })}>
                <option value="">Select time zone</option>
                {TIME_ZONES.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
              </Select>
            </Fld>
          </div>
        )}

        {step === 1 && (
          <div className="space-y-3">
            <Fld label="Current status">
              <Select value={f.currentStatus} onChange={(e) => setF({ ...f, currentStatus: e.target.value as Profile["currentStatus"] })} id="ob-status">
                <option value="">Select status</option>
                <option value="student">Student</option>
                <option value="employed">Employed</option>
                <option value="unemployed">Unemployed</option>
                <option value="freelancer">Freelancer</option>
                <option value="recent-graduate">Recent graduate</option>
              </Select>
            </Fld>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Fld label="Target job titles" hint="Comma-separated">
                <Input value={f.targetTitles} onChange={(e) => setF({ ...f, targetTitles: e.target.value })} placeholder="Software Engineer, Data Analyst" />
              </Fld>
              <Fld label="Industries" hint="Comma-separated">
                <Input value={f.industries} onChange={(e) => setF({ ...f, industries: e.target.value })} placeholder="Technology, Finance" />
              </Fld>
              <Fld label="Preferred locations" hint="Comma-separated">
                <Input value={f.preferredLocations} onChange={(e) => setF({ ...f, preferredLocations: e.target.value })} placeholder="New York, Remote" />
              </Fld>
              <Fld label="Remote preference">
                <Select value={f.remotePreference} onChange={(e) => setF({ ...f, remotePreference: e.target.value as Profile["remotePreference"] })} id="ob-remote">
                  <option value="">Select</option>
                  <option value="remote">Remote</option>
                  <option value="hybrid">Hybrid</option>
                  <option value="onsite">On-site</option>
                  <option value="flexible">Flexible</option>
                </Select>
              </Fld>
            </div>
            <fieldset>
              <legend className="mb-1 text-[11px] font-medium uppercase tracking-[0.04em] text-[var(--text-secondary)]">Employment types</legend>
              <div className="flex flex-wrap gap-x-4 gap-y-1.5">
                {EMPLOYMENT_TYPES.map((t) => (
                  <Checkbox
                    key={t}
                    label={t}
                    checked={f.employmentTypes.includes(t)}
                    onChange={(v) => setF({ ...f, employmentTypes: v ? [...f.employmentTypes, t] : f.employmentTypes.filter((x) => x !== t) })}
                  />
                ))}
              </div>
            </fieldset>
          </div>
        )}

        {step === 2 && <EducationRows rows={education ?? []} userId={userId} />}
        {step === 3 && <ExperienceRows rows={experiences ?? []} userId={userId} />}
        {step === 4 && <SkillRows rows={skills ?? []} userId={userId} />}
        {step === 5 && <LinkRows rows={links ?? []} userId={userId} />}

        {step === 6 && (
          <DocUpload docs={docs} setDocs={setDocs} />
        )}

        {step === 7 && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Fld label="Minimum salary"><Input type="number" value={f.minSalary} onChange={(e) => setF({ ...f, minSalary: e.target.value })} placeholder="60000" /></Fld>
            <Fld label="Desired salary"><Input type="number" value={f.desiredSalary} onChange={(e) => setF({ ...f, desiredSalary: e.target.value })} placeholder="90000" /></Fld>
            <Fld label="Preferred industries" hint="Comma-separated">
              <Input value={f.preferredIndustries} onChange={(e) => setF({ ...f, preferredIndustries: e.target.value })} />
            </Fld>
            <Fld label="Preferred company size">
              <Select value={f.preferredCompanySize} onChange={(e) => setF({ ...f, preferredCompanySize: e.target.value })} id="ob-size">
                <option value="">Select</option>
                <option value="Startup (1-50)">Startup (1–50)</option>
                <option value="Mid-size (51-500)">Mid-size (51–500)</option>
                <option value="Enterprise (500+)">Enterprise (500+)</option>
              </Select>
            </Fld>
            <Fld label="Travel willingness">
              <Select value={f.travelWillingness} onChange={(e) => setF({ ...f, travelWillingness: e.target.value })} id="ob-travel">
                <option value="">Select</option>
                <option value="No travel">No travel</option>
                <option value="Occasional">Occasional</option>
                <option value="Frequent">Frequent</option>
              </Select>
            </Fld>
            <Fld label="Relocation willingness">
              <Select value={f.relocationWillingness} onChange={(e) => setF({ ...f, relocationWillingness: e.target.value })} id="ob-reloc">
                <option value="">Select</option>
                <option value="Not willing">Not willing</option>
                <option value="Open to it">Open to it</option>
                <option value="Actively looking">Actively looking</option>
              </Select>
            </Fld>
            <p className="col-span-full text-[11px] text-[var(--muted)]">Notification preferences are managed in Settings → Notifications.</p>
          </div>
        )}
      </section>

      <div className="mt-4 flex items-center justify-between">
        <Button variant="ghost" onClick={back} disabled={step === 0 || busy}>Back</Button>
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={skip} disabled={busy}>{step === 7 ? "Skip to dashboard" : "Skip this step"}</Button>
          <Button variant="primary" onClick={next} disabled={busy}>{step === 7 ? "Finish setup" : "Continue"}</Button>
        </div>
      </div>
    </div>
  );
}

function Fld({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <Label>{label}</Label>
      {children}
      {hint ? <p className="mt-1 text-[11px] text-[var(--muted)]">{hint}</p> : null}
    </div>
  );
}

/* Generic repeating-row editor used by steps 2-5.
   Rows live in Dexie: save adds/updates directly, remove deletes. */

interface RowLike {
  id: string;
}

function RowsEditor<T extends RowLike>({ rows, save, remove, blank, describe, renderFields, empty }: {
  rows: T[];
  save: (row: T) => Promise<void>;
  remove: (id: string) => Promise<void>;
  blank: () => T;
  describe: (row: T) => { primary: string; secondary: string };
  renderFields: (draft: T, set: (patch: Partial<T>) => void) => React.ReactNode;
  empty: { title: string; body: string; cta: string };
}) {
  const [draft, setDraft] = useState<T | null>(null);
  const set = (patch: Partial<T>) => setDraft((d) => (d ? { ...d, ...patch } : d));

  const saveDraft = async () => {
    if (!draft) return;
    await save(draft);
    setDraft(null);
  };

  return (
    <div className="space-y-3">
      {rows.length > 0 && (
        <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
          {rows.map((r) => {
            const d = describe(r);
            return (
              <li key={r.id} className="flex items-center justify-between gap-3 bg-[var(--elevated)] px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate text-[13px] text-[var(--text)]">{d.primary || "Untitled"}</p>
                  <p className="num truncate text-[11px] text-[var(--muted)]">{d.secondary}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <Button size="xs" variant="ghost" onClick={() => setDraft(r)}>Edit</Button>
                  <Button size="xs" variant="ghost" onClick={() => void remove(r.id)}>Remove</Button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {draft ? (
        <div className="grid grid-cols-1 gap-3 border border-[var(--border)] bg-[var(--elevated)] p-3 sm:grid-cols-2">
          {renderFields(draft, set)}
          <div className="col-span-full flex items-end gap-2">
            <Button size="sm" onClick={() => void saveDraft()}>Save entry</Button>
            <Button size="sm" variant="ghost" onClick={() => setDraft(blank())}>Add another</Button>
          </div>
        </div>
      ) : (
        <EmptyState
          title={empty.title}
          body={empty.body}
          action={<Button size="sm" onClick={() => setDraft(blank())}>{empty.cta}</Button>}
        />
      )}
    </div>
  );
}

function EducationRows({ rows, userId }: { rows: Education[]; userId: string | null }) {
  return (
    <RowsEditor
      rows={rows}
      save={async (row) => { await db.education.put(row); }}
      remove={async (id) => { await db.education.delete(id); }}
      blank={() => ({ id: newId("edu"), userId: userId ?? "", school: "", degree: "", major: "", minor: "", startDate: "", endDate: "", gpa: "" })}
      describe={(r) => ({ primary: r.school, secondary: [r.degree, r.major].filter(Boolean).join(" · ") })}
      renderFields={(draft, set) => (
        <>
          <Fld label="School"><Input value={draft.school} onChange={(e) => set({ school: e.target.value })} /></Fld>
          <Fld label="Degree"><Input value={draft.degree} onChange={(e) => set({ degree: e.target.value })} placeholder="BS, BA, MS" /></Fld>
          <Fld label="Major"><Input value={draft.major} onChange={(e) => set({ major: e.target.value })} /></Fld>
          <Fld label="Minor"><Input value={draft.minor} onChange={(e) => set({ minor: e.target.value })} /></Fld>
          <Fld label="Start date"><Input type="date" value={draft.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Fld>
          <Fld label="Graduation date"><Input type="date" value={draft.endDate} onChange={(e) => set({ endDate: e.target.value })} /></Fld>
          <Fld label="GPA (optional)"><Input value={draft.gpa} onChange={(e) => set({ gpa: e.target.value })} placeholder="3.7" /></Fld>
        </>
      )}
      empty={{ title: "No education entries", body: "Add the schools, degrees, and dates a recruiter will ask about.", cta: "Add education" }}
    />
  );
}

function ExperienceRows({ rows, userId }: { rows: Experience[]; userId: string | null }) {
  return (
    <RowsEditor
      rows={rows}
      save={async (row) => { await db.experiences.put(row); }}
      remove={async (id) => { await db.experiences.delete(id); }}
      blank={() => ({ id: newId("exp"), userId: userId ?? "", company: "", title: "", employmentType: "", location: "", startDate: "", endDate: "", current: false, description: "" })}
      describe={(r) => ({
        primary: r.company,
        secondary: r.title + " · " + r.startDate + " — " + (r.current ? "Present" : r.endDate || "—"),
      })}
      renderFields={(draft, set) => (
        <>
          <Fld label="Company"><Input value={draft.company} onChange={(e) => set({ company: e.target.value })} /></Fld>
          <Fld label="Job title"><Input value={draft.title} onChange={(e) => set({ title: e.target.value })} /></Fld>
          <Fld label="Employment type">
            <Select value={draft.employmentType} onChange={(e) => set({ employmentType: e.target.value })}>
              <option value="">Select</option>
              {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Fld>
          <Fld label="Location"><Input value={draft.location} onChange={(e) => set({ location: e.target.value })} /></Fld>
          <Fld label="Start date"><Input type="date" value={draft.startDate} onChange={(e) => set({ startDate: e.target.value })} /></Fld>
          <Fld label="End date"><Input type="date" value={draft.endDate} onChange={(e) => set({ endDate: e.target.value })} disabled={draft.current} /></Fld>
          <div className="col-span-full">
            <Checkbox checked={draft.current} label="Currently working here" onChange={(v) => set({ current: v })} />
          </div>
          <Fld label="Description">
            <textarea
              value={draft.description}
              onChange={(e) => set({ description: e.target.value })}
              rows={3}
              className="w-full rounded-[4px] border border-[var(--border)] bg-[var(--bg-secondary)] px-2.5 py-2 text-[13px] text-[var(--text)] placeholder:text-[var(--muted)] focus:border-[var(--gold)] focus-visible:outline-none"
              placeholder="What you did and what it moved."
            />
          </Fld>
        </>
      )}
      empty={{ title: "No experience entries", body: "Internships, part-time work, freelance gigs — anything that shows a track record.", cta: "Add experience" }}
    />
  );
}

function SkillRows({ rows, userId }: { rows: Skill[]; userId: string | null }) {
  return (
    <RowsEditor
      rows={rows}
      save={async (row) => { await db.skills.put(row); }}
      remove={async (id) => { await db.skills.delete(id); }}
      blank={(): Skill => ({ id: newId("skl"), userId: userId ?? "", name: "", category: "", level: "" })}
      describe={(r) => ({ primary: r.name, secondary: [r.category, r.level].filter(Boolean).join(" · ") })}
      renderFields={(draft, set) => (
        <>
          <Fld label="Skill"><Input value={draft.name} onChange={(e) => set({ name: e.target.value })} /></Fld>
          <Fld label="Category"><Input value={draft.category} onChange={(e) => set({ category: e.target.value })} placeholder="Language, Tool, Soft skill" /></Fld>
          <Fld label="Experience level">
            <Select value={draft.level} onChange={(e) => set({ level: e.target.value as Skill["level"] })}>
              <option value="">Select</option>
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
              <option value="expert">Expert</option>
            </Select>
          </Fld>
        </>
      )}
      empty={{ title: "No skills yet", body: "Track the skills your target roles actually ask for.", cta: "Add skill" }}
    />
  );
}

function LinkRows({ rows, userId }: { rows: LinkItem[]; userId: string | null }) {
  return (
    <RowsEditor
      rows={rows}
      save={async (row) => { await db.links.put(row); }}
      remove={async (id) => { await db.links.delete(id); }}
      blank={() => ({ id: newId("lnk"), userId: userId ?? "", label: "", url: "" })}
      describe={(r) => ({ primary: r.label, secondary: r.url })}
      renderFields={(draft, set) => (
        <>
          <Fld label="Label">
            <Select value={draft.label} onChange={(e) => set({ label: e.target.value })}>
              <option value="">Select</option>
              <option value="LinkedIn">LinkedIn</option>
              <option value="GitHub">GitHub</option>
              <option value="Portfolio">Portfolio</option>
              <option value="Personal Website">Personal Website</option>
              <option value="Other">Other</option>
            </Select>
          </Fld>
          <Fld label="URL"><Input type="url" value={draft.url} onChange={(e) => set({ url: e.target.value })} placeholder="https://" /></Fld>
        </>
      )}
      empty={{ title: "No links yet", body: "LinkedIn, GitHub, a portfolio — anywhere a recruiter should look.", cta: "Add link" }}
    />
  );
}

function DocUpload({ docs, setDocs }: {
  docs: { id: string; label: string; file: File | null }[];
  setDocs: React.Dispatch<React.SetStateAction<{ id: string; label: string; file: File | null }[]>>;
}) {
  const CATEGORIES = ["Resume", "Cover Letter", "Transcript", "Portfolio", "Certificate"];
  function pick(label: string) {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".pdf,.doc,.docx,.txt,.rtf";
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) setDocs((ds) => [...ds, { id: newId("doc"), label, file }]);
    };
    input.click();
  }
  return (
    <div className="space-y-3">
      {docs.length === 0 && (
        <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
          Upload your resume and cover letter now, or skip — you can add documents any time from the Documents section.
        </p>
      )}
      {docs.length > 0 && (
        <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
          {docs.map((d) => (
            <li key={d.id} className="flex items-center justify-between gap-3 bg-[var(--elevated)] px-3 py-2">
              <div className="min-w-0">
                <p className="truncate text-[13px] text-[var(--text)]">{d.file?.name ?? "No file selected"}</p>
                <p className="text-[11px] text-[var(--muted)]">{d.label}</p>
              </div>
              <Button size="xs" variant="ghost" onClick={() => setDocs((ds) => ds.filter((x) => x.id !== d.id))}>Remove</Button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((c) => (
          <Button key={c} size="sm" onClick={() => pick(c)}>+ {c}</Button>
        ))}
      </div>
      <p className="text-[11px] text-[var(--muted)]">Accepted: PDF, DOC, DOCX, TXT, RTF · Max 10 MB per file.</p>
    </div>
  );
}
