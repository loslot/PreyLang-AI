import type { Metadata } from "next";

// Secret ranger link: never indexed, never sends the URL as a referrer.
export const metadata: Metadata = {
  title: "PreyLang-AI · Ranger",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function RangerLayout({ children }: { children: React.ReactNode }) {
  return children;
}
