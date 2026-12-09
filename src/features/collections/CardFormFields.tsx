"use client";

import type { ReactNode, RefObject } from "react";
import { useTranslations } from "next-intl";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { levelDisplay, levelsForTarget } from "@/features/analysis/levels";
import { POS_ORDER } from "@/features/analysis/types";
import type { Level, Pos, SupportedLanguage } from "@/features/analysis/types";
import type { CardFieldError, CardFormErrors, CardFormValues, CardTextField } from "./useCardForm";

export type CardFieldRefs = {
  word: RefObject<HTMLInputElement | null>;
  phonetic: RefObject<HTMLInputElement | null>;
  meaning: RefObject<HTMLTextAreaElement | null>;
  example: RefObject<HTMLTextAreaElement | null>;
};

type CardFormFieldsProps = {
  /** Unique per dialog instance so label/error ids never collide. */
  idPrefix: string;
  values: CardFormValues;
  errors: CardFormErrors;
  /** While a request is in flight every input is read-only (Overlay contract). */
  readOnly: boolean;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  fieldRefs: CardFieldRefs;
  /** Offer the Level select; false while the server's word-level switch is off (G-05-12). */
  wordLevels?: boolean;
  onText: (field: CardTextField, value: string) => void;
  onPos: (value: Pos | "") => void;
  onCefr: (value: Level | "") => void;
};

const CONTROL_HEIGHT = "max-md:h-11 md:h-9";

/** Radix forbids an empty item value: this reserved value maps to "" at the component boundary (real codes never start with "__"). */
export const UNSPECIFIED_VALUE = "__unspecified__";

/**
 * The six fields of the card form in their fixed order: Word, Phonetic,
 * Meaning, Example, then Part of speech and Level side by side from `sm`.
 * There is no image control of any kind (D-01). Word, phonetic and example
 * carry the target language, the meaning the native language, so screen
 * readers and fonts pick the right voice. With the server's word-level switch
 * off the Level field is not rendered, and the stored level rides along
 * unchanged in `values.cefr` (G-05-12).
 */
export function CardFormFields({
  idPrefix,
  values,
  errors,
  readOnly,
  targetLanguage,
  nativeLanguage,
  fieldRefs,
  wordLevels = true,
  onText,
  onPos,
  onCefr,
}: CardFormFieldsProps) {
  const t = useTranslations("collections");
  const analysisT = useTranslations("analysis");

  // The scale for the learner's target, plus a stored value from the other scale (a
  // legacy card) so it stays selected once and is saved unchanged.
  const offered: readonly Level[] = levelsForTarget(targetLanguage);
  const levelOptions: readonly Level[] =
    values.cefr !== "" && !offered.includes(values.cefr) ? [...offered, values.cefr] : offered;

  function errorText(error: CardFieldError): string {
    return error.key === "tooLong"
      ? t("cards.form.errors.tooLong", { max: error.max })
      : t(`cards.form.errors.${error.key}`);
  }

  function field(name: CardTextField, optional: boolean, control: (props: ControlProps) => ReactNode) {
    const error = errors[name];
    const id = `${idPrefix}-${name}`;
    const errorId = `${id}-error`;

    return (
      <div className="flex flex-col gap-2">
        <Label htmlFor={id} className="font-semibold">
          <span>
            {t(`cards.form.${name}`)}
            {optional ? (
              <span className="font-normal text-muted-foreground"> {t("cards.form.optional")}</span>
            ) : null}
          </span>
        </Label>
        {control({
          id,
          readOnly,
          "aria-invalid": error ? true : undefined,
          "aria-describedby": error ? errorId : undefined,
        })}
        {error ? (
          <p id={errorId} role="alert" className="break-words text-sm text-destructive">
            {errorText(error)}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {field("word", false, (props) => (
        <Input
          {...props}
          ref={fieldRefs.word}
          lang={targetLanguage}
          autoComplete="off"
          value={values.word}
          className={CONTROL_HEIGHT}
          onChange={(event) => onText("word", event.target.value)}
        />
      ))}
      {field("phonetic", true, (props) => (
        <Input
          {...props}
          ref={fieldRefs.phonetic}
          lang={targetLanguage}
          autoComplete="off"
          value={values.phonetic}
          className={CONTROL_HEIGHT}
          onChange={(event) => onText("phonetic", event.target.value)}
        />
      ))}
      {field("meaning", false, (props) => (
        <Textarea
          {...props}
          ref={fieldRefs.meaning}
          lang={nativeLanguage}
          value={values.meaning}
          className="min-h-20 resize-y"
          onChange={(event) => onText("meaning", event.target.value)}
        />
      ))}
      {field("example", true, (props) => (
        <Textarea
          {...props}
          ref={fieldRefs.example}
          lang={targetLanguage}
          value={values.example}
          className="min-h-28 resize-y"
          onChange={(event) => onText("example", event.target.value)}
        />
      ))}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${idPrefix}-pos`} className="font-semibold">
            {t("cards.form.pos")}
          </Label>
          <Select
            value={values.pos === "" ? UNSPECIFIED_VALUE : values.pos}
            disabled={readOnly}
            onValueChange={(value) => onPos(value === UNSPECIFIED_VALUE ? "" : (value as Pos))}
          >
            <SelectTrigger id={`${idPrefix}-pos`} className="w-full">
              <SelectValue>
                {values.pos === "" ? t("cards.form.unspecified") : analysisT(`posName.${values.pos}`)}
              </SelectValue>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={UNSPECIFIED_VALUE}>{t("cards.form.unspecified")}</SelectItem>
              {POS_ORDER.map((pos) => (
                <SelectItem key={pos} value={pos}>
                  {analysisT(`posName.${pos}`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {wordLevels ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={`${idPrefix}-cefr`} className="font-semibold">
              {t("cards.form.cefr")}
            </Label>
            <Select
              value={values.cefr === "" ? UNSPECIFIED_VALUE : values.cefr}
              disabled={readOnly}
              onValueChange={(value) => onCefr(value === UNSPECIFIED_VALUE ? "" : (value as Level))}
            >
              <SelectTrigger id={`${idPrefix}-cefr`} className="w-full">
                <SelectValue>
                  {values.cefr === "" ? t("cards.form.unspecified") : levelDisplay(values.cefr)}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNSPECIFIED_VALUE}>{t("cards.form.unspecified")}</SelectItem>
                {levelOptions.map((level) => (
                  <SelectItem key={level} value={level}>
                    {levelDisplay(level)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
      </div>
    </div>
  );
}

type ControlProps = {
  id: string;
  readOnly: boolean;
  "aria-invalid": true | undefined;
  "aria-describedby": string | undefined;
};
