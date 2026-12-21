"use client";

import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { SpaceAuthLayout } from "@/components/auth/SpaceAuthLayout";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { AuthCard3D } from "@/components/auth/AuthCard3D";
import { LoginForm } from "@/components/auth/LoginForm";
import { usePrefs } from "@/lib/prefs";

export default function AdminLoginPage() {
  const { t } = usePrefs();
  return (
    <SpaceAuthLayout>
      <AuthCard3D>
        <AuthHeading
          icon={ShieldCheck}
          tag={t({ km: "អ្នកគ្រប់គ្រង", en: "Admin" })}
          title={t({ km: "ចូលអ្នកគ្រប់គ្រង", en: "Admin sign in" })}
          subtitle={t({ km: "ប្រើអ៊ីមែល និងពាក្យសម្ងាត់អ្នកគ្រប់គ្រង", en: "Use your administrator email and password." })}
        />
        <Suspense><LoginForm admin /></Suspense>
      </AuthCard3D>
    </SpaceAuthLayout>
  );
}
