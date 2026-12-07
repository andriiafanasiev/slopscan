import { Fraunces, Inter } from "next/font/google";
import { ArrowRight, Gauge, RefreshCw, Shield } from "lucide-react";

const display = Fraunces({ subsets: ["latin"] });
const body = Inter({ subsets: ["latin"] });

const features = [
  { icon: Gauge, title: "Reports in 2 seconds", text: "Queries run on a columnar copy of your data, not your production database." },
  { icon: RefreshCw, title: "Sync every 5 minutes", text: "Postgres, Stripe and HubSpot are pulled on a fixed schedule you can see." },
  { icon: Shield, title: "SOC 2 Type II", text: "Audited yearly. The report is available on request." },
];

export default function Landing() {
  return (
    <main className={body.className}>
      <nav className="sticky top-0 border-b border-stone-200 bg-white/80 backdrop-blur dark:bg-black/20">
        <a href="/">Ledger</a> <span aria-label="Language">🇺🇦 UA</span>
      </nav>
      <section className="bg-stone-50 py-24">
        <h1 className={`${display.className} text-6xl font-semibold text-stone-900`}>Revenue reports your finance team trusts</h1>
        <a href="/signup" className="inline-flex items-center gap-2 rounded-md bg-emerald-700 px-5 py-3 text-white shadow-sm hover:bg-emerald-800">
          Start a 14-day trial <ArrowRight className="h-4 w-4" />
        </a>
      </section>
      <section className="grid gap-8 p-12 md:grid-cols-[2fr_1fr_1fr]">
        {features.map(({ icon: Icon, title, text }) => (
          <div key={title} className="border-t border-stone-300 pt-4">
            <Icon className="h-5 w-5 text-emerald-700" />
            <h3 className="font-semibold">{title}</h3>
            <p>{text}</p>
          </div>
        ))}
        <a href="/social" className="hover:scale-110">in</a>
      </section>
      <footer className="text-sm text-stone-500">© 2026 Ledger Inc. All rights reserved™</footer>
    </main>
  );
}
