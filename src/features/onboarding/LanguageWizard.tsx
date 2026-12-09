"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";

type Language = "vi" | "en" | "zh";

// Each language keeps its tint everywhere: vi sun, en teal, zh violet.
const LANGUAGES: { code: Language; flag: string; tint: string }[] = [
  { code: "vi", flag: "🇻🇳", tint: "bg-sun-tint" },
  { code: "en", flag: "🇬🇧", tint: "bg-teal-tint" },
  { code: "zh", flag: "🇨🇳", tint: "bg-violet-tint" },
];

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/**
 * Two-step language wizard: native language, then target language.
 * Selecting a native language auto-advances to step 2 (D-12); choosing the
 * same language as target shows an inline error (D-13). The API re-validates
 * both rules — this component is not the enforcement point.
 */
export function LanguageWizard() {
  const router = useRouter();
  const t = useTranslations("onboarding");
  const [step, setStep] = useState<1 | 2>(1);
  const [native, setNative] = useState<Language | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  function chooseNative(code: Language) {
    setNative(code);
    setError(null);
    setStep(2);
  }

  async function chooseTarget(code: Language) {
    if (!native || pending) return;

    if (code === native) {
      setError(t("errors.sameLanguage"));
      return;
    }

    setError(null);
    setPending(true);

    try {
      const response = await fetch(`${API_URL}/api/onboarding`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ native, target: code }),
      });

      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        setError(
          body?.error === "ONBOARDING_SAME_LANGUAGE"
            ? t("errors.sameLanguage")
            : t("errors.generic"),
        );
        setPending(false);
        return;
      }

      // Full navigation so the server gate re-reads the session and the
      // locale cookie set by the API.
      router.replace(`/${native}/home`);
      router.refresh();
    } catch {
      setError(t("errors.generic"));
      setPending(false);
    }
  }

  const heading = step === 1 ? t("nativeTitle") : t("targetTitle");

  return (
    <div data-motion="wizard" data-step={step} className="relative flex flex-col gap-6">
      <div>
        <div className="flex items-center gap-3">
          <p className="text-sm text-muted-foreground">{t("step", { current: step, total: 2 })}</p>
          <div aria-hidden="true" className="flex items-center gap-2">
            <span
              data-motion="progress-pill"
              className={`h-2 w-8 rounded-sm ${step === 1 ? "bg-primary" : "bg-border"}`}
            />
            <span
              data-motion="progress-pill"
              className={`h-2 w-8 rounded-sm ${step === 2 ? "bg-primary" : "bg-border"}`}
            />
          </div>
        </div>
        <h1 className="mt-2 font-heading text-2xl font-semibold tracking-normal">{heading}</h1>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3" role="group" aria-label={heading}>
        {LANGUAGES.map((language) => {
          const selected = step === 2 && native === language.code;

          return (
            <button
              key={language.code}
              type="button"
              data-motion="wizard-choice"
              disabled={pending}
              aria-pressed={selected}
              onClick={() => (step === 1 ? chooseNative(language.code) : chooseTarget(language.code))}
              className={`relative flex flex-col items-center gap-2 rounded-2xl border bg-card p-6 text-center transition-[translate,rotate,scale] duration-200 ease-(--ease-pop) motion-safe:hover:-translate-y-1 disabled:opacity-60 ${
                selected ? "border-primary bg-primary/10 ring-2 ring-primary" : "border-border"
              }`}
            >
              <span
                className={`flex size-14 items-center justify-center rounded-full text-2xl ${language.tint}`}
                aria-hidden
              >
                {language.flag}
              </span>
              <span className="text-sm font-semibold">{t(`languages.${language.code}`)}</span>
              {selected ? (
                <Check aria-hidden="true" className="absolute right-3 top-3 size-4 text-primary" />
              ) : null}
            </button>
          );
        })}
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {step === 2 ? (
        <Button
          type="button"
          variant="link"
          onClick={() => {
            setStep(1);
            setError(null);
          }}
          className="self-start px-0"
        >
          {t("back")}
        </Button>
      ) : null}
    </div>
  );
}
