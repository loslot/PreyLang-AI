"use client";

import { Send } from "lucide-react";
import AlertsPanel from "@/components/admin/AlertsPanel";
import { PageHeader } from "@/components/admin/PageHeader";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";

export default function AlertsPage() {
  const { t } = usePrefs();
  return (
    <>
      <PageHeader icon={Send} title={t(A.alerts)} sub={t(A.subAlerts)} />
      <AlertsPanel />
    </>
  );
}
