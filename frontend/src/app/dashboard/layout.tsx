"use client";

import { AuthProvider } from "@/lib/auth";
import { UserShell } from "@/components/user/UserShell";

// Server-side guard: src/middleware.ts (User role only). The API checks again on every call.
export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <UserShell>{children}</UserShell>
    </AuthProvider>
  );
}
