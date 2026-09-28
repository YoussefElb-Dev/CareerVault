"use client";

/* Profile - career profile & preferences. Sections mirror onboarding
   (basic, career, education, experience, skills, links, preferences).
   Data lives in profile-scoped tables; edits write straight to Dexie. */

import { useMemo, useState } from "react";
import { useAppShell } from "@/components/shell/AppShell";
import { useTable } from "@/lib/hooks";
import { db } from "@/lib/db";
import { newId } from "@/lib/auth";
import {
  Button, Input, Textarea, Select, Field, Checkbox,
  SkeletonRows, Tabs,
} from "@/components/ui/primitives";
import { Modal as PrimModal } from "@/components/ui/primitives";
import { PageHeader, Panel, textOrDash } from "@/components/ui/page-bits";
import { EMPLOYMENT_TYPES } from "@/lib/constants";
import { fmtDate } from "@/lib/utils";
import type {
  Education, Experience, Skill, LinkItem, Certification, Profile, ProfileItem,
} from "@/lib/types";

const TIME_ZONES = [
  "America/New_York", "America/Chicago", "America/Denver", "America/Los_Angeles",
  "America/Anchorage", "Pacific/Honolulu", "Europe/London", "Europe/Berlin",
  "Asia/Tokyo", "Asia/Singapore", "Australia/Sydney", "UTC",
];

export default function ProfilePage() {
  const { userId, profile, ready, toast } = useAppShell();
  const [tab, setTab] = useState("basic");

  const education = useTable<Education>("education", userId);
  const experiences = useTable<Experience>("experiences", userId);
  const skills = useTable<Skill>("skills", userId);
  const links = useTable<LinkItem>("links", userId);
  const certs = useTable<Certification>("certifications", userId);
  const items = useTable<ProfileItem>("profileItems", userId);

  if (!ready || !profile) {
    return (
      <div className="p-4 md:p-6">
        <PageHeader title="Career profile" />
        <div className="border border-[var(--border)] bg-[var(--card)]"><SkeletonRows rows={8} /></div>
      </div>
    );
  }

  return (
    <div className="p-4 md:p-6">
      <PageHeader
        title="Career profile"
        sub="Who you are, what you have done, and what you are looking for next."
      />
      <div className="mb-4">
        <Tabs
          tabs={[
            { id: "basic", label: "Basic" },
            { id: "career", label: "Career" },
            { id: "education", label: "Education" },
            { id: "experience", label: "Experience" },
            { id: "skills", label: "Skills" },
            { id: "links", label: "Links" },
            { id: "preferences", label: "Preferences" },
          ]}
          active={tab}
          onChange={setTab}
        />
      </div>

      {tab === "basic" && <BasicSection profile={profile} toast={toast} />}
      {tab === "career" && <CareerSection profile={profile} toast={toast} />}
      {tab === "education" && <EducationSection rows={education ?? []} userId={userId ?? ""} toast={toast} />}
      {tab === "experience" && <ExperienceSection rows={experiences ?? []} userId={userId ?? ""} toast={toast} />}
      {tab === "skills" && <SkillsSection skills={skills ?? []} certs={certs ?? []} items={items ?? []} userId={userId ?? ""} toast={toast} />}
      {tab === "links" && <LinksSection rows={links ?? []} userId={userId ?? ""} toast={toast} />}
      {tab === "preferences" && <PreferencesSection profile={profile} toast={toast} />}
    </div>
  );
}

type ToastFn = (m: string, t?: "info" | "success" | "error") => void;

/* ============================ Basic ============================ */

