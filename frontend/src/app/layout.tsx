import type { Metadata, Viewport } from "next";
import { MotionFx } from "@/components/ui/MotionFx";
import { TelegramGate } from "@/components/mini/TelegramGate";
import localFont from "next/font/local";
import { PrefsProvider } from "@/lib/prefs";
import { Splash } from "@/components/ui/Splash";
import { config as faConfig } from "@fortawesome/fontawesome-svg-core";
import "@fortawesome/fontawesome-svg-core/styles.css";
import "./globals.css";

// Font Awesome's CSS is imported above, so it must not inject it again at runtime (avoids a flash of huge icons).
faConfig.autoAddCss = false;

/*
 * Fonts are stored in the repo (app/fonts, variable woff2 files from Google Fonts, SIL OFL) instead of
 * next/font/google: that one downloads from Google during every build, and the build crashed whenever
 * Google answered with a font URL without a file extension (failed Vercel deploys).
 */

// Google Sans for both English and Khmer. Google Fonts serves it per script, so it comes in two files (Latin, Khmer)
// joined in --font-google-sans (globals.css): Latin first, and Khmer letters, which the Latin file lacks, fall through
// to the Khmer file. The Khmer one has no metric fallback, so Latin letters never go to Arial.
const googleSansLatin = localFont({
  src: "./fonts/GoogleSans-latin.woff2",
  weight: "400 700",
  variable: "--font-gsans-latin",
  display: "swap",
});

const googleSansKhmer = localFont({
  src: "./fonts/GoogleSans-khmer.woff2",
  weight: "400 700",
  variable: "--font-gsans-khmer",
  display: "swap",
  adjustFontFallback: false,
});

const jetbrains = localFont({
  src: "./fonts/JetBrainsMono-latin.woff2",
  weight: "400 600",
  variable: "--font-jetbrains",
  display: "swap",
});

// Headings in the About page tech stack (font-display).
const spaceGrotesk = localFont({
  src: "./fonts/SpaceGrotesk-latin.woff2",
  weight: "500 700",
  variable: "--font-space-grotesk",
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
    <html lang="km" translate="no" suppressHydrationWarning className={`${googleSansLatin.variable} ${googleSansKhmer.variable} ${jetbrains.variable} ${spaceGrotesk.variable}`}>
      <head>
        {/* Runs before first paint: skip the logo intro if it already played this session
            ("preylang_splash" = SPLASH_KEY in components/ui/Splash.tsx), and apply the saved theme
            (same rule as PrefsProvider) so the intro and page do not flash dark → light. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var h=document.documentElement;if(sessionStorage.getItem("preylang_splash"))h.dataset.splashSeen="1";var t=localStorage.getItem("preylang_theme");if(t!=="light"&&t!=="dark")t=matchMedia("(prefers-color-scheme: light)").matches?"light":"dark";h.dataset.theme=t;h.style.colorScheme=t}catch(e){}`,
          }}
        />
        <noscript>
          <style>{`.splash{display:none!important}[data-brand-logo]{opacity:1!important}`}</style>
        </noscript>
      </head>
      <body suppressHydrationWarning className="min-h-dvh antialiased">
        <Splash />
        <MotionFx />
        <TelegramGate />
        <PrefsProvider>
          {children}
        </PrefsProvider>
      </body>
    </html>
  );
}
