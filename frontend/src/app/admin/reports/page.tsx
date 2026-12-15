"use client";

import Link from "next/link";
import { Camera, CircleSlash, ClipboardCheck, Clock3, Droplets, Flame, Inbox, Sprout, User, Users, type LucideIcon } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useCallback, useEffect, useState } from "react";
import { fetchReports, reviewReport, type FieldReport } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { usePrefs } from "@/lib/prefs";
import { BTN_OUTLINE, btn, PageHeader } from "@/components/admin/PageHeader";
import { Card, Chip, EmptyState, Segmented, useToast } from "@/components/admin/ui";
import { PhotoViewer, reportPhotoUrl } from "@/components/admin/PhotoViewer";
import { ReportDrawer } from "@/components/admin/ReportDrawer";

const KIND = {
  fire: { km: "ភ្លើងពិតប្រាកដ", en: "Real fire" },
  farm_burning: { km: "ដុតចម្ការ", en: "Farm burning" },
  false_alarm: { km: "ការប្រកាសខុស", en: "False alarm" },
  put_out: { km: "បានពន្លត់", en: "Put out" },
};

/** Icon + colour per report kind (fire colours only for fire). */
const KIND_STYLE: Record<FieldReport["kind"], { Icon: LucideIcon; color: string }> = {
  fire: { Icon: Flame, color: "var(--color-fire-high)" },
  farm_burning: { Icon: Sprout, color: "var(--color-fire-low)" },
  false_alarm: { Icon: CircleSlash, color: "var(--color-muted)" },
  put_out: { Icon: Droplets, color: "var(--color-accent)" },
};

type Mode = "review" | "all";

export default function ReportsPage() {
  const { t } = usePrefs();
  const toast = useToast();
  // Open on "All" so every report is visible on the first visit; "To review" is a filter of the same list.
  const [mode, setMode] = useState<Mode>("all");
  const [allRows, setAllRows] = useState<FieldReport[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [photo, setPhoto] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const onlyNew = mode === "review";
  const toReview = allRows?.filter((r) => !r.reviewed_at) ?? null;
  const rows = onlyNew ? toReview : allRows;
  // Looked up in the full list, so marking a report reviewed (or switching tabs) keeps the drawer open.
  const open = allRows?.find((r) => r.id === openId) ?? null;
  const closeDrawer = useCallback(() => setOpenId(null), []);
  const counts: Partial<Record<Mode, number>> = allRows ? { all: allRows.length, review: toReview?.length } : {};

  const load = useCallback(() => {
    fetchReports()
      .then((r) => {
        setAllRows(r);
        setError(null);
      })
      .catch((e) => setError(String(e.message)));
  }, []);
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
              <Card
                as="article"
                tabIndex={0}
                aria-label={`${t(KIND[r.kind])} #${r.id}`}
                onClick={() => setOpenId(r.id)}
                onKeyDown={(e) => {
                  if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
                    e.preventDefault();
                    setOpenId(r.id);
                  }
                }}
                className={`relative flex h-full cursor-pointer flex-col overflow-hidden p-5 transition-[border-color,box-shadow,transform] hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-lg focus-visible:border-accent ${r.reviewed_at ? "" : "pl-6"}`}
              >
                {!r.reviewed_at && <span aria-hidden className="absolute inset-y-0 left-0 w-1" style={{ background: KIND_STYLE[r.kind].color }} />}
                <div className="flex items-start gap-3">
                  <span
                    aria-hidden
                    className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
                    style={{ color: KIND_STYLE[r.kind].color, background: `color-mix(in srgb, ${KIND_STYLE[r.kind].color} 14%, var(--color-panel))` }}
                  >
                    {(() => {
                      const Icon = KIND_STYLE[r.kind].Icon;
                      return <Icon className="h-5 w-5" strokeWidth={1.9} />;
                    })()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-text">{t(KIND[r.kind])}</p>
                    {r.incident_id !== null && (
                      <p className="num text-[13px] text-muted">
                        {t(A.fireNo)} #{r.incident_id}
                      </p>
                    )}
                  </div>
                  <span className="shrink-0">
                    {r.reviewed_at ? <Chip variant="team">{t(A.reviewed)}</Chip> : <Chip variant="reviewing">{t(A.needsReview)}</Chip>}
                  </span>
                </div>
                {r.note && (
                  <p className="mt-3.5 rounded-lg border-l-2 border-edge bg-raised/50 px-3 py-2 text-sm leading-relaxed text-text">{r.note}</p>
                )}
                <div className="mt-auto pt-4">
                  <div className="flex flex-wrap items-center gap-x-3.5 gap-y-2 border-t border-edge pt-3.5 text-[13px] text-muted">
                    {r.reporter && (
                      <span className="inline-flex items-center gap-1.5">
                        <User aria-hidden className="h-[15px] w-[15px] text-accent" /> {r.reporter}
                      </span>
                    )}
                    <span className="num inline-flex items-center gap-1.5">
                      <Clock3 aria-hidden className="h-[15px] w-[15px] text-accent" /> {r.created_at.slice(0, 16).replace("T", " ")} UTC
                    </span>
                    {r.has_photo && (
                      <button
                        type="button"
                        className="inline-flex items-center gap-1.5 rounded-full bg-raised px-2.5 py-1 font-medium text-accent transition-colors hover:bg-accent/15"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPhoto(reportPhotoUrl(r.id));
                        }}
                      >
                        <Camera aria-hidden className="h-[15px] w-[15px]" /> {t(A.viewPhoto)}
                      </button>
                    )}
                    {!r.reviewed_at && (
                      <button type="button" className={`${btn("outline", "sm")} ml-auto`} onClick={(e) => {
                        e.stopPropagation();
                        markReviewed(r);
                      }}>
                        <ClipboardCheck aria-hidden className="h-4 w-4" /> {t(A.markReviewed)}
                      </button>
                    )}
                  </div>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}
      <AnimatePresence>
        {open && (
          <ReportDrawer
            key="report-drawer"
            report={open}
            kindLabel={KIND[open.kind]}
            kindStyle={KIND_STYLE[open.kind]}
            labelFor={(k) => KIND[k]}
            onClose={closeDrawer}
            onReview={markReviewed}
            onOpenReport={setOpenId}
          />
        )}
      </AnimatePresence>
      {photo && <PhotoViewer src={photo} onClose={() => setPhoto(null)} />}
    </>
  );
}
