export type MascotMood = "hello" | "cheer" | "think";
export type MascotSize = 24 | 48 | 64 | 96 | 112 | 128;

const WHITE = "fill-primary-foreground";
const LINE = "fill-none stroke-primary-foreground";
const HIDE = " opacity-0";
const UP = "translate(0 -2)";

/**
 * Polyglot's mascot (D-36, UI-SPEC G-06-3.3): the brand mark's sibling. An
 * indigo bubble with the mark's vertical-left diagonal tail, white eyes with
 * ink pupils, white brows and mouths, and sun cheeks. It is the expressive
 * character (hero, auth, tour, empty states, summary), never the header logo.
 *
 * Every part carries a `data-mascot-part` hook so the motion recipes can move
 * it. All twelve parts render for every mood: a mood only changes visibility
 * (`opacity-0`) and fixed transform attributes, never which parts exist.
 * globals.css gives every part `transform-box: fill-box` with a centre origin
 * (the body's origin is its base) and the brows and smile their round caps and
 * stroke widths, so this markup stays small: it ships in the auth chunk.
 * Decorative only: server-safe inline SVG, token colours, no text, no title,
 * no role.
 */
export function Mascot({
  mood = "hello",
  size = 64,
  className = "",
}: {
  mood?: MascotMood;
  size?: MascotSize;
  className?: string;
}) {
  const cheer = mood === "cheer";
  const think = mood === "think";
  // Think glances up and to the left, raises the left brow and presses the smile flat.
  const pupil = think ? "translate(-1.5 -1.5)" : undefined;

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      className={`pointer-events-none shrink-0 ${className}`.trim()}
      data-mascot-mood={mood}
    >
      <path
        data-mascot-part="body"
        className="fill-primary"
        d="M14 6H50A10 10 0 0 1 60 16V36A10 10 0 0 1 50 46H28L14 59V46A10 10 0 0 1 4 36V16A10 10 0 0 1 14 6Z"
      />
      <circle data-mascot-part="eye-l" className={WHITE} cx={23} cy={24} r={7.5} />
      <circle data-mascot-part="eye-r" className={WHITE} cx={41} cy={24} r={7.5} />
      <circle data-mascot-part="pupil-l" className="fill-foreground" cx={23} cy={24} r={3.4} transform={pupil} />
      <circle data-mascot-part="pupil-r" className="fill-foreground" cx={41} cy={24} r={3.4} transform={pupil} />
      <path data-mascot-part="brow-l" className={LINE} d="M16 12Q23 8 30 12" transform={cheer || think ? UP : undefined} />
      <path data-mascot-part="brow-r" className={LINE} d="M34 12Q41 8 48 12" transform={cheer ? UP : undefined} />
      <path
        data-mascot-part="mouth-smile"
        className={LINE + (cheer ? HIDE : "")}
        d="M26 36Q32 41 38 36"
        transform={think ? "scale(1 0.35)" : undefined}
      />
      <ellipse data-mascot-part="mouth-open" className={WHITE + HIDE} cx={32} cy={37} rx={3.4} ry={4.2} />
      <path data-mascot-part="mouth-grin" className={WHITE + (cheer ? "" : HIDE)} d="M24 34Q32 44 40 34Z" />
      <circle data-mascot-part="cheek-l" className="fill-sun" cx={14} cy={33} r={3.2} />
      <circle data-mascot-part="cheek-r" className="fill-sun" cx={50} cy={33} r={3.2} />
    </svg>
  );
}
