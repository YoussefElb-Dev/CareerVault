/* CareerVault — domain types (local-first, all dates ISO strings) */

export type ISODate = string;

/* ---- Account & session ---- */
export interface User {
  id: string;
  email: string;
  displayName: string;
  salt: string;
  passwordHash: string;
  recoveryHash: string; // hash of recovery key
  createdAt: ISODate;
}

export interface Session {
  id: string; // opaque token
  userId: string;
  createdAt: ISODate;
  expiresAt: ISODate;
}

/* ---- Profile & career ---- */
export interface Profile {
  id: string;
  userId: string;
  firstName: string;
  lastName: string;
  preferredName: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  country: string;
  timeZone: string;
  currentStatus: "student" | "employed" | "unemployed" | "freelancer" | "recent-graduate" | "";
  targetTitles: string[];
  industries: string[];
  employmentTypes: string[];
  preferredLocations: string[];
  remotePreference: "remote" | "hybrid" | "onsite" | "flexible" | "";
  minSalary: number | null;
  desiredSalary: number | null;
  preferredCompanySize: string;
  travelWillingness: string;
  relocationWillingness: string;
  onboardingCompleted: boolean;
  onboardingStep: number;
  updatedAt: ISODate;
}

export interface Education {
  id: string;
  userId: string;
  school: string;
  degree: string;
  major: string;
  minor: string;
  startDate: string;
  endDate: string;
  gpa: string;
}

export interface Experience {
  id: string;
  userId: string;
  company: string;
  title: string;
  employmentType: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  description: string;
}

export interface Skill {
  id: string;
  userId: string;
  name: string;
  category: string;
  level: "beginner" | "intermediate" | "advanced" | "expert" | "";
}

export interface Certification {
  id: string;
  userId: string;
  name: string;
  issuer: string;
  date: string;
  expiry: string;
  credentialId: string;
}

export interface LinkItem {
  id: string;
  userId: string;
  label: string;
  url: string;
}

/* ---- Applications ---- */
export type AppStatus =
  | "saved"
  | "applied"
  | "screening"
  | "interview"
  | "final-interview"
  | "offer"
  | "rejected"
  | "withdrawn";

export type Priority = "low" | "normal" | "high" | "dream";

export interface Application {
  id: string;
  userId: string;
  companyName: string;
  companyWebsite: string;
  jobTitle: string;
  jobUrl: string;
  jobId: string;
  department: string;
  location: string;
  remoteType: "remote" | "hybrid" | "onsite" | "";
  employmentType: string;
  description: string;
  salaryMin: number | null;
  salaryMax: number | null;
  salaryType: "hourly" | "annual" | "contract" | "";
  status: AppStatus;
  appliedDate: ISODate;
  source: string;
  contactName: string;
  recruiterEmail: string;
  recruiterPhone: string;
  hiringManager: string;
  priority: Priority;
  resumeId: string;
  coverLetterId: string;
  notes: string;
  tags: string[];
  nextAction: string;
  followUpDate: ISODate;
  followUpStatus: "none" | "pending" | "completed" | "skipped" | "snoozed";
  interviewDate: ISODate;
  archived: boolean;
  createdAt: ISODate;
  updatedAt: ISODate;
}

export interface Activity {
  id: string;
  userId: string;
  applicationId: string;
  type: string; // created | resume-submitted | contacted | interview-scheduled | interview-completed | thank-you | offer | rejected | note
  title: string;
  detail: string;
  date: ISODate;
}

/* ---- Interviews ---- */
export type InterviewType =
  | "phone-screen"
  | "recruiter-screen"
  | "technical"
  | "behavioral"
  | "hiring-manager"
  | "panel"
  | "case-study"
  | "final"
  | "onsite";

export interface Interview {
  id: string;
  userId: string;
  applicationId: string;
  company: string;
  jobTitle: string;
  type: InterviewType;
  date: ISODate;
  time: string;
  duration: number; // minutes
  location: string;
  meetingUrl: string;
  interviewer: string;
  interviewerRole: string;
  notes: string;
  prepChecklist: Record<string, boolean>;
  questionsToAsk: string[];
  questionsAsked: string[];
  postNotes: string;
  confidence: number; // 1-5
  followUpSent: boolean;
  nextStep: string;
  completed: boolean;
}

/* ---- Contacts ---- */
export type RelationshipType =
  | "recruiter"
  | "hiring-manager"
  | "employee"
  | "referral"
  | "networking";

export interface Contact {
  id: string;
  userId: string;
  name: string;
  company: string;
  role: string;
  email: string;
  phone: string;
  linkedin: string;
  relationshipType: RelationshipType | "";
  applicationIds: string[];
  lastContacted: ISODate;
  nextFollowUp: ISODate;
  notes: string;
}

/* ---- Offers ---- */
export interface Offer {
  id: string;
  userId: string;
  applicationId: string;
  company: string;
  role: string;
  baseSalary: number | null;
  hourlyRate: number | null;
  bonus: number | null;
  signingBonus: number | null;
  commission: string;
  equity: string;
  vacation: string;
  benefits: string;
  remotePolicy: string;
  startDate: ISODate;
  deadline: ISODate;
  notes: string;
  status: "pending" | "accepted" | "declined" | "expired";
  createdAt: ISODate;
}

/* ---- Tasks ---- */
export interface Task {
  id: string;
  userId: string;
  title: string;
  type: string;
  dueDate: ISODate;
  priority: Priority;
  status: "open" | "done";
  applicationId: string;
  contactId: string;
  notes: string;
  createdAt: ISODate;
}

/* ---- Documents ---- */
export interface Document {
  id: string;
  userId: string;
  filename: string;
  category: "resume" | "cover-letter" | "transcript" | "certificate" | "portfolio" | "other";
  versionLabel: string;
  mimeType: string;
  size: number;
  uploadDate: ISODate;
  lastUsed: ISODate;
  applicationIds: string[];
  blob: Blob | null;
}

/* ---- Calendar ---- */
export type EventType =
  | "interview"
  | "follow-up"
  | "deadline"
  | "networking"
  | "career-fair"
  | "task"
  | "custom";

export interface CalendarEvent {
  id: string;
  userId: string;
  type: EventType | "";
  title: string;
  date: ISODate;
  time: string;
  applicationId: string;
  notes: string;
}

/* ---- Saved views & settings ---- */
export interface SavedView {
  id: string;
  userId: string;
  name: string;
  section: string;
  filters: Record<string, unknown>;
}

export interface Settings {
  userId: string;
  theme: "dark" | "light" | "system";
  notifyInterviews: boolean;
  notifyFollowUps: boolean;
  notifyDeadlines: boolean;
  notifyOffers: boolean;
  notifyEvents: boolean;
  density: "compact" | "comfortable";
}

/* ---- Tag library ---- */
export interface TagDef {
  id: string;
  userId: string;
  name: string;
}

/* ---- Generic profile sections (languages, projects, volunteer) ---- */
export interface ProfileItem {
  id: string;
  userId: string;
  section: "language" | "project" | "volunteer";
  title: string;
  detail: string;
}

/* ---- Filter model (for table) ---- */
export interface FilterClause {
  id: string;
  field: string;
  op: "is" | "is-not" | "contains" | "gt" | "lt" | "within";
  value: string;
  join: "and" | "or";
}
