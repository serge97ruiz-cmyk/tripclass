"use client";

import Image from "next/image";
import { MapPin } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";

const OPTIMISED_HOSTS = [/^images\.unsplash\.com$/, /\.supabase\.co$/];

function isOptimisable(src: string): boolean {
  try {
    const { protocol, hostname } = new URL(src);
    return protocol === "https:" && OPTIMISED_HOSTS.some((re) => re.test(hostname));
  } catch {
    return false;
  }
}

/**
 * Trip/destination photo that degrades to a branded placeholder when the
 * image is missing or fails to load, so layouts never break.
 */
export function TripImage({
  src, alt, label, sizes, priority, className,
}: {
  src: string | null | undefined;
  alt: string;
  label?: string;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={cn("absolute inset-0 flex flex-col items-center justify-center gap-2 bg-navy-800 text-navy-100", className)} role="img" aria-label={alt}>
        {label && <MapPin className="size-6 opacity-70" aria-hidden />}
        {label && <span className="px-4 text-center text-sm font-semibold">{label}</span>}
      </div>
    );
  }
  if (!isOptimisable(src)) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt} className={cn("absolute inset-0 size-full object-cover", className)} loading={priority ? "eager" : "lazy"} onError={() => setFailed(true)} />;
  }
  return <Image src={src} alt={alt} fill sizes={sizes} priority={priority} className={cn("object-cover", className)} onError={() => setFailed(true)} />;
}
