import { cn } from "@/lib/utils";

/** One grey placeholder block for the route loading screens; it stops pulsing under reduced motion. */
export function Pulse({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-muted motion-reduce:animate-none", className)} />;
}