function BasicSection({ profile, toast }: { profile: Profile; toast: ToastFn }) {
  const [f, setF] = useState({
    firstName: profile.firstName,
    lastName: profile.lastName,
    preferredName: profile.preferredName,
    email: profile.email,
    phone: profile.phone,
    city: profile.city,
    state: profile.state,
    country: profile.country,
    timeZone: profile.timeZone,
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    await db.profiles.update(profile.id, { ...f, updatedAt: new Date().toISOString() });
    setBusy(false);
    toast("Profile saved", "success");
  }

  return (
    <Panel title="Basic information">
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="First name">
            <Input value={f.firstName} onChange={(e) => setF({ ...f, firstName: e.target.value })} aria-label="First name" />
          </Field>
          <Field label="Last name">
            <Input value={f.lastName} onChange={(e) => setF({ ...f, lastName: e.target.value })} aria-label="Last name" />
          </Field>
          <Field label="Preferred name">
            <Input value={f.preferredName} onChange={(e) => setF({ ...f, preferredName: e.target.value })} aria-label="Preferred name" />
          </Field>
          <Field label="Email">
            <Input type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} aria-label="Email" />
          </Field>
          <Field label="Phone">
            <Input type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} aria-label="Phone" />
          </Field>
          <Field label="Time zone">
            <Select value={f.timeZone} onChange={(e) => setF({ ...f, timeZone: e.target.value })} aria-label="Time zone">
              <option value="">Select…</option>
              {TIME_ZONES.map((t) => <option key={t} value={t}>{t}</option>)}
            </Select>
          </Field>
          <Field label="City">
            <Input value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} aria-label="City" />
          </Field>
          <Field label="State / region">
            <Input value={f.state} onChange={(e) => setF({ ...f, state: e.target.value })} aria-label="State" />
          </Field>
          <Field label="Country">
            <Input value={f.country} onChange={(e) => setF({ ...f, country: e.target.value })} aria-label="Country" />
          </Field>
        </div>
        <div className="flex justify-end border-t border-[var(--border)] pt-3">
          <Button variant="primary" onClick={() => void save()} disabled={busy}>Save basic info</Button>
        </div>
      </div>
    </Panel>
  );
}

/* ============================ Career ============================ */

