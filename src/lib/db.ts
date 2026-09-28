import Dexie, { type EntityTable } from "dexie";
import type {
  Activity,
  Application,
  CalendarEvent,
  Certification,
  Contact,
  Document,
  Education,
  Experience,
  Interview,
  LinkItem,
  Offer,
  Profile,
  ProfileItem,
  SavedView,
  Session,
  Settings,
  Skill,
  TagDef,
  Task,
  User,
} from "./types";

export class CareerVaultDB extends Dexie {
  users!: EntityTable<User, "id">;
  sessions!: EntityTable<Session, "id">;
  profiles!: EntityTable<Profile, "id">;
  education!: EntityTable<Education, "id">;
  experiences!: EntityTable<Experience, "id">;
  skills!: EntityTable<Skill, "id">;
  certifications!: EntityTable<Certification, "id">;
  links!: EntityTable<LinkItem, "id">;
  applications!: EntityTable<Application, "id">;
  activities!: EntityTable<Activity, "id">;
  interviews!: EntityTable<Interview, "id">;
  contacts!: EntityTable<Contact, "id">;
  offers!: EntityTable<Offer, "id">;
  tasks!: EntityTable<Task, "id">;
  documents!: EntityTable<Document, "id">;
  events!: EntityTable<CalendarEvent, "id">;
  savedViews!: EntityTable<SavedView, "id">;
  settings!: EntityTable<Settings, "userId">;
  tags!: EntityTable<TagDef, "id">;
  profileItems!: EntityTable<ProfileItem, "id">;

  constructor() {
    super("careervault");
    this.version(1).stores({
      users: "id, email",
      sessions: "id, userId, expiresAt",
      profiles: "id, userId",
      education: "id, userId",
      experiences: "id, userId",
      skills: "id, userId",
      certifications: "id, userId",
      links: "id, userId",
      applications: "id, userId, companyName, jobTitle, status, appliedDate, archived",
      activities: "id, userId, applicationId, date",
      interviews: "id, userId, applicationId, date",
      contacts: "id, userId, name, company",
      offers: "id, userId, applicationId, status",
      tasks: "id, userId, dueDate, status",
      documents: "id, userId, category",
      events: "id, userId, date, applicationId",
      savedViews: "id, userId, section",
      settings: "userId",
      tags: "id, userId, name",
      profileItems: "id, userId, section",
    });
  }
}

export const db = new CareerVaultDB();
