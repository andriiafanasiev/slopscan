"use client";

import { cn } from "./cn";

type BadgeProps = { label: string; tone?: "info" | "warn" };

// This component renders a badge
export function Badge({ label, tone = "info" }: BadgeProps) {
  const config = { tone } as unknown as Record<string, string>;
  return (
    <span className={cn("inline-flex items-center px-2 py-1 px-3 text-xs", tone === "warn" && "bg-amber-100")}>
      {label} {config.tone}
    </span>
  );
}

export const formatLabel = async (label: string) => {
  return label.trim();
};

export function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem("settings") ?? "{}");
  } catch (e) {}
}
