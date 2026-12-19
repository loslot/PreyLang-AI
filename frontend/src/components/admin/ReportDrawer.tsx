"use client";

import { num } from "@/lib/format";
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, Camera, ClipboardCheck, Clock3, Download, Expand, ExternalLink, Flame, ImageOff, Images, MapPin, User, X, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { fetchIncidentDetail, type FieldReport, type IncidentDetail } from "@/lib/api";
import { A } from "@/lib/adminStrings";
import { DUR, EASE, usePrefs } from "@/lib/prefs";
import { S } from "@/lib/strings";
import { cambodiaTime } from "@/lib/time";
import { btn } from "@/components/admin/PageHeader";
import { Chip } from "@/components/admin/ui";
import { PhotoViewer, reportPhotoUrl, type GalleryPhoto } from "@/components/admin/PhotoViewer";
import { PriorityBadge, ScoreBadge, StatusBadge } from "./IncidentBadges";

const T = {
  report: { km: "របាយការណ៍", en: "Report" },
  note: { km: "កំណត់ចំណាំពីអ្នកយាម", en: "Note from the field" },
  noNote: { km: "គ្មានកំណត់ចំណាំ", en: "No note was written." },
  noPhoto: { km: "គ្មានរូបថត", en: "No photo was sent." },
  photoFailed: { km: "មិនអាចបើករូបថតបានទេ", en: "Could not load the photo." },
  enlarge: { km: "ពង្រីករូបថត", en: "Enlarge photo" },
  enlargeShort: { km: "ពង្រីក", en: "Enlarge" },
  full: { km: "ទំហំពេញ", en: "Full size" },
  download: { km: "ទាញយក", en: "Download" },
  photosOfFire: { km: "រូបថតទាំងអស់នៃភ្លើងនេះ", en: "All photos of this fire" },
  thisOne: { km: "របាយការណ៍នេះ", en: "this report" },
  reporter: { km: "អ្នករាយការណ៍", en: "Reporter" },
  unknown: { km: "មិនស្គាល់", en: "Not given" },
  sent: { km: "ផ្ញើនៅ", en: "Sent" },
  reviewedAt: { km: "បានពិនិត្យនៅ", en: "Reviewed" },
  linkedFire: { km: "ភ្លើងដែលពាក់ព័ន្ធ", en: "Linked fire" },
  noIncident: { km: "របាយការណ៍នេះមិនភ្ជាប់នឹងភ្លើងណាមួយទេ។", en: "This report is not linked to a fire." },
  loading: { km: "កំពុងផ្ទុក…", en: "Loading…" },
  incidentFailed: { km: "មិនអាចផ្ទុកព័ត៌មានភ្លើងបានទេ", en: "Could not load the fire details." },
  place: { km: "ទីតាំង", en: "Place" },
  date: { km: "កាលបរិច្ឆេទ", en: "Date" },
  coords: { km: "កូអរដោនេ", en: "Coordinates" },
  detections: { km: "ចំណុចភ្លើង", en: "Detections" },
  team: { km: "ក្រុម", en: "Team" },
  openIncident: { km: "បើកភ្លើងនេះ", en: "Open this fire" },
  otherReports: { km: "របាយការណ៍ផ្សេងទៀតលើភ្លើងនេះ", en: "Other reports on this fire" },
};

const SECTION = "rounded-[14px] border border-edge bg-panel p-4";

interface Props {
  report: FieldReport;
  kindLabel: { km: string; en: string };
  kindStyle: { Icon: LucideIcon; color: string };
  /** Label for another report's kind (for the "other reports" list). */
  labelFor: (kind: FieldReport["kind"]) => { km: string; en: string };
  onClose: () => void;
  onReview: (r: FieldReport) => void;
  onOpenReport: (id: number) => void;
}

