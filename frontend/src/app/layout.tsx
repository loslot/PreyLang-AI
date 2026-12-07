import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Cambodia Wildfire Risk & Early Warning Hub",
  description:
    "Real-time NASA FIRMS wildfire hotspot tracking, Open-Meteo fire-weather enrichment, ML risk scoring, and Gemini Khmer early-warning advisories for Cambodia.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Noto+Sans+Khmer:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning className="min-h-screen antialiased selection:bg-amber-500/30 selection:text-amber-100">
        {children}
      </body>
    </html>
  );
}
