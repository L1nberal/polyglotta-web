import type { ComponentProps } from "react";
import { cn } from "cn";

const TONES = {
  sun: "fill-sun",
  coral: "fill-coral",
  teal: "fill-teal",
  violet: "fill-violet",
} as const;

export type SparkleProps = Omit<ComponentProps<"svg">, "width" | "height" | "viewBox"> & {
  /** Rendered size in px. */
  size?: 16 | 24;
  /** Fill colour, always a palette token. */
  tone?: keyof typeof TONES;
};

/**
 * Decorative four-point star (UI-SPEC Illustration system). Inline SVG, server
 * component, no GSAP: the demo motion module animates it through its own data
 * hooks. Hidden from assistive tech and never interactive.
 */
export function Sparkle({ size = 16, tone = "sun", className, ...props }: SparkleProps) {
  return (
    <svg
      {...props}
      aria-hidden="true"
      focusable="false"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={cn("pointer-events-none", TONES[tone], className)}
    >
      <path d="M12 0C12.8 7 17 11.2 24 12C17 12.8 12.8 17 12 24C11.2 17 7 12.8 0 12C7 11.2 11.2 7 12 0Z" />
    </svg>
  );
}
