"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Lightbulb } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { SupportedLanguage } from "@/features/analysis/types";
import { cn } from "cn";

type AnswerFormProps = {
  /** Id of the prompt block the input is described by. */
  promptId: string;
  targetLanguage: SupportedLanguage;
  /** True once the hint was shown for this card; the button then stays focusable but inert. */
  hintUsed: boolean;
  onHint: () => void;
  onSubmit: (typed: string) => void;
};

/**
 * The typed answer (STUDY-02). Enter or "Check answer" reveals the card; an
 * empty answer is valid and means "I don't know" (D-10). There is no form
 * element: Enter is handled on the input and is ignored while an IME is
 * composing and on key repeat, so a Chinese or Vietnamese candidate selection
 * never submits (D-11). Show hint is aria-disabled once used so focus is not
 * lost (D-04). Mounted once per card, so it takes focus on mount.
 */
export function AnswerForm({
  promptId,
  targetLanguage,
  hintUsed,
  onHint,
  onSubmit,
}: AnswerFormProps) {
  const t = useTranslations("study");
  const inputId = useId();
  const helpId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");

  useEffect(() => {
    inputRef.current?.focus();
    inputRef.current?.scrollIntoView?.({ block: "nearest" });
  }, []);

  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={inputId}>{t("answer.label")}</Label>
      <Input
        ref={inputRef}
        id={inputId}
        value={typed}
        lang={targetLanguage}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="done"
        aria-describedby={`${promptId} ${helpId}`}
        className="h-11"
        onChange={(event) => setTyped(event.target.value)}
        onKeyDown={(event) => {
          if (event.key !== "Enter") {
            return;
          }

          if (event.nativeEvent.isComposing || event.keyCode === 229 || event.repeat) {
            return;
          }

          event.preventDefault();
          onSubmit(typed);
        }}
      />
      <p id={helpId} className="text-sm text-muted-foreground">
        {t("answer.help")}
      </p>
      <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          size="lg"
          aria-disabled={hintUsed}
          className={cn("max-md:h-11 w-full sm:w-auto", hintUsed && "opacity-50")}
          onClick={() => {
            if (!hintUsed) {
              onHint();
            }
          }}
        >
          <Lightbulb aria-hidden="true" />
          {t("hint.button")}
        </Button>
        <Button
          type="button"
          size="lg"
          className="max-md:h-11 w-full sm:w-auto"
          onClick={() => onSubmit(typed)}
        >
          {t("check")}
        </Button>
      </div>
    </div>
  );
}
