import type { AppStatus, InterviewType, Priority, RelationshipType } from "./types";

export const STATUSES: { value: AppStatus; label: string; short: string }[] = [
  { value: "saved", label: "Saved", short: "SAV" },
  { value: "applied", label: "Applied", short: "APP" },
  { value: "screening", label: "Screening", short: "SCR" },
  { value: "interview", label: "Interview", short: "INT" },
  { value: "final-interview", label: "Final Interview", short: "FIN" },
  { value: "offer", label: "Offer", short: "OFR" },
  { value: "rejected", label: "Rejected", short: "REJ" },
  { value: "withdrawn", label: "Withdrawn", short: "WDR" },
];

export const STATUS_ORDER: AppStatus[] = [
  "saved",
  "applied",
  "screening",
  "interview",
  "final-interview",
  "offer",
  "rejected",
  "withdrawn",
];

export const PIPELINE_STAGES: AppStatus[] = [
  "saved",
  "applied",
  "screening",
  "interview",
  "final-interview",
  "offer",
  "rejected",
];

export const PRIORITIES: { value: Priority; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
  { value: "dream", label: "Dream Job" },
];

export const SOURCES = [
  "LinkedIn",
  "Indeed",
  "Handshake",
  "Glassdoor",
  "ZipRecruiter",
  "Company Website",
  "Referral",
  "Recruiter",
  "Career Fair",
  "School Career Center",
  "Other",
];

export const INTERVIEW_TYPES: { value: InterviewType; label: string }[] = [
  { value: "phone-screen", label: "Phone Screen" },
  { value: "recruiter-screen", label: "Recruiter Screen" },
  { value: "technical", label: "Technical" },
  { value: "behavioral", label: "Behavioral" },
  { value: "hiring-manager", label: "Hiring Manager" },
  { value: "panel", label: "Panel" },
  { value: "case-study", label: "Case Study" },
  { value: "final", label: "Final" },
  { value: "onsite", label: "On-site" },
];

export const RELATIONSHIP_TYPES: { value: RelationshipType; label: string }[] = [
  { value: "recruiter", label: "Recruiter" },
  { value: "hiring-manager", label: "Hiring Manager" },
  { value: "employee", label: "Employee" },
  { value: "referral", label: "Referral" },
  { value: "networking", label: "Networking Contact" },
];

export const TASK_TYPES = [
  "Apply",
  "Follow Up",
  "Interview Preparation",
  "Send Thank You",
  "Complete Assessment",
  "Networking",
  "Research",
  "Document",
  "Custom",
];

export const DOCUMENT_CATEGORIES = [
  { value: "resume", label: "Resumes" },
  { value: "cover-letter", label: "Cover Letters" },
  { value: "transcript", label: "Transcripts" },
  { value: "certificate", label: "Certificates" },
  { value: "portfolio", label: "Portfolios" },
  { value: "other", label: "Other" },
];

export const EMPLOYMENT_TYPES = [
  "Full-time",
  "Part-time",
  "Internship",
  "Contract",
  "Temporary",
];

export const EVENT_TYPES = [
  { value: "interview", label: "Interview" },
  { value: "follow-up", label: "Follow-up" },
  { value: "deadline", label: "Deadline" },
  { value: "networking", label: "Networking" },
  { value: "career-fair", label: "Career Fair" },
  { value: "task", label: "Task" },
  { value: "custom", label: "Custom" },
];

export const PREP_CHECKLIST_ITEMS = [
  "Research company",
  "Review job description",
  "Review resume",
  "Prepare STAR examples",
  "Prepare questions",
  "Confirm meeting URL",
  "Test camera & microphone",
  "Send thank-you message",
];

export const STATUS_COLORS: Record<string, string> = {
  saved: "var(--info)",
  applied: "var(--text-secondary)",
  screening: "var(--info)",
  interview: "var(--gold)",
  "final-interview": "var(--gold-bright)",
  offer: "var(--positive)",
  rejected: "var(--negative)",
  withdrawn: "var(--muted)",
};

export const ACTIVITY_TYPES: { value: string; label: string }[] = [
  { value: "created", label: "Application created" },
  { value: "resume-submitted", label: "Resume submitted" },
  { value: "contacted", label: "Recruiter contacted" },
  { value: "interview-scheduled", label: "Interview scheduled" },
  { value: "interview-completed", label: "Interview completed" },
  { value: "thank-you", label: "Thank-you sent" },
  { value: "offer", label: "Offer received" },
  { value: "rejected", label: "Rejected" },
  { value: "note", label: "Note" },
];
