"use client";

import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { usePrefs } from "@/lib/prefs";

export default function LoginPage() {
  const { t } = usePrefs();
  return (
    <SpaceAuthLayout>
      <div className="space-stagger mb-7">
        <p className="text-[12px] font-semibold uppercase tracking-[0.18em] text-[#38bdf8]">{t({ km: "ចូលគណនីអ្នកប្រើ", en: "User sign in" })}</p>
        <h1 className="mt-2 text-[30px] font-semibold leading-tight tracking-tight text-white">{t({ km: "សូមស្វាគមន៍ការត្រឡប់មកវិញ", en: "Welcome back" })}</h1>
        <p className="mt-2 text-[15px] text-[#94a3b8]">{t({ km: "ចូលដើម្បីតាមដានភ្លើងព្រៃ និងរបាយការណ៍របស់អ្នក។", en: "Sign in to follow fire alerts and your reports." })}</p>
      </div>
      <SocialAuthButtons space />
      <Suspense><LoginForm /></Suspense>
    </SpaceAuthLayout>
  );
}
