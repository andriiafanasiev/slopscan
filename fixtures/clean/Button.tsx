"use client";

import { cva } from "class-variance-authority";
import { cn } from "./cn";

const button = cva("inline-flex items-center rounded-md px-4 py-2 text-sm", {
  variants: {
    size: { sm: "px-2 py-1 text-xs", lg: "px-6 py-3 text-base" },
  },
});

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { size?: "sm" | "lg" };

export function Button({ className, size, ...props }: ButtonProps) {
  return <button className={cn(button({ size }), "flex-row", className)} onClick={props.onClick} {...props} />;
}

export function Grid({ children }: { children: React.ReactNode }) {
  return <div className="grid grid-cols-2 gap-[13px] md:gap-6">{children}</div>;
}