/** Right-side drawer with everything about one field report and the fire it belongs to. */
export function ReportDrawer({ report: r, kindLabel, kindStyle, labelFor, onClose, onReview, onOpenReport }: Props) {
  const { t, lang, reduceMotion } = usePrefs();
  const [incident, setIncident] = useState<IncidentDetail | null>(null);
  const [incError, setIncError] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [viewer, setViewer] = useState<string | null>(null);
  const [ratio, setRatio] = useState<number | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  // New report: back to the top, reload the linked fire.
  useEffect(() => {
    scroll.current?.scrollTo({ top: 0 });
    setPhotoFailed(false);
    setRatio(null);
    setIncident(null);
    setIncError(false);
    if (r.incident_id === null) return;
    let live = true;
    fetchIncidentDetail(r.incident_id)
      .then((d) => live && setIncident(d))
      .catch(() => live && setIncError(true));
    return () => {
      live = false;
    };
  }, [r.id, r.incident_id]);

  const { Icon, color } = kindStyle;
  const photo = reportPhotoUrl(r.id);
  const others = incident?.reports.filter((x) => x.id !== r.id) ?? [];
  // Every photo on this fire (this report first), for the strip and the full-screen viewer.
  const photoReports = [r, ...others].filter((x) => x.has_photo);
  const gallery: GalleryPhoto[] = photoReports.map((x) => ({
    src: reportPhotoUrl(x.id),
    label: `${t(labelFor(x.kind))} · #${x.id} · ${cambodiaTime(x.created_at, lang)}`,
  }));
  const pill = "inline-flex min-h-9 items-center gap-1.5 rounded-full border border-edge bg-panel px-3 text-[13px] font-medium text-text transition-colors hover:bg-raised";

  const facts: [LucideIcon, string, React.ReactNode][] = [
    [User, t(T.reporter), r.reporter || <span className="text-muted">{t(T.unknown)}</span>],
    [Clock3, t(T.sent), <span key="s" className="num">{cambodiaTime(r.created_at, lang)} <span className="text-muted">(UTC+7)</span></span>],
  ];
  if (r.reviewed_at) facts.push([ClipboardCheck, t(T.reviewedAt), <span key="r" className="num">{cambodiaTime(r.reviewed_at, lang)}</span>]);

  return (
    <div className="fixed inset-0 z-50">
      <motion.div
        aria-hidden
        className="absolute inset-0 bg-[rgb(10_20_15/0.4)]"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.2 }}
        onClick={onClose}
      />
      <motion.aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="report-drawer-title"
        initial={reduceMotion ? { opacity: 0 } : { x: 40, opacity: 0 }}
        animate={reduceMotion ? { opacity: 1 } : { x: 0, opacity: 1 }}
        exit={reduceMotion ? { opacity: 0 } : { x: 40, opacity: 0 }}
        transition={{ duration: DUR.panel, ease: EASE }}
        className="absolute inset-y-0 right-0 flex w-full flex-col border-l border-edge bg-panel sm:w-[560px] lg:w-[680px]"
      >
        <header className="flex items-center gap-3 border-b border-edge px-5 py-4">
          <span
            aria-hidden
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full"
            style={{ color, background: `color-mix(in srgb, ${color} 14%, var(--color-panel))` }}
          >
            <Icon className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="report-drawer-title" className="truncate text-base font-semibold text-text">{t(kindLabel)}</h2>
            <p className="num text-[13px] text-muted">{t(T.report)} #{r.id}</p>
          </div>
          {r.reviewed_at ? <Chip variant="team">{t(A.reviewed)}</Chip> : <Chip variant="reviewing">{t(A.needsReview)}</Chip>}
          <button
            type="button"
            onClick={onClose}
            aria-label={t(S.close)}
            autoFocus
            className="grid h-10 w-10 shrink-0 place-items-center rounded-[10px] border border-edge bg-panel text-text transition-colors hover:bg-raised"
          >
            <X aria-hidden className="h-[18px] w-[18px]" />
          </button>
        </header>

        <div ref={scroll} className="scroll-quiet flex flex-1 flex-col gap-4 overflow-y-auto p-5">
          {/* Photo: large and uncropped, on a blurred copy of itself */}
          {r.has_photo ? (
            photoFailed ? (
              <div className="grid h-56 place-items-center rounded-[16px] border border-edge bg-raised text-sm text-muted">
                <span className="flex items-center gap-2"><ImageOff aria-hidden className="h-4 w-4" /> {t(T.photoFailed)}</span>
              </div>
            ) : (
              <figure className="m-0">
                <button
                  type="button"
                  onClick={() => setViewer(photo)}
                  aria-label={t(T.enlarge)}
                  className="group relative block w-full overflow-hidden rounded-[16px] border border-edge bg-black"
                  style={{ aspectRatio: ratio ? String(Math.max(0.75, Math.min(ratio, 1.8))) : "4 / 3" }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- decorative blurred fill */}
                  <img src={photo} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover opacity-60 blur-2xl" />
                  {/* eslint-disable-next-line @next/next/no-img-element -- private, session-protected photo */}
                  <img
                    src={photo}
                    alt={t(T.enlarge)}
                    onError={() => setPhotoFailed(true)}
                    onLoad={(e) => setRatio(e.currentTarget.naturalWidth / Math.max(1, e.currentTarget.naturalHeight))}
                    className="relative h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.015]"
                  />
                  <span className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-[13px] font-medium text-white opacity-90 backdrop-blur transition-opacity group-hover:opacity-100">
                    <Expand aria-hidden className="h-3.5 w-3.5" /> {t(T.enlargeShort)}
                  </span>
                </button>
                <figcaption className="mt-2.5 flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setViewer(photo)} className={pill}>
                    <Expand aria-hidden className="h-4 w-4 text-accent" /> {t(T.enlargeShort)}
                  </button>
                  <a href={photo} target="_blank" rel="noreferrer" className={pill}>
                    <ExternalLink aria-hidden className="h-4 w-4 text-accent" /> {t(T.full)}
                  </a>
                  <a href={photo} download={`report-${r.id}.jpg`} className={pill}>
                    <Download aria-hidden className="h-4 w-4 text-accent" /> {t(T.download)}
                  </a>
                </figcaption>
              </figure>
            )
          ) : (
            <p className="flex items-center gap-2 rounded-[14px] border border-dashed border-edge px-4 py-3 text-sm text-muted">
              <Camera aria-hidden className="h-4 w-4" /> {t(T.noPhoto)}
            </p>
          )}

          {/* Every photo sent for this fire */}
          {photoReports.length > 1 && (
            <section className={SECTION}>
              <h3 className="label-caps mb-3 flex items-center gap-2">
                <Images aria-hidden className="h-4 w-4 text-accent" /> {t(T.photosOfFire)} ({photoReports.length})
              </h3>
              <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {photoReports.map((x) => (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => setViewer(reportPhotoUrl(x.id))}
                      className={`group relative block aspect-square w-full overflow-hidden rounded-[10px] border-2 bg-raised ${x.id === r.id ? "border-accent" : "border-transparent hover:border-edge"}`}
                      aria-label={`${t(labelFor(x.kind))} #${x.id}`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- private, session-protected photo */}
                      <img src={reportPhotoUrl(x.id)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105" />
                      <span className="num absolute inset-x-0 bottom-0 truncate bg-gradient-to-t from-black/75 to-transparent px-1.5 pb-1 pt-4 text-left text-[12px] text-white">
                        #{x.id}{x.id === r.id ? ` · ${t(T.thisOne)}` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Note */}
          {r.has_video && (
            <video controls playsInline preload="metadata" className="max-h-[420px] w-full rounded-xl bg-black" src={"/api/v1/reports/" + r.id + "/video?scope=admin"}>
              Video playback is not supported by this browser.
            </video>
          )}
          {r.gemini_review && (
            <section className={SECTION}>
              <h3 className="label-caps mb-2">Gemini visual review · {r.gemini_review.classification} · {r.gemini_review.confidence} confidence</h3>
              <p className="text-sm leading-relaxed text-text">{lang === "km" ? r.gemini_review.summary_km : r.gemini_review.summary_en}</p>
              <p className="mt-2 text-xs text-muted">Preliminary visual assessment only. Admin verification required; this is not the wildfire forecast.</p>
            </section>
          )}
          <section className={SECTION}>
            <h3 className="label-caps mb-2">{t(T.note)}</h3>
            {r.note ? (
              <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-text">{r.note}</p>
            ) : (
              <p className="text-sm text-muted">{t(T.noNote)}</p>
            )}
          </section>

          {/* Who and when */}
          <dl className={`${SECTION} grid gap-3`}>
            {facts.map(([FIcon, k, v]) => (
              <div key={k} className="flex items-start gap-3 text-sm">
                <FIcon aria-hidden className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                <dt className="w-28 shrink-0 text-muted">{k}</dt>
                <dd className="m-0 min-w-0 font-medium text-text">{v}</dd>
              </div>
            ))}
          </dl>

          {/* Linked fire */}
          <section className={SECTION}>
            <h3 className="label-caps mb-3 flex items-center gap-2">
              <Flame aria-hidden className="h-4 w-4 text-fire" /> {t(T.linkedFire)}
            </h3>
            {r.incident_id === null ? (
              <p className="text-sm text-muted">{t(T.noIncident)}</p>
            ) : incError ? (
              <p className="text-sm text-danger">{t(T.incidentFailed)}</p>
            ) : !incident ? (
              <div className="space-y-2" aria-label={t(T.loading)}>
                <div className="h-4 w-2/3 animate-pulse rounded bg-raised" />
                <div className="h-4 w-1/2 animate-pulse rounded bg-raised" />
                <div className="h-4 w-3/5 animate-pulse rounded bg-raised" />
              </div>
            ) : (
              <>
                <div className="mb-3 flex flex-wrap gap-2">
                  <PriorityBadge score={incident.priority_score} showLabel />
                  <StatusBadge status={incident.status} />
                  <ScoreBadge level={incident.risk_level} score={incident.max_score} />
                </div>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  {(
                    [
                      [t(T.place), incident.protected_area_name ?? t(S.outsidePA), false],
                      [t(T.date), `${incident.incident_date}, ${incident.local_time.length > 10 ? incident.local_time.slice(11, 16) : incident.local_time}`, true],
                      [t(T.coords), `${incident.latitude.toFixed(4)}, ${incident.longitude.toFixed(4)}`, true],
                      [t(T.detections), `${num(incident.detection_count)} · ${num(incident.max_frp, 1)} MW`, true],
                      [t(T.team), incident.team_name ?? t(A.unassigned), false],
                    ] as [string, string, boolean][]
                  ).map(([k, v, mono]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted">{k}</dt>
                      <dd className={`m-0 font-medium text-text ${mono ? "num" : ""}`}>{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="mt-4 flex flex-wrap gap-2">
                  <Link
                    href={`/admin/incidents?date=${incident.incident_date}&incident=${incident.id}`}
                    className={btn("outline", "sm")}
                  >
                    <Flame aria-hidden className="h-4 w-4" /> {t(T.openIncident)} #{incident.id}
                  </Link>
                  <a
                    href={`https://www.google.com/maps?q=${incident.latitude},${incident.longitude}`}
                    target="_blank"
                    rel="noreferrer"
                    className={btn("outline", "sm")}
                  >
                    <MapPin aria-hidden className="h-4 w-4" /> Google Maps <ArrowUpRight aria-hidden className="h-3.5 w-3.5" />
                  </a>
                </div>

                {others.length > 0 && (
                  <div className="mt-4 border-t border-edge pt-3">
                    <p className="mb-2 text-[13px] font-medium text-muted">{t(T.otherReports)} ({others.length})</p>
                    <ul className="flex flex-col gap-1.5">
                      {others.map((o) => (
                        <li key={o.id}>
                          <button
                            type="button"
                            onClick={() => onOpenReport(o.id)}
                            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors hover:bg-raised"
                          >
                            <span className="font-medium text-text">{t(labelFor(o.kind))}</span>
                            <span className="num text-[13px] text-muted">#{o.id} · {cambodiaTime(o.created_at, lang)}</span>
                            {!o.reviewed_at && <span aria-hidden className="ml-auto h-2 w-2 rounded-full bg-warn" />}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </>
            )}
          </section>
        </div>

        <footer className="flex items-center justify-end gap-2 border-t border-edge px-5 py-3.5">
          <button type="button" onClick={onClose} className={btn("outline", "sm")}>
            {t(S.close)}
          </button>
          {!r.reviewed_at && (
            <button type="button" onClick={() => onReview(r)} className={btn("primary", "sm")}>
              <ClipboardCheck aria-hidden className="h-4 w-4" /> {t(A.markReviewed)}
            </button>
          )}
        </footer>
      </motion.aside>
      {viewer && <PhotoViewer src={viewer} gallery={gallery.length ? gallery : undefined} onClose={() => setViewer(null)} />}
    </div>
  );
}
