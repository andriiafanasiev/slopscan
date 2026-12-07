import { Inter } from "next/font/google";
import { Sparkles, ArrowRight } from "lucide-react";

const inter = Inter({ subsets: ["latin"] });

const features = [
  { icon: "🚀", title: "Blazing fast", text: "Supercharge your workflow with cutting-edge AI." },
  { icon: "⚡", title: "Seamless sync", text: "Everything stays in sync, effortlessly." },
  { icon: "🔒", title: "Secure", text: "Bank-grade security for every team." },
];

export default function Landing() {
  return (
    <main className={inter.className}>
      <div className="absolute -top-40 left-1/2 h-96 w-96 rounded-full bg-purple-500 opacity-30 blur-3xl" />
      <section className="bg-gradient-to-br from-indigo-600 via-purple-600 to-pink-500 py-24 text-center text-white">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 backdrop-blur-md">
          <Sparkles className="h-4 w-4" /> AI-powered
        </span>
        <h1 className="bg-gradient-to-r from-white to-purple-200 bg-clip-text text-6xl font-bold text-transparent">
          Unlock the power of your data
        </h1>
        <button className="rounded-full bg-gradient-to-r from-purple-500 to-blue-500 px-6 py-3 shadow-lg shadow-purple-500/50">
          Get started <ArrowRight className="inline h-4 w-4" />
        </button>
      </section>
      <section className="grid grid-cols-3 gap-6 p-12">
        {features.map((f) => (
          <div key={f.title} className="rounded-2xl p-6 shadow-lg transition hover:-translate-y-1">
            <div className="text-3xl">{f.icon}</div>
            <h3 className="font-semibold">{f.title}</h3>
            <p>{f.text}</p>
          </div>
        ))}
        <div className="rounded-2xl p-6 shadow-lg hover:scale-105">Plans</div>
        <div className="rounded-2xl p-6 shadow-lg hover:scale-105">Docs</div>
        <div className="rounded-2xl p-6 shadow-lg hover:scale-105">Blog</div>
      </section>
    </main>
  );
}
