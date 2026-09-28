"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { db } from "@/lib/db";
import { getSession, signOut } from "@/lib/auth";
import { seedDemoData } from "@/lib/seed";
import { useLiveQuery } from "dexie-react-hooks";
import type { Profile, User } from "@/lib/types";

interface Toast {
  id: number;
  message: string;
  tone: "info" | "success" | "error";
}

interface AppShellContextValue {
  userId: string | null;
  user: User | undefined;
  profile: Profile | undefined;
  ready: boolean;
  theme: "dark" | "light" | "system";
  setTheme: (t: "dark" | "light" | "system") => void;
  toasts: Toast[];
  toast: (message: string, tone?: Toast["tone"]) => void;
  signOutAndRedirect: () => Promise<void>;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell() {
  const ctx = useContext(AppShellContext);
  if (!ctx) throw new Error("useAppShell must be used inside AppShellProvider");
  return ctx;
}

export function AppShellProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [theme, setThemeState] = useState<"dark" | "light" | "system">("dark");
  const [toasts, setToasts] = useState<Toast[]>([]);

  /* Boot: restore session, apply theme, and allow "Try demo" seeding.
     Runs only in the browser — static export safe. */
  useEffect(() => {
    (async () => {
      const s = await getSession();
      setUserId(s?.userId ?? null);
      const settingsRow = s ? await db.settings.get(s.userId) : undefined;
      if (settingsRow?.theme) setThemeState(settingsRow.theme);
      setReady(true);
    })();
  }, []);

  /* Theme application: data-theme on <html> */
  useEffect(() => {
    const apply = () => {
      const resolved =
        theme === "system"
          ? window.matchMedia("(prefers-color-scheme: dark)").matches
            ? "dark"
            : "light"
          : theme;
      document.documentElement.dataset.theme = resolved;
    };
    apply();
    if (theme === "system") {
      const mq = window.matchMedia("(prefers-color-scheme: dark)");
      mq.addEventListener("change", apply);
      return () => mq.removeEventListener("change", apply);
    }
  }, [theme]);

  const setTheme = useCallback(
    (t: "dark" | "light" | "system") => {
      setThemeState(t);
      if (userId) void db.settings.update(userId, { theme: t }).catch(() => undefined);
    },
    [userId],
  );

  const user = useLiveQuery(
    async () => (userId ? await db.users.get(userId) : undefined),
    [userId],
  );

  const profile = useLiveQuery(
    async () => {
      if (!userId) return undefined;
      const rows = await db.profiles.where("userId").equals(userId).toArray();
      return rows[0];
    },
    [userId],
  );

  const toast = useCallback((message: string, tone: Toast["tone"] = "info") => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3600);
  }, []);

  const signOutAndRedirect = useCallback(async () => {
    await signOut();
    window.location.href = "/";
  }, []);

  const value = useMemo(
    () => ({
      userId,
      user,
      profile,
      ready,
      theme,
      setTheme,
      toasts,
      toast,
      signOutAndRedirect,
    }),
    [userId, user, profile, ready, theme, setTheme, toasts, toast, signOutAndRedirect],
  );

  return <AppShellContext.Provider value={value}>{children}</AppShellContext.Provider>;
}

/* Toast viewport — bottom-right, terminal style */
export function ToastViewport() {
  const { toasts } = useAppShell();
  return (
    <div
      aria-live="polite"
      className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 max-w-[360px]"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="border bg-[var(--elevated)] px-3 py-2 text-xs text-[var(--text)] shadow-lg"
          style={{
            borderColor:
              t.tone === "success"
                ? "var(--positive)"
                : t.tone === "error"
                  ? "var(--negative)"
                  : "var(--border-strong)",
          }}
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
