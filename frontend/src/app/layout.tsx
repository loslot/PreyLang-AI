import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Kantumruy_Pro } from "next/font/google";
import { PrefsProvider } from "@/lib/prefs";
import "./globals.css";

const kantumruy = Kantumruy_Pro({
  subsets: ["khmer", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-kantumruy",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PreyLang-AI",
  description:
    "PreyLang-AI ranks NASA fire detections in Cambodia so forest teams know where to go first.",
  // The app has its own ខ្មែរ/EN switch. Browser translation rewrites the DOM before React hydrates
  // (wrapping text in <font>), which breaks hydration and DOM updates.
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  themeColor: "#121D18",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="km" translate="no" suppressHydrationWarning className={`${inter.variable} ${kantumruy.variable} ${jetbrains.variable}`}>
      <body suppressHydrationWarning className="min-h-dvh antialiased">
        <PrefsProvider>{children}</PrefsProvider>
      </body>
    </html>
  );
}
