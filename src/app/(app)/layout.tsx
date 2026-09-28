"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";
import { AppShellProvider } from "@/components/shell/AppShell";
import { AppShellChrome } from "@/components/shell/AppShellChrome";

const SECTION_BY_PATH: Record<string, string> = {
  "/home": "dashboard",
  "/applications": "applications",
  "/interviews": "interviews",
  "/calendar": "calendar",
  "/search": "search",
  "/analytics": "analytics",
  "/documents": "documents",
  "/contacts": "contacts",
  "/offers": "offers",
  "/tasks": "tasks",
  "/profile": "profile",
  "/settings": "settings",
  "/help": "help",
};

export default function AppLayout({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const first = "/" + (pathname.split("/").filter(Boolean)[0] ?? "home");
  const section = SECTION_BY_PATH[first] ?? "workspace";

  return (
    <AppShellProvider>
      <AppShellChrome section={section}>
        {children}
      </AppShellChrome>
    </AppShellProvider>
  );
}
