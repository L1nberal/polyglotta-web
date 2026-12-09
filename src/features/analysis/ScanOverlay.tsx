/**
 * Processing overlay laid over the textarea while a scan runs (SCAN-03, D-10).
 * Decorative and inert: it never takes pointer events or announces anything;
 * the role=status line in PassageInput carries the state for assistive tech.
 *
 * The moving layer exists only under motion-safe. Under motion-reduce it is
 * hidden and a static bar sits at the bottom instead. The overlay clips itself
 * (rather than its wrapper) so the textarea focus ring is never cut off.
 */
export function ScanOverlay() {
  return (
    <div
      data-slot="scan-overlay"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-lg"
    >
      <div className="absolute inset-0 motion-safe:animate-scan-sweep motion-reduce:hidden">
        <div className="h-8 bg-linear-to-t from-primary/15 to-transparent" />
        <div className="h-0.5 bg-primary" />
      </div>
      <div className="absolute inset-x-0 bottom-0 hidden h-1 bg-primary/20 motion-reduce:block" />
    </div>
  );
}
