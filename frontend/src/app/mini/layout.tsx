import type { Metadata, Viewport } from "next";
import "./mini.css";

export const metadata: Metadata = {
  title: "PreyLang AI App",
  description: "Learn about wildfires, see satellite hotspots and help protect Cambodia's forests.",
};

export const viewport: Viewport = { themeColor: "#061638", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default function MiniLayout({ children }: { children: React.ReactNode }) {
  return children;
}
