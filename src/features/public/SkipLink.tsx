/**
 * Skip-to-content link: the first focusable element on every public page (D-12).
 * Focused it is an indigo pill with white text (bg-primary, never white on --coral)
 * and the solid 80% indigo ring (D-21, D-26). focus:z-50 keeps it above the header.
 */
export function SkipLink({ label }: { label: string }) {
  return (
    <a
      href="#main"
      className="sr-only rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:outline-none focus:ring-3 focus:ring-ring/80"
    >
      {label}
    </a>
  );
}
