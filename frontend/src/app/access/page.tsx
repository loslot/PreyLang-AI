"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft, LogOut } from "lucide-react";
import { Suspense, useState } from "react";
import { logout } from "@/lib/api";
import { Logo } from "@/components/ui/TopBar";
import { usePrefs } from "@/lib/prefs";

function AccessMessage() {
  const params = useSearchParams();
  const { lang } = usePrefs();
  const home = params.get("home") === "/dashboard" ? "/dashboard" : "/admin";
  const requested = params.get("requested") === "admin" ? "admin" : "dashboard";
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const t = (km: string, en: string) => lang === "km" ? km : en;

  async function switchAccount() {
    setBusy(true);
    setError(false);
    try {
      await logout();
      window.location.assign("/login");
    } catch {
      setError(true);
      setBusy(false);
    }
  }

  const homeLabel = home === "/admin" ? t("ផ្ទាំងគ្រប់គ្រង", "Admin dashboard") : t("ផ្ទាំងអ្នកប្រើប្រាស់", "User dashboard");
  const requestedLabel = requested === "admin" ? t("ផ្នែកអ្នកគ្រប់គ្រង", "admin area") : t("ផ្ទាំងអ្នកប្រើប្រាស់", "user dashboard");
  return (
    <main className="grid min-h-dvh place-items-center bg-bg px-4 py-10 text-text">
      <section className="w-full max-w-lg rounded-xl border border-edge bg-panel p-6 shadow-[var(--shadow-card)] sm:p-8">
        <Link href="/" className="mb-8 inline-flex items-center gap-2">
          <Logo className="h-7 w-7" /><span className="font-semibold" lang="en">PreyLang-AI</span>
        </Link>
        <p className="label-caps">{t("ការចូលប្រើគណនី", "Account access")}</p>
        <h1 className="mt-2 text-2xl font-semibold">{t("គណនីនេះមិនអាចបើកទំព័រនេះបានទេ", "This account can’t open this page")}</h1>
        <p className="mt-3 text-muted">
          {t(`ទំព័រដែលបានស្នើសុំគឺ ${requestedLabel}។ គណនីនេះមានសិទ្ធិចូលប្រើ ${homeLabel}។`,
            `You requested the ${requestedLabel}. This account can access the ${homeLabel}.`)}
        </p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Link href={home} className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-accent px-4 font-medium text-on-accent">
            <ArrowLeft aria-hidden className="h-4 w-4" /> {t("បន្តទៅ", "Continue to")} {homeLabel}
          </Link>
          <button type="button" onClick={switchAccount} disabled={busy}
            className="surface inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-edge px-4 text-text disabled:opacity-60">
            <LogOut aria-hidden className="h-4 w-4" /> {busy ? t("កំពុងចាកចេញ…", "Signing out…") : t("ចាកចេញ និងប្តូរគណនី", "Sign out and switch account")}
          </button>
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-muted">{t("មិនអាចចាកចេញបានទេ។ សូមព្យាយាមម្តងទៀត។", "Could not sign out. Please try again.")}</p>}
        <p className="mt-5 text-[15px] text-faint">{t("គណនីមួយប្រើផ្ទាំងគ្រប់គ្រងមួយក្នុងមួយវេន។", "One account is active per browser session.")}</p>
      </section>
    </main>
  );
}

export default function AccessPage() {
  return <Suspense><AccessMessage /></Suspense>;
}
