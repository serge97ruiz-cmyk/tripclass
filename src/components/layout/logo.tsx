import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn("size-8", className)} aria-hidden>
      <rect width="32" height="32" rx="8" className="fill-navy-900" />
      <path d="M8 10.5h16" stroke="white" strokeWidth="3" strokeLinecap="round" />
      <path d="M16 10.5v6.5c0 3.2 1.9 5 5 5" stroke="white" strokeWidth="3" strokeLinecap="round" fill="none" />
      <circle cx="23.5" cy="22" r="2.6" className="fill-accent-500" />
    </svg>
  );
}

export function Logo({ inverse = false, className }: { inverse?: boolean; className?: string }) {
  return (
    <Link href="/" className={cn("flex items-center gap-2.5", className)} aria-label="TripClass, ir al inicio">
      <LogoMark />
      <span className={cn("text-xl font-extrabold tracking-tight", inverse ? "text-white" : "text-navy-900")}>
        Trip<span className="text-accent-500">Class</span>
      </span>
    </Link>
  );
}
