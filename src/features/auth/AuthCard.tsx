"use client";

import { useState, type FormEvent } from "react";
import { useTranslations } from "next-intl";
import { authClient } from "@/lib/auth-client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  validateEmail,
  validateName,
  validatePassword,
  type FieldError,
} from "./validation";
import { MarkerStroke } from "@/features/illustration/MarkerStroke";
import { VerificationCard } from "./VerificationCard";

type Mode = "signup" | "login";
type Field = "name" | "email" | "password";

const API_ERROR_UNVERIFIED = "EMAIL_NOT_VERIFIED";
const API_ERROR_EMAIL_REGISTERED = "EMAIL_ALREADY_REGISTERED";

/**
 * better-auth's `?error=` code when Google sign-in finds a password account
 * with the same email that is not verified yet. It refuses to link the two
 * (account pre-hijacking protection), so the learner must verify first.
 */
const OAUTH_ERROR_UNLINKED = "account_not_linked";

/**
 * The single tabbed auth surface (D-08): signup and login share one card.
 * Fields validate on blur (D-09); the Google button sits below the
 * email/password fields (D-10).
 *
 * Spacing (D-28 #3, #4): the card pads 24px on every side, so the Google button keeps
 * clear of the rounded bottom edge; the title marker sits inside the title box with 8px
 * to the subtitle; the "or" label is its own flex item, centred between its two rules.
 */
