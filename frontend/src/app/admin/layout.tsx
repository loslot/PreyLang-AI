"use client";

import { AuthProvider } from "@/lib/auth";
import { AdminShell } from "@/components/admin/AdminShell";

// Server-side guard: src/middleware.ts (Admin role only). The API checks the role again on every call.
export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <AdminShell>{children}</AdminShell>
    </AuthProvider>
  );
}
