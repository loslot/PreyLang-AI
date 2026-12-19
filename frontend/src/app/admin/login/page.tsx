"use client";

import { ShieldCheck } from "lucide-react";
import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { usePrefs } from "@/lib/prefs";

export default function AdminLoginPage() {
  const { t } = usePrefs();
  return (
    <SpaceAuthLayout>
      <div className="space-stagger mb-8">
        <p className="inline-flex items-center gap-2 rounded-full border border-[#8b5cf6]/35 bg-[#8b5cf6]/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-[#c4b5fd]">
          <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
          {t({ km: "អ្នកគ្រប់គ្រង", en: "Administrator" })}
        </p>
        <h1 className="mt-4 text-[30px] font-semibold leading-tight tracking-tight text-white">{t({ km: "ចូលអ្នកគ្រប់គ្រង", en: "Admin sign in" })}</h1>
        <p className="mt-2 text-[15px] text-[#94a3b8]">{t({ km: "ប្រើអ៊ីមែល និងពាក្យសម្ងាត់អ្នកគ្រប់គ្រង", en: "Use your administrator email and password." })}</p>
      </div>
      <Suspense><LoginForm admin /></Suspense>
    </SpaceAuthLayout>
  );
}
