"use client";

import { Suspense } from "react";
import { ShieldCheck } from "lucide-react";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { AuthHeading } from "@/components/auth/AuthHeading";
import { AuthCard3D } from "@/components/auth/AuthCard3D";
import { LoginForm } from "@/components/auth/LoginForm";
import { usePrefs } from "@/lib/prefs";

export default function AdminLoginPage() {
  const { t } = usePrefs();
  return (
    <AuthFrame>
      <AuthCard3D tone="indigo">
        <AuthHeading
          icon={ShieldCheck}
          tone="indigo"
          tag={t({ km: "អ្នកគ្រប់គ្រង", en: "Admin" })}
          title={t({ km: "ចូលអ្នកគ្រប់គ្រង", en: "Admin sign in" })}
          subtitle={t({ km: "ប្រើអ៊ីមែល និងពាក្យសម្ងាត់អ្នកគ្រប់គ្រង", en: "Use your administrator email and password." })}
        />
        <Suspense><LoginForm admin /></Suspense>
      </AuthCard3D>
    </AuthFrame>
  );
}