export function AuthCard({
  locale,
  defaultMode = "signup",
  oauthError,
}: {
  locale: string;
  defaultMode?: Mode;
  /** better-auth's `?error=` code after a failed Google sign-in redirect. */
  oauthError?: string;
}) {
  const t = useTranslations("auth");
  const [mode, setMode] = useState<Mode>(defaultMode);
  const [values, setValues] = useState({ name: "", email: "", password: "" });
  const [touched, setTouched] = useState<Partial<Record<Field, boolean>>>({});
  // Any other OAuth failure (state_mismatch, access_denied, ...) keeps the form
  // and asks the learner to retry. The raw code is never rendered.
  const [formError, setFormError] = useState<string | null>(
    oauthError && oauthError !== OAUTH_ERROR_UNLINKED ? t("googleError") : null,
  );
  const [pending, setPending] = useState(false);
  const [verificationEmail, setVerificationEmail] = useState<string | null>(null);

  const fieldErrors: Record<Field, FieldError | null> = {
    name: mode === "signup" ? validateName(values.name) : null,
    email: validateEmail(values.email),
    password: validatePassword(values.password),
  };

  function visibleError(field: Field): FieldError | null {
    return touched[field] ? fieldErrors[field] : null;
  }

  function update(field: Field, value: string) {
    setValues((current) => ({ ...current, [field]: value }));
  }

  function touch(field: Field) {
    setTouched((current) => ({ ...current, [field]: true }));
  }

  function changeMode(next: string) {
    setMode(next as Mode);
    setTouched({});
    setFormError(null);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);
    setTouched({ name: true, email: true, password: true });

    if (Object.values(fieldErrors).some(Boolean)) return;

    setPending(true);
    const email = values.email.trim();

    // authClient resolves with `{ error }` for HTTP failures but REJECTS on a
    // network failure ("Failed to fetch": API down, CORS). Without the catch
    // the rejection skipped setPending(false) and left the button disabled.
    try {
      if (mode === "signup") {
        const { error } = await authClient.signUp.email({
          name: values.name.trim(),
          email,
          password: values.password,
          callbackURL: `${window.location.origin}/${locale}/onboarding`,
        });

        if (error) {
          // Explicit "already registered" message is a product decision
          // (accepted enumeration trade-off, see SKELETON.md); login
          // deliberately stays generic.
          if (error.code === API_ERROR_EMAIL_REGISTERED || error.status === 409) {
            setFormError(t("emailAlreadyRegistered"));
            return;
          }

          setFormError(t("formError"));
          return;
        }

        setVerificationEmail(email);
        return;
      }

      const { error } = await authClient.signIn.email({
        email,
        password: values.password,
        callbackURL: `${window.location.origin}/${locale}/home`,
      });

      if (error) {
        // requireEmailVerification answers 403 EMAIL_NOT_VERIFIED. Show a
        // dedicated verification state instead of a generic failure loop.
        if (error.status === 403 || error.code === API_ERROR_UNVERIFIED) {
          setVerificationEmail(email);
          return;
        }

        // One generic message for every other failure: no account enumeration.
        setFormError(t("formError"));
        return;
      }

      // The (app) server gate sends not-yet-onboarded users to the wizard.
      window.location.assign(`/${locale}/home`);
    } catch {
      setFormError(t("formError"));
    } finally {
      setPending(false);
    }
  }

  async function handleGoogle() {
    setFormError(null);

    try {
      const { error } = await authClient.signIn.social({
        provider: "google",
        callbackURL: `${window.location.origin}/${locale}/onboarding`,
        newUserCallbackURL: `${window.location.origin}/${locale}/onboarding`,
        // Failures come back here with ?error=<code> instead of to the API host.
        errorCallbackURL: `${window.location.origin}${window.location.pathname}`,
      });

      if (error) setFormError(t("formError"));
    } catch {
      setFormError(t("formError"));
    }
  }

  if (verificationEmail) {
    return <VerificationCard email={verificationEmail} locale={locale} />;
  }

  if (oauthError === OAUTH_ERROR_UNLINKED) {
    return <VerificationCard locale={locale} reason="unlinked" />;
  }

  const fields: Field[] = mode === "signup" ? ["name", "email", "password"] : ["email", "password"];

  return (
    <Card data-motion="auth-card" className="w-full max-w-md [--card-spacing:--spacing(6)]">
      <CardHeader className="gap-2">
        <CardTitle className="text-2xl">
          <span className="relative isolate inline-block">
            {t("title")}
            <MarkerStroke className="absolute inset-x-0 bottom-0 -z-10 h-2" />
          </span>
        </CardTitle>
        <CardDescription>{t("description")}</CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={mode} onValueChange={changeMode}>
          <TabsList className="w-full">
            <TabsTrigger value="signup">{t("tabs.signup")}</TabsTrigger>
            <TabsTrigger value="login">{t("tabs.login")}</TabsTrigger>
          </TabsList>

          {(["signup", "login"] as const).map((tab) => (
            <TabsContent key={tab} value={tab}>
              {mode === tab ? (
                <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4 pt-2">
                  {fields.map((field) => {
                    const error = visibleError(field);
                    const id = `${tab}-${field}`;

                    return (
                      <div key={field} data-motion="auth-field" className="flex flex-col gap-2">
                        <Label htmlFor={id}>{t(`fields.${field}`)}</Label>
                        <Input
                          id={id}
                          className="h-11"
                          name={field}
                          type={field === "password" ? "password" : field === "email" ? "email" : "text"}
                          autoComplete={
                            field === "password"
                              ? tab === "signup"
                                ? "new-password"
                                : "current-password"
                              : field === "email"
                                ? "email"
                                : "name"
                          }
                          value={values[field]}
                          aria-invalid={error ? true : undefined}
                          aria-describedby={error ? `${id}-error` : undefined}
                          onChange={(event) => update(field, event.target.value)}
                          onBlur={() => touch(field)}
                        />
                        {error ? (
                          <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
                            {t(`errors.${error}`)}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}

                  {formError ? (
                    <p role="alert" className="text-sm text-destructive">
                      {formError}
                    </p>
                  ) : null}

                  <Button type="submit" disabled={pending} className="h-11 w-full">
                    {pending ? t("pending") : t(`submit.${tab}`)}
                  </Button>
                </form>
              ) : null}
            </TabsContent>
          ))}
        </Tabs>

        <div className="mt-4 flex flex-col gap-4">
          <div className="flex items-center gap-4 text-sm text-muted-foreground">
            <span className="h-px flex-1 self-center bg-border" />
            <span className="shrink-0">{t("or")}</span>
            <span className="h-px flex-1 self-center bg-border" />
          </div>
          <Button type="button" variant="outline" onClick={handleGoogle} className="h-11 w-full">
            <img src="/google-g.svg" alt="" className="size-4" />
            {t("google")}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
