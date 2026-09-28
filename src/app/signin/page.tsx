"use client";

import { useState } from "react";
import { db } from "@/lib/db";
import { authenticate, createSession, createUser, newId } from "@/lib/auth";
import { seedDemoData } from "@/lib/seed";
import { Button, Input, Label } from "@/components/ui/primitives";
import type { Profile } from "@/lib/types";

type Mode = "signin" | "signup" | "reset";

export default function SignInPage() {
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [oldPassword, setOldPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function enter(userId: string) {
    await createSession(userId);
    const profile = await db.profiles.where("userId").equals(userId).first();
    /* Full location assign — robust across long async handlers (the session
       write can outlive the router instance captured at render time). */
    window.location.assign(profile?.onboardingCompleted ? "/home" : "/onboarding");
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      if (mode === "signup") {
        const user = await createUser(email, password, displayName);
        const profile: Profile = {
          id: newId("prf"),
          userId: user.id,
          firstName: displayName.split(" ")[0] ?? "",
          lastName: displayName.split(" ").slice(1).join(" "),
          preferredName: "",
          email,
          phone: "",
          city: "",
          state: "",
          country: "",
          timeZone: "",
          currentStatus: "",
          targetTitles: [],
          industries: [],
          employmentTypes: [],
          preferredLocations: [],
          remotePreference: "",
          minSalary: null,
          desiredSalary: null,
          preferredCompanySize: "",
          travelWillingness: "",
          relocationWillingness: "",
          onboardingCompleted: false,
          onboardingStep: 0,
          updatedAt: new Date().toISOString(),
        };
        await db.profiles.add(profile);
        await enter(user.id);
      } else if (mode === "signin") {
        const user = await authenticate(email, password);
        await enter(user.id);
      } else {
        const { resetPassword } = await import("@/lib/auth");
        await resetPassword(email, oldPassword, password);
        setMode("signin");
        setError("Password updated. Sign in with your new password.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  async function demo(e: React.MouseEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const demoEmail = `demo@local.vault`;
      const existing = await db.users.where("email").equals(demoEmail).first();
      const user =
        existing ??
        (await createUser(demoEmail, "demo12345", "Demo User"));
      /* createUser seeds settings but not a profile — the demo workspace needs
         one so the app routes to /home instead of hanging on onboarding. */
      const profile = await db.profiles.where("userId").equals(user.id).first();
      if (!profile) {
        await db.profiles.add({
          id: newId("prf"),
          userId: user.id,
          firstName: "Demo",
          lastName: "User",
          preferredName: "Demo",
          email: demoEmail,
          phone: "",
          city: "New York",
          state: "NY",
          country: "United States",
          timeZone: "America/New_York",
          currentStatus: "student",
          targetTitles: [],
          industries: [],
          employmentTypes: [],
          preferredLocations: [],
          remotePreference: "",
          minSalary: null,
          desiredSalary: null,
          preferredCompanySize: "",
          travelWillingness: "",
          relocationWillingness: "",
          onboardingCompleted: true,
          onboardingStep: 8,
          updatedAt: new Date().toISOString(),
        });
      } else if (!profile.onboardingCompleted) {
        await db.profiles.update(profile.id, { onboardingCompleted: true, onboardingStep: 8 });
      }
      await seedDemoData(user.id);
      await enter(user.id);
    } catch {
      setError("Could not start demo.");
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--bg)] px-4">
      <div className="w-full max-w-[380px]">
        <div className="mb-8 text-center">
          <div
            className="num inline-flex h-9 w-9 items-center justify-center rounded-[4px] border border-[var(--border-strong)] text-[13px] font-semibold tracking-tight"
            style={{ color: "var(--gold)" }}
          >
            CV
          </div>
          <h1 className="mt-3 text-lg font-semibold tracking-tight text-[var(--text)]">
            CareerVault
          </h1>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Your job search, run like a trading desk.
          </p>
        </div>

        <div className="border border-[var(--border)] bg-[var(--card)] p-5">
          {/* Mode switch */}
          <div className="mb-4 flex gap-0 text-[12px]" role="tablist">
            {(
              [
                ["signin", "Sign in"],
                ["signup", "Create account"],
              ] as const
            ).map(([m, label]) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setError("");
                }}
                className={`flex-1 border-b-2 px-3 py-2 transition-colors ${
                  mode === m
                    ? "border-[var(--gold)] text-[var(--text)]"
                    : "border-transparent text-[var(--text-secondary)] hover:text-[var(--text)]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === "signup" && (
              <div>
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Jordan Reyes"
                  autoComplete="name"
                  required
                />
              </div>
            )}
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                autoComplete="email"
                required
              />
            </div>
            {mode === "reset" && (
              <div>
                <Label htmlFor="oldpw">Current password</Label>
                <Input
                  id="oldpw"
                  type="password"
                  value={oldPassword}
                  onChange={(e) => setOldPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </div>
            )}
            <div>
              <Label htmlFor="password">
                {mode === "reset" ? "New password" : "Password"}
              </Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === "signup" ? "At least 8 characters" : ""}
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
                minLength={mode === "reset" ? 8 : undefined}
                required
              />
            </div>

            {error && (
              <p role="alert" className="text-[12px] text-[var(--negative)]">
                {error}
              </p>
            )}

            <Button
              type="submit"
              variant="primary"
              className="w-full"
              disabled={busy}
            >
              {busy
                ? "Working…"
                : mode === "signup"
                  ? "Create account"
                  : mode === "reset"
                    ? "Update password"
                    : "Sign in"}
            </Button>
          </form>

          {mode !== "reset" && (
            <button
              onClick={() => setMode("reset")}
              className="mt-3 text-[11.5px] text-[var(--text-secondary)] underline-offset-2 hover:text-[var(--text)] hover:underline"
            >
              Forgot password?
            </button>
          )}
        </div>

        <p className="mt-4 text-center text-[11px] leading-relaxed text-[var(--muted)]">
          Accounts live only in this browser (IndexedDB). No servers, no cloud,
          no tracking.{" "}
          <button onClick={demo} className="text-[var(--gold)] hover:underline">
            Try the demo workspace →
          </button>
        </p>
      </div>
    </main>
  );
}
