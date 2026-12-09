"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Mascot } from "@/features/illustration/Mascot";
import { fetchVerificationCooldown, requestVerificationResend } from "./auth-requests";
import { validateEmail, type FieldError } from "./validation";

export type ResendState = "idle" | "pending" | "sent" | "cooldown" | "failed";

/**
 * The "check your inbox" card. The resend outcome is reported truthfully:
 * "sent again" only after a confirmed success, a generic error otherwise.
 *
 * `reason="unlinked"`: Google sign-in was refused because the email belongs to
 * a password account that is not verified yet. The OAuth error redirect carries
 * no email, so without `email` the card asks for it before resending.
 *
 * Resend cooldown: the API allows one email per address per minute and is the
 * only enforcement point. The card asks the API for the seconds left when it
 * opens (and after each resend) and counts down; a refused resend carries the
 * seconds left too. The countdown is a hint, never a security check.
 */
export function VerificationCard({
  email,
  locale,
  reason,
}: {
  email?: string;
  locale: string;
  reason?: "unlinked";
}) {
  const t = useTranslations("auth");
  const [resendState, setResendState] = useState<ResendState>("idle");
  const [typedEmail, setTypedEmail] = useState("");
  const [emailError, setEmailError] = useState<FieldError | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  // Entering the screen: ask the API how long until a resend is allowed.
  useEffect(() => {
    if (email === undefined) return;

    let cancelled = false;
    void fetchVerificationCooldown(email).then((seconds) => {
      if (!cancelled) setSecondsLeft(seconds);
    });

    return () => {
      cancelled = true;
    };
  }, [email]);

  useEffect(() => {
    if (secondsLeft <= 0) return;

    const timer = window.setTimeout(() => setSecondsLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  async function handleResend() {
    // In-flight guard: a second click while pending sends nothing.
    if (resendState === "pending" || secondsLeft > 0) return;

    const target = email ?? typedEmail.trim();

    if (email === undefined) {
      const error = validateEmail(target);
      setEmailError(error);
      if (error) return;
    }

    setResendState("pending");

    const result = await requestVerificationResend({
      email: target,
      callbackURL: `${window.location.origin}/${locale}/onboarding`,
    });

    if (result.status === "cooldown") {
      setResendState("cooldown");
      setSecondsLeft(result.retryAfterSeconds);
      return;
    }

    if (result.status === "failed") {
      setResendState("failed");
      return;
    }

    setResendState("sent");
    // The API started a new cooldown with this send; show its remaining time.
    setSecondsLeft(await fetchVerificationCooldown(target));
  }

  const pending = resendState === "pending";
  const waiting = secondsLeft > 0;

  return (
    <Card data-motion="verify-card" className="w-full max-w-md [--card-spacing:--spacing(6)]">
      <CardHeader>
        <div data-motion="verify-mascot" aria-hidden="true" className="mb-2 flex justify-center">
          <Mascot mood="think" size={96} />
        </div>
        <CardTitle className="text-2xl">{t("verification.title")}</CardTitle>
        <CardDescription>
          {reason === "unlinked" ? t("verification.unlinkedBody") : t("verification.body")}
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {email !== undefined ? (
          <p className="text-sm font-semibold break-words">{email}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <Label htmlFor="verify-email">{t("fields.email")}</Label>
            <Input
              id="verify-email"
              className="h-11"
              name="email"
              type="email"
              autoComplete="email"
              value={typedEmail}
              aria-invalid={emailError ? true : undefined}
              aria-describedby={emailError ? "verify-email-error" : undefined}
              onChange={(event) => setTypedEmail(event.target.value)}
            />
            {emailError ? (
              <p id="verify-email-error" className="text-sm text-destructive">
                {t(`errors.${emailError}`)}
              </p>
            ) : null}
          </div>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={pending || waiting}
          onClick={handleResend}
        >
          {pending
            ? t("pending")
            : waiting
              ? t("verification.resendIn", { seconds: secondsLeft })
              : t("verification.resend")}
        </Button>
        {resendState === "sent" ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("verification.resent")}
          </p>
        ) : null}
        {resendState === "cooldown" ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("verification.cooldown")}
          </p>
        ) : null}
        {resendState === "failed" ? (
          <p role="alert" className="text-sm text-destructive">
            {t("formError")}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}
