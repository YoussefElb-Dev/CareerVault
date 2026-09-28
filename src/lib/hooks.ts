"use client";

/* Central client store: current user, session bootstrap, data helpers.
   All reads/writes go through Dexie; useLiveQuery keeps React in sync. */

import { createContext, useContext } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "./db";
import { getSession } from "./auth";
import type { Application, Profile, User } from "./types";

export interface VaultContextValue {
  userId: string;
  user: User | undefined;
  profile: Profile | undefined;
  applications: Application[];
}

export const VaultContext = createContext<VaultContextValue | null>(null);

export function useVault(): VaultContextValue | null {
  return useContext(VaultContext);
}

/* ---- Query hooks (guarded for SSR/prerender) ---- */

export function useUserId(): string | null {
  return useLiveQuery(async () => (await getSession())?.userId ?? null, [], null);
}

export function useUser(userId: string | null) {
  return useLiveQuery(
    async () => (userId ? await db.users.get(userId) : undefined),
    [userId],
  );
}

export function useProfile(userId: string | null) {
  return useLiveQuery(
    async () => {
      if (!userId) return undefined;
      const rows = await db.profiles.where("userId").equals(userId).toArray();
      return rows[0];
    },
    [userId],
  );
}

export function useApplications(userId: string | null) {
  return useLiveQuery(
    async () =>
      userId
        ? await db.applications.where("userId").equals(userId).toArray()
        : [],
    [userId],
  );
}

export function useTable<T>(
  table: keyof typeof db,
  userId: string | null,
) {
  return useLiveQuery(
    async () => {
      if (!userId) return [] as T[];
      const t = (db as unknown as Record<string, { where(index: string): { equals(v: string): { toArray(): Promise<T[]> } } }>)[table];
      return await t.where("userId").equals(userId).toArray();
    },
    [userId, table],
    [],
  );
}

export function useApplication(id: string | null) {
  return useLiveQuery(
    async () => (id ? await db.applications.get(id) : undefined),
    [id],
  );
}
