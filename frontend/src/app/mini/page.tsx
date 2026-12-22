"use client";

import { useEffect, useState } from "react";
import { MiniApp } from "@/components/mini/MiniApp";
import { loadTelegram } from "@/lib/mini/telegram";

const BOT_URL = "https://t.me/PreyLangbot";

/** The Mini App runs only inside Telegram. In a normal browser it points people to the bot instead. */
export default function Page() {
  const [inside, setInside] = useState<boolean | null>(null);
  useEffect(() => {
    loadTelegram().then((app) => setInside(Boolean(app)));
  }, []);

  if (inside === null) return <div className="mini fixed inset-0" />;
  if (inside) return <MiniApp />;
  return (
    <main className="fixed inset-0 grid place-items-center bg-[#061638] px-6 text-center text-white">
      <div className="max-w-sm">
        <h1 className="text-2xl font-bold">PreyLang AI</h1>
        <p className="mt-3 text-white/80" lang="km">កម្មវិធីនេះបើកបានតែក្នុង Telegram ប៉ុណ្ណោះ។</p>
        <p className="mt-1 text-white/80">This app opens only inside Telegram.</p>
        <a href={BOT_URL} className="mt-6 inline-flex min-h-12 items-center justify-center rounded-xl bg-[#2AABEE] px-6 font-semibold text-white">
          Open in Telegram
        </a>
      </div>
    </main>
  );
}
