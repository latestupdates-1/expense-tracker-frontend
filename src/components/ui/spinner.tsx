import { LoaderCircle } from "lucide-react";

import { cn } from "@/lib/utils";

/** Small inline loading indicator for buttons and pending states. */
export function Spinner({ className }: { className?: string }) {
  return (
    <LoaderCircle
      aria-hidden="true"
      className={cn("size-4 animate-spin motion-reduce:animate-none", className)}
    />
  );
}
