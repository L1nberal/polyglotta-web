import { useTranslations } from "next-intl";
import { HSK_STAGES, levelDisplay } from "./levels";
import type { HskStage, LevelScale } from "./levels";
import { CEFR_LEVELS } from "./types";
import type { Cefr } from "./types";

/** Level -> underline color, literal so Tailwind generates each class. */
const LEGEND_TOKEN_CLASSES: Record<Cefr, string> = {
  A1: "decoration-cefr-a1",
  A2: "decoration-cefr-a2",
  B1: "decoration-cefr-b1",
  B2: "decoration-cefr-b2",
  C1: "decoration-cefr-c1",
  C2: "decoration-cefr-c2",
};

/** HSK stage -> underline color (the same band tokens the passage words use). */
const HSK_STAGE_TOKEN_CLASSES: Record<HskStage, string> = {
  a: "decoration-cefr-a2",
  b: "decoration-cefr-b2",
  c: "decoration-cefr-c2",
};

const ITEM_CLASSES = "px-0.5 text-foreground underline decoration-2 underline-offset-4";

type CefrLegendProps = {
  /** Which scale to show, from the stored values of the result. Defaults to CEFR. */
  scale?: LevelScale;
  /** Add the dashed Name sample; set only when the passage has a name (G-05-1b). */
  showName?: boolean;
  /**
   * Show the level lead-in and the level samples. Defaults to true; false when the
   * result carries no levels (the server's word levels are off, G-05-12), which
   * leaves only the Common word and Name samples.
   */
  showLevels?: boolean;
};

/**
 * Maps each underline color to its level text, so the level is never conveyed
 * by color alone (WCAG 1.4.1), plus a dotted sample for common words and, when
 * the passage has a name, a dashed sample for names. The CEFR scale lists the
 * six levels; the HSK scale lists the three HSK 3.0 stages. With showLevels
 * false the lead-in and every level sample are omitted.
 */
export function CefrLegend({ scale = "cefr", showName = false, showLevels = true }: CefrLegendProps) {
  const t = useTranslations("analysis");

  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
      {showLevels ? <span>{t("legend")}</span> : null}
      {showLevels
        ? scale === "hsk"
          ? HSK_STAGES.map(({ stage, label }) => (
              <span key={stage} className={`${ITEM_CLASSES} ${HSK_STAGE_TOKEN_CLASSES[stage]}`}>
                {label}
              </span>
            ))
          : CEFR_LEVELS.map((level) => (
              <span key={level} className={`${ITEM_CLASSES} ${LEGEND_TOKEN_CLASSES[level]}`}>
                {levelDisplay(level)}
              </span>
            ))
        : null}
      <span className="px-0.5 text-foreground underline decoration-1 decoration-dotted decoration-muted-foreground underline-offset-4">
        {t("legendCommon")}
      </span>
      {showName ? (
        <span className="px-0.5 text-foreground underline decoration-1 decoration-dashed decoration-muted-foreground underline-offset-4">
          {t("nameTag")}
        </span>
      ) : null}
    </div>
  );
}
