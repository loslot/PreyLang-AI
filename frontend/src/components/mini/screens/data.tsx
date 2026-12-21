"use client";

import places from "@/lib/mini/places.json";
import { S } from "@/lib/mini/strings";
import type { Lang } from "@/lib/prefs";
import { ageText, cambodiaTime } from "@/lib/time";
import { useMini } from "../context";
import { Note } from "../ui";

export type Bbox = [number, number, number, number];
export interface District { en: string; km: string; bbox: Bbox }
export interface Province extends District { districts: District[] }
export const PROVINCES = places as unknown as Province[];

export const provinceName = (en: string | null | undefined, lang: Lang) => PROVINCES.find((p) => p.en === en)?.[lang] ?? en ?? "";
export const districtName = (province: string | null, en: string | null, lang: Lang) =>
  PROVINCES.find((p) => p.en === province)?.districts.find((d) => d.en === en)?.[lang] ?? en ?? "";

export function placeLabel(r: { province: string | null; district: string | null; protected_area?: string | null }, lang: Lang): string {
  return [districtName(r.province, r.district, lang), provinceName(r.province, lang)].filter(Boolean).join(", ") || (r.protected_area ?? "—");
}

/** How fresh the NASA data is. Never shows old or missing data as if it were live. */
export function DataState({ lastImport, stale }: { lastImport: string | null; stale: boolean }) {
  const { t, lang } = useMini();
  if (!lastImport) return <Note tone="warn">{t(S.noData)}</Note>;
  if (stale) return <Note tone="warn">{t(S.oldData)} {cambodiaTime(lastImport, lang)}</Note>;
  return <p className="text-[13.5px] text-muted"><span aria-hidden className="mr-1.5 inline-block h-2 w-2 rounded-full bg-success" />{t(S.updated)} {ageText(lastImport, lang)}</p>;
}

/** The website marks data older than two 3-hour imports as old. */
export const isStale = (iso: string | null) => !iso || Date.now() - Date.parse(iso) > 6 * 3_600_000;