function CareerSection({ profile, toast }: { profile: Profile; toast: ToastFn }) {
  const [f, setF] = useState({
    currentStatus: profile.currentStatus,
    targetTitles: profile.targetTitles.join(", "),
    industries: profile.industries.join(", "),
    employmentTypes: profile.employmentTypes,
    preferredLocations: profile.preferredLocations.join(", "),
    remotePreference: profile.remotePreference,
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    await db.profiles.update(profile.id, {
      currentStatus: f.currentStatus as Profile["currentStatus"],
      targetTitles: splitList(f.targetTitles),
      industries: splitList(f.industries),
      employmentTypes: f.employmentTypes,
      preferredLocations: splitList(f.preferredLocations),
      remotePreference: f.remotePreference as Profile["remotePreference"],
      updatedAt: new Date().toISOString(),
    });
    setBusy(false);
    toast("Career info saved", "success");
  }

  return (
    <Panel title="Career information">
      <div className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Current status">
            <Select value={f.currentStatus} onChange={(e) => setF({ ...f, currentStatus: e.target.value as Profile["currentStatus"] })} aria-label="Current status">
              <option value="">Select…</option>
              <option value="student">Student</option>
              <option value="recent-graduate">Recent graduate</option>
              <option value="employed">Employed</option>
              <option value="unemployed">Unemployed</option>
              <option value="freelancer">Freelancer</option>
            </Select>
          </Field>
          <Field label="Remote preference">
            <Select value={f.remotePreference} onChange={(e) => setF({ ...f, remotePreference: e.target.value as Profile["remotePreference"] })} aria-label="Remote preference">
              <option value="">Select…</option>
              <option value="remote">Remote</option>
              <option value="hybrid">Hybrid</option>
              <option value="onsite">On-site</option>
              <option value="flexible">Flexible</option>
            </Select>
          </Field>
          <Field label="Target titles" hint="Comma-separated" className="sm:col-span-2">
            <Input value={f.targetTitles} onChange={(e) => setF({ ...f, targetTitles: e.target.value })} placeholder="Software Engineer, Frontend Developer" aria-label="Target titles" />
          </Field>
          <Field label="Industries" hint="Comma-separated" className="sm:col-span-2">
            <Input value={f.industries} onChange={(e) => setF({ ...f, industries: e.target.value })} placeholder="Technology, Finance, Healthcare" aria-label="Industries" />
          </Field>
          <Field label="Preferred locations" hint="Comma-separated" className="sm:col-span-2">
            <Input value={f.preferredLocations} onChange={(e) => setF({ ...f, preferredLocations: e.target.value })} placeholder="New York, NY; Remote" aria-label="Preferred locations" />
          </Field>
        </div>
        <div>
          <p className="eyebrow mb-1.5">Employment types</p>
          <div className="flex flex-wrap gap-3">
            {EMPLOYMENT_TYPES.map((t) => (
              <Checkbox
                key={t}
                checked={f.employmentTypes.includes(t)}
                onChange={(v) => setF({ ...f, employmentTypes: v ? [...f.employmentTypes, t] : f.employmentTypes.filter((x) => x !== t) })}
                label={t}
              />
            ))}
          </div>
        </div>
        <div className="flex justify-end border-t border-[var(--border)] pt-3">
          <Button variant="primary" onClick={() => void save()} disabled={busy}>Save career info</Button>
        </div>
      </div>
    </Panel>
  );
}

/* ============================ Education ============================ */

function EducationSection({ rows, userId, toast }: { rows: Education[]; userId: string; toast: ToastFn }) {
  const [editing, setEditing] = useState<Education | null>(null);

  async function save(d: Education) {
    const exists = await db.education.get(d.id);
    if (exists) await db.education.update(d.id, d);
    else await db.education.add({ ...d, userId });
    setEditing(null);
    toast("Education saved", "success");
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" variant="primary" onClick={() => setEditing({
          id: newId("edu"), userId, school: "", degree: "", major: "", minor: "",
          startDate: "", endDate: "", gpa: "",
        })}>Add education</Button>
      </div>
      {rows.length === 0 ? (
        <Panel><p className="px-3 py-8 text-center text-[12px] text-[var(--muted)]">No education entries yet.</p></Panel>
      ) : (
        <Panel>
          <ul className="divide-y divide-[var(--border)]">
            {rows.map((r) => (
              <li key={r.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] text-[var(--text)]">{textOrDash(r.school)}</p>
                  <p className="text-[11px] text-[var(--muted)]">
                    {[r.degree, r.major].filter(Boolean).join(" — ") || "No degree/major"}
                    {r.gpa ? " · GPA " + r.gpa : ""}
                  </p>
                  <p className="num text-[10px] text-[var(--muted)]">{r.startDate || "—"} → {r.endDate || "present"}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="xs" variant="ghost" onClick={() => setEditing(r)}>Edit</Button>
                  <Button size="xs" variant="ghost" onClick={() => { void db.education.delete(r.id); toast("Removed", "success"); }}>Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {editing ? (
        <EducationModal initial={editing} onClose={() => setEditing(null)} onSave={save} />
      ) : null}
    </div>
  );
}

/* ============================ Experience ============================ */

function ExperienceSection({ rows, userId, toast }: { rows: Experience[]; userId: string; toast: ToastFn }) {
  const [editing, setEditing] = useState<Experience | null>(null);

  async function save(d: Experience) {
    const exists = await db.experiences.get(d.id);
    if (exists) await db.experiences.update(d.id, d);
    else await db.experiences.add({ ...d, userId });
    setEditing(null);
    toast("Experience saved", "success");
  }

  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <Button size="sm" variant="primary" onClick={() => setEditing({
          id: newId("exp"), userId, company: "", title: "", employmentType: "",
          location: "", startDate: "", endDate: "", current: false, description: "",
        })}>Add experience</Button>
      </div>
      {rows.length === 0 ? (
        <Panel><p className="px-3 py-8 text-center text-[12px] text-[var(--muted)]">No experience entries yet.</p></Panel>
      ) : (
        <Panel>
          <ul className="divide-y divide-[var(--border)]">
            {rows.map((r) => (
              <li key={r.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-[12.5px] text-[var(--text)]">{textOrDash(r.title)} · <span className="text-[var(--text-secondary)]">{textOrDash(r.company)}</span></p>
                  <p className="text-[11px] text-[var(--muted)]">{[r.employmentType, r.location].filter(Boolean).join(" — ") || "—"}</p>
                  <p className="num text-[10px] text-[var(--muted)]">{r.startDate || "—"} → {r.current ? "present" : r.endDate || "—"}</p>
                  {r.description ? <p className="mt-1 max-h-16 max-w-[520px] overflow-y-auto whitespace-pre-wrap text-[11px] leading-relaxed text-[var(--text-secondary)]">{r.description}</p> : null}
                </div>
                <div className="flex shrink-0 gap-1">
                  <Button size="xs" variant="ghost" onClick={() => setEditing(r)}>Edit</Button>
                  <Button size="xs" variant="ghost" onClick={() => { void db.experiences.delete(r.id); toast("Removed", "success"); }}>Delete</Button>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
      {editing ? (
        <ExperienceModal initial={editing} onClose={() => setEditing(null)} onSave={save} />
      ) : null}
    </div>
  );
}

/* ============================ Skills / certifications / profile items ============================ */

function SkillsSection({ skills, certs, items, userId, toast }: {
  skills: Skill[]; certs: Certification[]; items: ProfileItem[]; userId: string; toast: ToastFn;
}) {
  const [skillName, setSkillName] = useState("");
  const [skillCat, setSkillCat] = useState("");
  const [skillLevel, setSkillLevel] = useState<Skill["level"]>("");
  const [certName, setCertName] = useState("");
  const [certIssuer, setCertIssuer] = useState("");
  const [certDate, setCertDate] = useState("");
  const languages = items.filter((x) => x.section === "language");
  const projects = items.filter((x) => x.section === "project");
  const volunteer = items.filter((x) => x.section === "volunteer");

  async function addSkill() {
    if (!skillName.trim()) return;
    await db.skills.add({ id: newId("skl"), userId, name: skillName.trim(), category: skillCat.trim(), level: skillLevel });
    setSkillName(""); setSkillCat(""); setSkillLevel("");
    toast("Skill added", "success");
  }

  async function addCert() {
    if (!certName.trim()) return;
    await db.certifications.add({ id: newId("crt"), userId, name: certName.trim(), issuer: certIssuer.trim(), date: certDate, expiry: "", credentialId: "" });
    setCertName(""); setCertIssuer(""); setCertDate("");
    toast("Certification added", "success");
  }

  return (
    <div className="space-y-4">
      <Panel title="Skills">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[140px] flex-1">
              <Field label="Skill">
                <Input value={skillName} onChange={(e) => setSkillName(e.target.value)} placeholder="TypeScript" aria-label="Skill name" />
              </Field>
            </div>
            <div className="w-36">
              <Field label="Category">
                <Input value={skillCat} onChange={(e) => setSkillCat(e.target.value)} placeholder="Languages" aria-label="Skill category" />
              </Field>
            </div>
            <div className="w-36">
              <Field label="Level">
                <Select value={skillLevel} onChange={(e) => setSkillLevel(e.target.value as Skill["level"])} aria-label="Skill level">
                  <option value="">—</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                  <option value="expert">Expert</option>
                </Select>
              </Field>
            </div>
            <Button variant="primary" onClick={() => void addSkill()} disabled={!skillName.trim()}>Add</Button>
          </div>
          {skills.length === 0 ? (
            <p className="py-2 text-[12px] text-[var(--muted)]">No skills recorded.</p>
          ) : (
            <ul className="flex flex-wrap gap-1.5">
              {skills.map((s) => (
                <li key={s.id} className="group inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--border)] bg-[var(--bg-secondary)] px-2 py-1 text-[11.5px] text-[var(--text-secondary)]">
                  {s.name}{s.level ? <span className="text-[10px] text-[var(--muted)]">{s.level}</span> : null}
                  {s.category ? <span className="text-[10px] text-[var(--muted)]">· {s.category}</span> : null}
                  <button
                    onClick={() => { void db.skills.delete(s.id); toast("Removed", "success"); }}
                    aria-label={"Remove skill " + s.name}
                    className="text-[var(--muted)] hover:text-[var(--negative)]"
                  >
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <Panel title="Certifications">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-[140px] flex-1">
              <Field label="Name">
                <Input value={certName} onChange={(e) => setCertName(e.target.value)} placeholder="AWS Cloud Practitioner" aria-label="Certification name" />
              </Field>
            </div>
            <div className="w-40">
              <Field label="Issuer">
                <Input value={certIssuer} onChange={(e) => setCertIssuer(e.target.value)} placeholder="Amazon Web Services" aria-label="Certification issuer" />
              </Field>
            </div>
            <div className="w-36">
              <Field label="Date">
                <Input type="date" value={certDate.slice(0, 10)} onChange={(e) => setCertDate(e.target.value)} aria-label="Certification date" />
              </Field>
            </div>
            <Button variant="primary" onClick={() => void addCert()} disabled={!certName.trim()}>Add</Button>
          </div>
          {certs.length === 0 ? (
            <p className="py-2 text-[12px] text-[var(--muted)]">No certifications recorded.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
              {certs.map((c) => (
                <li key={c.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-[12.5px] text-[var(--text)]">{c.name}</p>
                    <p className="text-[11px] text-[var(--muted)]">{c.issuer || "—"}{c.date ? " · " + fmtDate(c.date) : ""}</p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => { void db.certifications.delete(c.id); toast("Removed", "success"); }}>Delete</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>

      <Panel title="Languages, projects, volunteer">
        <div className="space-y-3 p-4">
          <ItemRowEditor section="language" label="Language" rows={languages} userId={userId} toast={toast} />
          <ItemRowEditor section="project" label="Project" rows={projects} userId={userId} toast={toast} />
          <ItemRowEditor section="volunteer" label="Volunteer" rows={volunteer} userId={userId} toast={toast} />
        </div>
      </Panel>
    </div>
  );
}

function ItemRowEditor({ section, label, rows, userId, toast }: {
  section: ProfileItem["section"]; label: string; rows: ProfileItem[]; userId: string; toast: ToastFn;
}) {
  const [title, setTitle] = useState("");
  const [detail, setDetail] = useState("");
  return (
    <div className="border-t border-[var(--border)] pt-3 first:border-t-0 first:pt-0">
      <p className="eyebrow mb-2">{label}</p>
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={label + " name"} className="h-7 max-w-[180px]" aria-label={label + " name"} />
        <Input value={detail} onChange={(e) => setDetail(e.target.value)} placeholder="Detail (optional)" className="h-7 max-w-[260px]" aria-label={label + " detail"} />
        <Button size="sm" onClick={() => {
          if (!title.trim()) return;
          void db.profileItems.add({ id: newId("itm"), userId, section, title: title.trim(), detail: detail.trim() });
          setTitle(""); setDetail("");
          toast(label + " added", "success");
        }} disabled={!title.trim()}>Add</Button>
      </div>
      {rows.length > 0 ? (
        <ul className="flex flex-wrap gap-1.5">
          {rows.map((r) => (
            <li key={r.id} className="inline-flex items-center gap-1.5 rounded-[3px] border border-[var(--border)] bg-[var(--bg-secondary)] px-2 py-1 text-[11.5px] text-[var(--text-secondary)]">
              {r.title}{r.detail ? <span className="text-[10px] text-[var(--muted)]">· {r.detail}</span> : null}
              <button
                onClick={() => { void db.profileItems.delete(r.id); toast("Removed", "success"); }}
                aria-label={"Remove " + label.toLowerCase()}
                className="text-[var(--muted)] hover:text-[var(--negative)]"
              >
                <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-[var(--muted)]">None recorded.</p>
          )}
    </div>
  );
}

/* ============================ Links ============================ */

function LinksSection({ rows, userId, toast }: { rows: LinkItem[]; userId: string; toast: ToastFn }) {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");

  async function add() {
    if (!label.trim() || !url.trim()) return;
    await db.links.add({ id: newId("lnk"), userId, label: label.trim(), url: url.trim() });
    setLabel(""); setUrl("");
    toast("Link added", "success");
  }

  return (
    <div className="space-y-3">
      <Panel title="Links">
        <div className="space-y-3 p-4">
          <div className="flex flex-wrap items-end gap-2">
            <div className="w-40">
              <Field label="Label">
                <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="GitHub" aria-label="Link label" />
              </Field>
            </div>
            <div className="min-w-[200px] flex-1">
              <Field label="URL">
                <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://github.com/you" aria-label="Link URL" />
              </Field>
            </div>
            <Button variant="primary" onClick={() => void add()} disabled={!label.trim() || !url.trim()}>Add</Button>
          </div>
          {rows.length === 0 ? (
            <p className="py-2 text-[12px] text-[var(--muted)]">No links recorded.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] border border-[var(--border)]">
              {rows.map((r) => (
                <li key={r.id} className="flex items-center justify-between gap-2 px-3 py-2">
                  <div className="min-w-0">
                    <a href={r.url} target="_blank" rel="noreferrer" className="truncate text-[12.5px] text-[var(--info)] hover:underline">{r.label} ↗</a>
                    <p className="truncate text-[11px] text-[var(--muted)] max-w-[380px]">{r.url}</p>
                  </div>
                  <Button size="xs" variant="ghost" onClick={() => { void db.links.delete(r.id); toast("Removed", "success"); }}>Delete</Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Panel>
    </div>
  );
}

/* ============================ Preferences ============================ */

function PreferencesSection({ profile, toast }: { profile: Profile; toast: ToastFn }) {
  const [f, setF] = useState({
    minSalary: profile.minSalary?.toString() ?? "",
    desiredSalary: profile.desiredSalary?.toString() ?? "",
    preferredCompanySize: profile.preferredCompanySize,
    travelWillingness: profile.travelWillingness,
    relocationWillingness: profile.relocationWillingness,
  });
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    await db.profiles.update(profile.id, {
      minSalary: f.minSalary ? Number(f.minSalary) : null,
      desiredSalary: f.desiredSalary ? Number(f.desiredSalary) : null,
      preferredCompanySize: f.preferredCompanySize,
      travelWillingness: f.travelWillingness,
      relocationWillingness: f.relocationWillingness,
      updatedAt: new Date().toISOString(),
    });
    setBusy(false);
    toast("Preferences saved", "success");
  }

  return (
    <Panel title="Preferences" className="scroll-mt-20" >
      <div id="preferences" className="space-y-4 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Minimum salary (USD)">
            <Input type="number" value={f.minSalary} onChange={(e) => setF({ ...f, minSalary: e.target.value })} placeholder="60000" aria-label="Minimum salary" />
          </Field>
          <Field label="Desired salary (USD)">
            <Input type="number" value={f.desiredSalary} onChange={(e) => setF({ ...f, desiredSalary: e.target.value })} placeholder="90000" aria-label="Desired salary" />
          </Field>
          <Field label="Preferred company size">
            <Select value={f.preferredCompanySize} onChange={(e) => setF({ ...f, preferredCompanySize: e.target.value })} aria-label="Preferred company size">
              <option value="">Select…</option>
              <option value="startup">Startup (1–50)</option>
              <option value="mid-size">Mid-size (50–500)</option>
              <option value="large">Large (500+)</option>
              <option value="any">Any size</option>
            </Select>
          </Field>
          <Field label="Travel willingness">
            <Select value={f.travelWillingness} onChange={(e) => setF({ ...f, travelWillingness: e.target.value })} aria-label="Travel willingness">
              <option value="">Select…</option>
              <option value="none">No travel</option>
              <option value="occasional">Occasional</option>
              <option value="frequent">Frequent</option>
            </Select>
          </Field>
          <Field label="Relocation willingness">
            <Select value={f.relocationWillingness} onChange={(e) => setF({ ...f, relocationWillingness: e.target.value })} aria-label="Relocation willingness">
              <option value="">Select…</option>
              <option value="no">Not willing</option>
              <option value="maybe">Maybe, for the right role</option>
              <option value="yes">Yes</option>
            </Select>
          </Field>
        </div>
        <div className="flex justify-end border-t border-[var(--border)] pt-3">
          <Button variant="primary" onClick={() => void save()} disabled={busy}>Save preferences</Button>
        </div>
      </div>
    </Panel>
  );
}

/* ============================ Row editor modals ============================ */

function EducationModal({ initial, onClose, onSave }: {
  initial: Education;
  onClose: () => void;
  onSave: (d: Education) => void | Promise<void>;
}) {
  const [d, setD] = useState<Education>(initial);
  const set = <K extends keyof Education>(k: K, v: Education[K]) => setD((p) => ({ ...p, [k]: v }));
  return (
    <EditModal onClose={onClose} title="Edit education" onSave={() => void onSave(d)}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="School">
          <Input value={d.school} onChange={(e) => set("school", e.target.value)} placeholder="State University" aria-label="School" />
        </Field>
        <Field label="Degree">
          <Input value={d.degree} onChange={(e) => set("degree", e.target.value)} placeholder="B.S. Computer Science" aria-label="Degree" />
        </Field>
        <Field label="Major">
          <Input value={d.major} onChange={(e) => set("major", e.target.value)} placeholder="Computer Science" aria-label="Major" />
        </Field>
        <Field label="Minor">
          <Input value={d.minor} onChange={(e) => set("minor", e.target.value)} aria-label="Minor" />
        </Field>
        <Field label="Start date">
          <Input type="date" value={d.startDate.slice(0, 10)} onChange={(e) => set("startDate", e.target.value)} aria-label="Start date" />
        </Field>
        <Field label="End date">
          <Input type="date" value={d.endDate.slice(0, 10)} onChange={(e) => set("endDate", e.target.value)} aria-label="End date" />
        </Field>
        <Field label="GPA">
          <Input value={d.gpa} onChange={(e) => set("gpa", e.target.value)} placeholder="3.7" aria-label="GPA" />
        </Field>
      </div>
    </EditModal>
  );
}

function ExperienceModal({ initial, onClose, onSave }: {
  initial: Experience;
  onClose: () => void;
  onSave: (d: Experience) => void | Promise<void>;
}) {
  const [d, setD] = useState<Experience>(initial);
  const set = <K extends keyof Experience>(k: K, v: Experience[K]) => setD((p) => ({ ...p, [k]: v }));
  return (
    <EditModal onClose={onClose} title="Edit experience" onSave={() => void onSave(d)}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="Company">
          <Input value={d.company} onChange={(e) => set("company", e.target.value)} placeholder="Acme Corp" aria-label="Company" />
        </Field>
        <Field label="Title">
          <Input value={d.title} onChange={(e) => set("title", e.target.value)} placeholder="Software Engineer" aria-label="Job title" />
        </Field>
        <Field label="Employment type">
          <Select value={d.employmentType} onChange={(e) => set("employmentType", e.target.value)} aria-label="Employment type">
            <option value="">Select…</option>
            {EMPLOYMENT_TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Location">
          <Input value={d.location} onChange={(e) => set("location", e.target.value)} placeholder="New York, NY" aria-label="Location" />
        </Field>
        <Field label="Start date">
          <Input type="date" value={d.startDate.slice(0, 10)} onChange={(e) => set("startDate", e.target.value)} aria-label="Start date" />
        </Field>
        <Field label="End date">
          <Input type="date" value={d.endDate.slice(0, 10)} onChange={(e) => set("endDate", e.target.value)} disabled={d.current} aria-label="End date" />
        </Field>
      </div>
      <Checkbox checked={d.current} onChange={(v) => set("current", v)} label="I currently work here" />
      <Field label="Description">
        <Textarea rows={3} value={d.description} onChange={(e) => set("description", e.target.value)} placeholder="What you did, shipped, or learned…" aria-label="Description" />
      </Field>
    </EditModal>
  );
}

/* Thin local wrapper so this file doesn't import Modal from primitives under a
   conflicting name. */
function EditModal({ onClose, title, onSave, children }: {
  onClose: () => void; title: string; onSave: () => void; children: React.ReactNode;
}) {
  return (
    <PrimModal open onClose={onClose} title={title}>
      <div className="space-y-4">
        {children}
        <div className="flex items-center justify-end gap-2 border-t border-[var(--border)] pt-3">
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button variant="primary" onClick={onSave}>Save</Button>
        </div>
      </div>
    </PrimModal>
  );
}

function splitList(v: string): string[] {
  return v.split(",").map((s) => s.trim()).filter(Boolean);
}
