"use client";

import { Suspense } from "react";
import { LoginForm } from "@/components/auth/LoginForm";
import { AuthFrame } from "@/components/auth/AuthFrame";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";
import { usePrefs } from "@/lib/prefs";

export default function LoginPage() {
  const { t } = usePrefs();
  return <AuthFrame earth><h1 className="mb-6 text-2xl font-semibold text-text">{t({ km: "ចូលគណនីអ្នកប្រើ", en: "User sign in" })}</h1><SocialAuthButtons /><Suspense><LoginForm /></Suspense></AuthFrame>;
}
