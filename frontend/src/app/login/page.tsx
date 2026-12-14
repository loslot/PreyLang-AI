"use client";

import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { usePrefs } from "@/lib/prefs";

export default function LoginPage() {
  const { t } = usePrefs();
  return (
    <AuthFrame>
      <AuthHeading
        icon={UserRound}
        title={t({ km: "ចូលគណនីអ្នកប្រើ", en: "User sign in" })}
        subtitle={t({ km: "តាមដានភ្លើងក្នុងតំបន់ដែលអ្នកយកចិត្តទុកដាក់។", en: "Follow fires in the areas you care about." })}
      />
      <SocialAuthButtons />
      <Suspense><LoginForm /></Suspense>
    </AuthFrame>
  );
}
