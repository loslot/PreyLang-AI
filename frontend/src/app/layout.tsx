import type { Metadata, Viewport } from "next";
import { IBM_Plex_Mono, Kantumruy_Pro } from "next/font/google";
import { PrefsProvider } from "@/lib/prefs";
import "./globals.css";

const kantumruy = Kantumruy_Pro({
  subsets: ["khmer", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-kantumruy",
  display: "swap",
});

const plexMono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: "PreyLang-AI",
  description:
    "PreyLang-AI ranks NASA fire detections in Cambodia so forest teams know where to go first.",
};

export const viewport: Viewport = {
  themeColor: "#06110d",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="km" suppressHydrationWarning className={`${kantumruy.variable} ${plexMono.variable}`}>
      <body suppressHydrationWarning className="min-h-dvh antialiased">
        <PrefsProvider>{children}</PrefsProvider>
      </body>
    </html>
  );
}
