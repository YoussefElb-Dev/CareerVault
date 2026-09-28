/* Local crypto auth — PBKDF2 (WebCrypto), sessions in IndexedDB.
   No network. Passwords never leave this browser unhashed. */

import { db } from "./db";
import type { Session, User } from "./types";

const PBKDF2_ITERATIONS = 310_000;
const SALT_BYTES = 16;
const KEY_BYTES = 32;

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bufToB64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
}

export function generateSalt(): string {
  return bufToB64(crypto.getRandomValues(new Uint8Array(SALT_BYTES)));
}

export async function hashPassword(
  password: string,
  salt: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const saltBytes = Uint8Array.from(atob(salt), (c) => c.charCodeAt(0));
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256",
    },
    key,
    KEY_BYTES * 8,
  );
  return `pbkdf2:${PBKDF2_ITERATIONS}:${toHex(bits)}`;
}

export function newId(prefix = ""): string {
  const raw = crypto.randomUUID();
  return prefix ? `${prefix}_${raw}` : raw;
}

/* ---- Users ---- */

export async function createUser(
  email: string,
  password: string,
  displayName: string,
): Promise<User> {
  const normEmail = email.trim().toLowerCase();
  const existing = await db.users.where("email").equals(normEmail).first();
  if (existing) throw new Error("An account with this email already exists.");
  if (password.length < 8)
    throw new Error("Password must be at least 8 characters.");

  const salt = generateSalt();
  const user: User = {
    id: newId("usr"),
    email: normEmail,
    displayName: displayName.trim() || normEmail.split("@")[0],
    salt,
    passwordHash: await hashPassword(password, salt),
    recoveryHash: "",
    createdAt: new Date().toISOString(),
  };
  await db.users.add(user);
  await seedUserDefaults(user.id);
  return user;
}

export async function authenticate(
  email: string,
  password: string,
): Promise<User> {
  const normEmail = email.trim().toLowerCase();
  const user = await db.users.where("email").equals(normEmail).first();
  if (!user) throw new Error("Invalid email or password.");
  const hash = await hashPassword(password, user.salt);
  if (hash !== user.passwordHash) throw new Error("Invalid email or password.");
  return user;
}

export async function resetPassword(
  email: string,
  oldPassword: string,
  newPassword: string,
): Promise<void> {
  const user = await authenticate(email, oldPassword);
  if (newPassword.length < 8)
    throw new Error("New password must be at least 8 characters.");
  const salt = generateSalt();
  await db.users.update(user.id, {
    salt,
    passwordHash: await hashPassword(newPassword, salt),
  });
}

/* ---- Sessions ---- */

const SESSION_DAYS = 30;

export async function createSession(userId: string): Promise<Session> {
  // prune expired
  await db.sessions.where("expiresAt").below(new Date().toISOString()).delete();
  const session: Session = {
    id: newId("ses"),
    userId,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(
      Date.now() + SESSION_DAYS * 24 * 3600 * 1000,
    ).toISOString(),
  };
  await db.sessions.add(session);
  return session;
}

export async function getSession(): Promise<Session | undefined> {
  const all = await db.sessions.toArray();
  const now = new Date().toISOString();
  return all.find((s) => s.expiresAt > now);
}

export async function currentUserId(): Promise<string | null> {
  const s = await getSession();
  return s?.userId ?? null;
}

export async function signOut(): Promise<void> {
  await db.sessions.clear();
}

async function seedUserDefaults(userId: string) {
  await db.settings.add({
    userId,
    theme: "dark",
    notifyInterviews: true,
    notifyFollowUps: true,
    notifyDeadlines: true,
    notifyOffers: true,
    notifyEvents: false,
    density: "compact",
  });
}

/* ---- Export / import (complete backup) ---- */

export async function exportAll(userId: string) {
  const tables = [
    "profiles",
    "education",
    "experiences",
    "skills",
    "certifications",
    "links",
    "applications",
    "activities",
    "interviews",
    "contacts",
    "offers",
    "tasks",
    "documents",
    "events",
    "savedViews",
    "tags",
  ] as const;
  const data: Record<string, unknown[]> = {};
  for (const t of tables) {
    const table = (db as unknown as Record<string, { toArray(): Promise<unknown[]> }>)[t];
    const rows = await table.toArray();
    data[t] = rows.filter((r) => (r as { userId?: string }).userId === userId);
  }
  return data;
}
