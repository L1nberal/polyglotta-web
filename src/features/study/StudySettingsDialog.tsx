"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { SETTINGS_FIELD_ORDER } from "./settings-validation";
import type { SettingsFieldName, SettingsFormErrors, SettingsFormValues } from "./settings-validation";
import { settingsErrorKey } from "./study-errors";
import { useStudySettings } from "./useStudySettings";

type StudySettingsDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  displayName: string;
  /** Runs after a successful save, once the dialog has asked to close. */
  onSaved: () => void;
  /** Lets the owner return focus to its trigger when the dialog closes. */
  onCloseAutoFocus?: (event: Event) => void;
};

const EMPTY_VALUES: SettingsFormValues = {
  newCardsPerDay: "",
  maxReviewsPerDay: "",
  learningSteps: "",
};

/**
 * The Study settings dialog (STUDY-04, D-13, D-15). Follows the Phase 3 overlay
 * contract: while saving, submit reads "Please wait", every way out is blocked.
 * Client checks mirror the API and send nothing; the server stays the authority.
 */
export function StudySettingsDialog({
  open,
  onOpenChange,
  collectionId,
  displayName,
  onSaved,
  onCloseAutoFocus,
}: StudySettingsDialogProps) {
  const t = useTranslations();
  const baseId = useId();
  const { load, pending, submit } = useStudySettings(collectionId, open);
  const [values, setValues] = useState<SettingsFormValues>(EMPTY_VALUES);
  const [errors, setErrors] = useState<SettingsFormErrors>({});
  const [serverCode, setServerCode] = useState<string | null>(null);
  const refs = {
    newCardsPerDay: useRef<HTMLInputElement>(null),
    maxReviewsPerDay: useRef<HTMLInputElement>(null),
    learningSteps: useRef<HTMLInputElement>(null),
  };

  // Every open starts from a clean state; the loaded values fill the fields.
  useEffect(() => {
    setErrors({});
    setServerCode(null);

    if (load.status === "loaded") {
      setValues(load.values);
    } else {
      setValues(EMPTY_VALUES);
    }
  }, [open, load]);

  const loaded = load.status === "loaded";
  const fieldsLocked = pending || !loaded;

  function focusField(name: SettingsFieldName) {
    // After the re-render that sets aria-invalid, so assistive tech announces it.
    queueMicrotask(() => refs[name].current?.focus());
  }

  function setField(name: SettingsFieldName, value: string) {
    setValues((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (pending || !loaded) return;

    setServerCode(null);

    const outcome = await submit(values);

    if (outcome.ok) {
      setErrors({});
      onSaved();
      return;
    }

    if (outcome.kind === "busy") return;

    if (outcome.kind === "invalid") {
      setErrors(outcome.errors);
      const first = SETTINGS_FIELD_ORDER.find((name) => outcome.errors[name] !== undefined);

      if (first) focusField(first);
      return;
    }

    setErrors({});
    setServerCode(outcome.code);
    focusField("newCardsPerDay");
  }

  const fields: {
    name: SettingsFieldName;
    label: string;
    help: string;
    inputMode?: "numeric";
    isSteps?: boolean;
  }[] = [
    {
      name: "newCardsPerDay",
      label: t("study.settings.newPerDay.label"),
      help: t("study.settings.newPerDay.help"),
      inputMode: "numeric",
    },
    {
      name: "maxReviewsPerDay",
      label: t("study.settings.maxReviews.label"),
      help: t("study.settings.maxReviews.help"),
      inputMode: "numeric",
    },
    {
      name: "learningSteps",
      label: t("study.settings.steps.label"),
      help: t("study.settings.steps.help"),
      isSteps: true,
    },
  ];

  return (
    <Dialog open={open} onOpenChange={(next) => (pending ? undefined : onOpenChange(next))}>
      <DialogContent
        closeLabel={t("collections.cancel")}
        closeDisabled={pending}
        className="sm:max-w-md"
        onEscapeKeyDown={(event) => {
          if (pending) event.preventDefault();
        }}
        onInteractOutside={(event) => {
          if (pending) event.preventDefault();
        }}
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <form onSubmit={handleSubmit} noValidate className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{t("study.settings.title")}</DialogTitle>
            <DialogDescription>
              {t("study.settings.description", { collection: displayName })}
            </DialogDescription>
          </DialogHeader>
          {serverCode ? (
            <p role="alert" className="break-words text-sm text-destructive">
              {t(settingsErrorKey(serverCode))}
            </p>
          ) : null}
          {load.status === "loading" ? (
            <p role="status" className="text-sm text-muted-foreground">
              {t("study.settings.loading")}
            </p>
          ) : null}
          {load.status === "error" ? (
            <p role="alert" className="break-words text-sm text-destructive">
              {t("study.settings.loadError")}
            </p>
          ) : (
            fields.map((field) => {
              const inputId = `${baseId}-${field.name}`;
              const helpId = `${inputId}-help`;
              const errorId = `${inputId}-error`;
              const errorKey = errors[field.name];

              return (
                <div key={field.name} className="flex flex-col gap-2">
                  <Label htmlFor={inputId}>{field.label}</Label>
                  <Input
                    ref={refs[field.name]}
                    id={inputId}
                    type="text"
                    value={values[field.name]}
                    readOnly={fieldsLocked}
                    inputMode={field.inputMode}
                    autoComplete="off"
                    {...(field.isSteps ? { lang: "en", autoCapitalize: "off", spellCheck: false } : {})}
                    aria-invalid={errorKey ? true : undefined}
                    aria-describedby={errorKey ? `${helpId} ${errorId}` : helpId}
                    className="max-md:h-11 md:h-9"
                    onChange={(event) => setField(field.name, event.target.value)}
                  />
                  <p id={helpId} className="break-words text-sm text-muted-foreground">
                    {field.help}
                  </p>
                  {field.isSteps ? (
                    <>
                      <details className="text-sm text-muted-foreground">
                        <summary className="cursor-pointer font-medium text-foreground">
                          {t("study.settings.steps.howTitle")}
                        </summary>
                        <ul className="mt-2 flex list-disc flex-col gap-1 ps-5 break-words">
                          <li>{t("study.settings.steps.howAgain")}</li>
                          <li>{t("study.settings.steps.howHard")}</li>
                          <li>{t("study.settings.steps.howGood")}</li>
                          <li>{t("study.settings.steps.howEasy")}</li>
                        </ul>
                        <p className="mt-2 break-words">{t("study.settings.steps.howAfter")}</p>
                      </details>
                      <p className="break-words text-sm text-foreground">
                        {t("study.settings.steps.warning")}
                      </p>
                    </>
                  ) : null}
                  {errorKey ? (
                    <p id={errorId} role="alert" className="break-words text-sm text-destructive">
                      {t(`study.settings.errors.${errorKey}`)}
                    </p>
                  ) : null}
                </div>
              );
            })
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="lg"
              disabled={pending}
              onClick={() => onOpenChange(false)}
            >
              {t("collections.cancel")}
            </Button>
            <Button type="submit" size="lg" disabled={pending || !loaded}>
              {pending ? t("auth.pending") : t("study.settings.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
