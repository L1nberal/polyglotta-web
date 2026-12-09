/**
 * The visible "draft, needs review" marker (UI-SPEC Legal pages). Rendered
 * while LEGAL_REVIEWED is false. A sunny tint with a sun border (D-21); the text
 * stays foreground ink, never muted, so the contrast holds.
 */
export function ReviewNotice({ text }: { text: string }) {
  return (
    <div role="note" className="rounded-2xl border border-sun bg-sun-tint p-4 text-sm text-foreground">
      {text}
    </div>
  );
}
