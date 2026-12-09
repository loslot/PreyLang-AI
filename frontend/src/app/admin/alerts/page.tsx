"use client";

import AlertsPanel from "@/components/admin/AlertsPanel";
import { PageHeader } from "@/components/admin/PageHeader";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";

export default function AlertsPage() {
  const { t } = usePrefs();
  return (
    <>
      <PageHeader title={t(A.alerts)} sub="Telegram" />
      <div className="mx-auto w-full max-w-5xl px-4 pb-8 md:px-6">
        <AlertsPanel />
      </div>
    </>
  );
}
