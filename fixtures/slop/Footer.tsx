"use client";

import React from "react";
import Link from "next/link";

export function Footer({ year }: { year: number }) {
  return (
    <footer className="py-8 text-sm text-slate-500">
      © {year} · <Link href="/privacy">Privacy</Link>
    </footer>
  );
}
