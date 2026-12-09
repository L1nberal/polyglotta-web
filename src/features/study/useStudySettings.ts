"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { fetchStudySettings, saveStudySettings } from "./study-api";
import { validateSettingsForm } from "./settings-validation";
import type { SettingsFormErrors, SettingsFormValues } from "./settings-validation";

export type SettingsLoad =
  | { status: "loading" }
  | { status: "loaded"; values: SettingsFormValues }
  | { status: "error" };

export type SettingsSubmitOutcome =
  | { ok: true }
  | { ok: false; kind: "invalid"; errors: SettingsFormErrors }
  | { ok: false; kind: "busy" }
  | { ok: false; kind: "server"; code: string };

/**
 * Loads a collection's study settings when the dialog opens (UI-SPEC A11) and
 * saves them with one PUT. Closing resets to loading, so each open starts from
 * the stored values. A load answered after the dialog closed is ignored.
 */
export function useStudySettings(collectionId: string, open: boolean) {
  const [load, setLoad] = useState<SettingsLoad>({ status: "loading" });
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);

  useEffect(() => {
    setLoad({ status: "loading" });
    setPending(false);
    inFlight.current = false;

    if (!open) return;

    let cancelled = false;

    void fetchStudySettings(collectionId).then((outcome) => {
      if (cancelled) return;

      if (!outcome.ok) {
        setLoad({ status: "error" });
        return;
      }

      setLoad({
        status: "loaded",
        values: {
          newCardsPerDay: String(outcome.settings.newCardsPerDay),
          maxReviewsPerDay: String(outcome.settings.maxReviewsPerDay),
          learningSteps: outcome.settings.learningSteps,
        },
      });
    });

    return () => {
      cancelled = true;
    };
  }, [open, collectionId]);

  const submit = useCallback(
    async (values: SettingsFormValues): Promise<SettingsSubmitOutcome> => {
      const checked = validateSettingsForm({
        newCardsPerDay: values.newCardsPerDay.trim(),
        maxReviewsPerDay: values.maxReviewsPerDay.trim(),
        learningSteps: values.learningSteps.trim(),
      });

      if (!checked.ok) {
        return { ok: false, kind: "invalid", errors: checked.errors };
      }

      // One request at a time: a second submit while the first is in flight is ignored.
      if (inFlight.current) {
        return { ok: false, kind: "busy" };
      }

      inFlight.current = true;
      setPending(true);

      const outcome = await saveStudySettings(collectionId, checked.value);

      inFlight.current = false;
      setPending(false);

      return outcome.ok ? { ok: true } : { ok: false, kind: "server", code: outcome.code };
    },
    [collectionId],
  );

  return { load, pending, submit };
}
