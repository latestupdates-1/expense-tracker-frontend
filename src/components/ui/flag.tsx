"use client";

import { Globe } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/utils";

interface FlagProps {
  /** ISO 3166-1 alpha-2 country/region code, e.g. `RW`. */
  code: string;
  className?: string;
}

/**
 * Country flag served by FlagCDN (`https://flagcdn.com`) as a small static
 * PNG with a 2x source. Decorative by default because every usage pairs it
 * with the country name or code as text. Falls back to a neutral globe icon
 * when the code is invalid or the CDN image cannot be loaded.
 */
export function Flag({ code, className }: FlagProps) {
  const normalized = code.trim().toLowerCase();
  const isValid = /^[a-z]{2}$/.test(normalized);
  const [failedCode, setFailedCode] = useState<string | null>(null);

  if (!isValid || failedCode === normalized) {
    return <Globe aria-hidden="true" className="size-3.5 shrink-0 text-ink-secondary" />;
  }

  return (
    // FlagCDN serves tiny, already-optimised static assets; next/image adds no
    // value here and would require a remote-pattern round trip per flag.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={`https://flagcdn.com/w80/${normalized}.png`}
      srcSet={`https://flagcdn.com/w80/${normalized}.png 1x, https://flagcdn.com/w160/${normalized}.png 2x`}
      width={20}
      height={15}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
      onError={() => setFailedCode(normalized)}
      className={cn("block h-full w-full object-cover", className)}
    />
  );
}
