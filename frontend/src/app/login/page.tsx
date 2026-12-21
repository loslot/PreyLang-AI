"use client";

import { Suspense } from "react";
import { UserRound } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { AuthCard3D } from "@/components/auth/AuthCard3D";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { usePrefs } from "@/lib/prefs";

export default function LoginPage() {
  const { t } = usePrefs();
  return (
    <SpaceAuthLayout>
      <AuthCard3D>
        <AuthHeading
          icon={UserRound}
          title={t({ km: "ចូលគណនីអ្នកប្រើ", en: "User sign in" })}
          subtitle={t({ km: "តាមដានភ្លើងក្នុងតំបន់ដែលអ្នកយកចិត្តទុកដាក់។", en: "Follow fires in the areas you care about." })}
        />
        <SocialAuthButtons />
        <Suspense><LoginForm /></Suspense>
      </AuthCard3D>
    </SpaceAuthLayout>
  );
}
