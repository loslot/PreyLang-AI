"use client";

import Link from "next/link";
import { Camera, ClipboardCheck, Clock3, Flame, Inbox, User, Users } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { fetchReports, reviewReport, type FieldReport } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN_OUTLINE, btn, PageHeader } from "@/components/admin/PageHeader";
import { Card, Chip, EmptyState, Segmented, useToast } from "@/components/admin/ui";
import { PhotoViewer, reportPhotoUrl } from "@/components/admin/PhotoViewer";

const KIND = {
  fire: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" },
  farm_burning: { km: "ដុតចម្ការ", en: "Farm burning" },
  false_alarm: { km: "ការប្រកាសខុស", en: "False alarm" },
  put_out: { km: "បានពន្លត់", en: "Put out" },
};

type Mode = "review" | "all";

export default function ReportsPage() {
  const { t } = usePrefs();
  const toast = useToast();
  const [mode, setMode] = useState<Mode>("review");
  const [rows, setRows] = useState<FieldReport[] | null>(null);
  const [counts, setCounts] = useState<Partial<Record<Mode, number>>>({});
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const onlyNew = mode === "review";

  const load = useCallback(() => {
    fetchReports(onlyNew)
      .then((r) => {
        setRows(r);
        setCounts((c) => ({ ...c, [onlyNew ? "review" : "all"]: r.length }));
      })
      .catch((e) => setError(String(e.message)));
  }, [onlyNew]);
  useEffect(() => {
    load();
    const timer = window.setInterval(() => { if (!document.hidden) load(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [load]);

  const markReviewed = (r: FieldReport) =>
    reviewReport(r.id)
      .then(() => {
        toast(t(A.reviewed));
        load();
      })
      .catch((e) => setError(String(e.message)));

  return (
    <>
      <PageHeader icon={ClipboardCheck} title={t(A.reports)} sub={t(A.subReports)}>
        <Segmented<Mode>
          label={t(A.reports)}
          value={mode}
          onChange={setMode}
          options={[
            { value: "review", label: t(A.toReview), count: counts.review },
            { value: "all", label: t(A.all), count: counts.all },
          ]}
        />
      </PageHeader>

      {error && (
        <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {error}
        </p>
      )}

      {rows === null ? (
        <div className="grid gap-6 md:grid-cols-2">
          {[0, 1].map((k) => (
            <div key={k} className="h-36 animate-pulse rounded-card border border-edge bg-panel" />
          ))}
        </div>
      ) : rows.length === 0 ? (
        <Card>
          {onlyNew ? (
            <EmptyState
              icon={ClipboardCheck}
              title={t(A.nothingToReview)}
              className="py-[72px]"
              action={
                <Link href="/admin/teams" className={BTN_OUTLINE}>
                  <Users aria-hidden className="h-[18px] w-[18px]" /> {t(A.manageTeams)}
                </Link>
              }
            >
              {t(A.nothingToReviewHelp)}
            </EmptyState>
          ) : (
            <EmptyState icon={Inbox} title={t(A.noReports)} className="py-[72px]">
              {t(A.nothingToReviewHelp)}
            </EmptyState>
          )}
        </Card>
      ) : (
        <ul className="grid gap-6 md:grid-cols-2">
          {rows.map((r) => (
            <li key={r.id}>
              <Card as="article" className="flex h-full flex-col p-5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="inline-flex min-w-0 items-center gap-1.5 font-semibold text-text">
                    <Flame aria-hidden className="h-[15px] w-[15px] shrink-0 text-accent" />
                    {t(KIND[r.kind])}
                    {r.incident_id !== null && <span className="num font-normal text-muted">· {t(A.fireNo)} #{r.incident_id}</span>}
                  </span>
                  <span className="ml-auto">
                    {r.reviewed_at ? <Chip variant="team">{t(A.reviewed)}</Chip> : <Chip variant="reviewing">{t(A.needsReview)}</Chip>}
                  </span>
                </div>
                {r.note && <p className="mt-2.5 text-sm text-text">{r.note}</p>}
                <div className="mt-auto flex flex-wrap items-center gap-x-3.5 gap-y-2 pt-3 text-xs text-muted">
                  {r.reporter && (
                    <span className="inline-flex items-center gap-1.5">
                      <User aria-hidden className="h-[15px] w-[15px] text-accent" /> {r.reporter}
                    </span>
                  )}
                  <span className="num inline-flex items-center gap-1.5">
                    <Clock3 aria-hidden className="h-[15px] w-[15px] text-accent" /> {r.created_at.slice(0, 16).replace("T", " ")} UTC
                  </span>
                  {r.has_photo && (
                    <button type="button" className="inline-flex items-center gap-1.5 font-medium text-accent underline-offset-2 hover:underline" onClick={() => setPhoto(reportPhotoUrl(r.id))}>
                      <Camera aria-hidden className="h-[15px] w-[15px]" /> {t(A.viewPhoto)}
                    </button>
                  )}
                  {!r.reviewed_at && (
                    <button type="button" className={`${btn("outline", "sm")} ml-auto`} onClick={() => markReviewed(r)}>
                      <ClipboardCheck aria-hidden className="h-4 w-4" /> {t(A.markReviewed)}
                    </button>
                  )}
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      {photo && <PhotoViewer src={photo} onClose={() => setPhoto(null)} />}
    </>
  );
}
