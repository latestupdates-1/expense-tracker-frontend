import { ImageIcon } from "lucide-react";
import Image from "next/image";

import { cn } from "@/lib/utils";

interface BrowserFrameProps {
  /** File name inside `public/landing/`. */
  file: string;
  alt: string;
  width: number;
  height: number;
  /** True when `public/landing/<file>` exists at build time. */
  exists: boolean;
  sizes: string;
  aspectClassName?: string;
  priority?: boolean;
  className?: string;
}

/**
 * Browser-style frame for landing page screenshots. When the image file is
 * missing, a neutral placeholder with the same aspect ratio is shown instead.
 */
export function BrowserFrame({
  file,
  alt,
  width,
  height,
  exists,
  sizes,
  aspectClassName = "aspect-[4/3]",
  priority = false,
  className,
}: BrowserFrameProps) {
  return (
    <div
      className={cn(
        "overflow-hidden rounded-[14px] border border-line bg-surface shadow-[var(--shadow-frame)]",
        className,
      )}
    >
      <div
        aria-hidden="true"
        className="flex h-8 items-center gap-1.5 border-b border-line bg-surface px-3.5"
      >
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
        <span className="size-2.5 rounded-full bg-line" />
      </div>
      <div
        className={cn(
          "relative w-full overflow-hidden bg-subtle-strong",
          aspectClassName,
        )}
      >
        {exists ? (
          <Image
            src={`/landing/${file}`}
            alt={alt}
            width={width}
            height={height}
            sizes={sizes}
            priority={priority}
            loading={priority ? undefined : "lazy"}
            className="h-full w-full object-cover object-left-top"
          />
        ) : (
          <div
            role="img"
            aria-label={alt}
            className="flex h-full w-full flex-col items-center justify-center gap-2 px-4 text-center"
          >
            <ImageIcon className="size-6 text-ink-muted" aria-hidden="true" />
            <span className="text-sm font-medium text-ink-secondary">
              Screenshot coming soon
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
