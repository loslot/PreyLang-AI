"use client";

import { Suspense } from "react";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { LoginForm } from "@/components/auth/LoginForm";
import { usePrefs } from "@/lib/prefs";

export default function AdminLoginPage() {
  const { t } = usePrefs();
  return (
    <AuthFrame earth>
      <h1 className="mb-2 text-2xl font-semibold text-text">{t({ km: "ចូលអ្នកគ្រប់គ្រង", en: "Admin sign in" })}</h1>
      <p className="mb-6 text-sm text-muted">{t({ km: "ប្រើអ៊ីមែល និងពាក្យសម្ងាត់អ្នកគ្រប់គ្រង", en: "Use your administrator email and password." })}</p>
      <Suspense><LoginForm admin /></Suspense>
    </AuthFrame>
  );
}
