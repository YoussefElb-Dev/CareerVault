"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

/* Splash / entry: picks route by session state. Static-export safe. */

export default function RootPage() {
  const [route, setRoute] = useState<"checking" | "signin" | "app">("checking");

  useEffect(() => {
    import("@/lib/auth").then(async ({ getSession }) => {
      const s = await getSession();
      setRoute(s ? "app" : "signin");
    });
  }, []);

  if (route === "checking") {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg)]">
        <div className="eyebrow">CareerVault</div>
      </main>
    );
  }

  if (route === "signin") {
    window.location.replace("/signin");
    return (
      <main className="flex min-h-screen items-center justify-center bg-[var(--bg)]">
        <div className="eyebrow">CareerVault</div>
      </main>
    );
  }

  window.location.replace("/home");
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--bg)]">
      <div className="eyebrow">CareerVault</div>
    </main>
  );
}
