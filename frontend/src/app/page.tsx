import Link from "next/link";

// Interim home until the globe landing page (part D). The live public map comes in part D too.
export default function Home() {
  return (
    <main className="grid-lines flex min-h-dvh flex-col items-center justify-center gap-6 bg-night px-6 text-center">
      <h1 className="text-3xl font-semibold text-mist" lang="en">PreyLang-AI</h1>
      <div className="flex gap-3">
        <Link href="/login" className="surface inline-flex min-h-12 items-center rounded-md bg-signal px-5 font-medium text-night">
          Log in · ចូល
        </Link>
        <Link href="/about" className="surface inline-flex min-h-12 items-center rounded-md border border-line px-5 text-mist">
          About · អំពី
        </Link>
      </div>
    </main>
  );
}
