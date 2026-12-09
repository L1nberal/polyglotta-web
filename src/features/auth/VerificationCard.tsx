"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Mascot } from "@/features/illustration/Mascot";
import { requestVerificationResend } from "./auth-requests";

export type ResendState = "idle" | "pending" | "sent" | "failed";

/**
 * The "check your inbox" card. The resend outcome is reported truthfully:
 * "sent again" only after a confirmed success, a generic error otherwise.
 */
export function VerificationCard({ email, locale }: { email: string; locale: string }) {
  const t = useTranslations("auth");
  const [resendState, setResendState] = useState<ResendState>("idle");

  async function handleResend() {
    // In-flight guard: a second click while pending sends nothing.
    if (resendState === "pending") return;

    setResendState("pending");

    const ok = await requestVerificationResend({
      email,
      callbackURL: `${window.location.origin}/${locale}/onboarding`,
    });

    setResendState(ok ? "sent" : "failed");
  }

  const pending = resendState === "pending";

  return (
    <Card data-motion="verify-card" className="w-full max-w-md [--card-spacing:--spacing(6)]">
      <CardHeader>
        <div data-motion="verify-mascot" aria-hidden="true" className="mb-2 flex justify-center">
          <Mascot mood="think" size={96} />
        </div>
        <CardTitle className="text-2xl">{t("verification.title")}</CardTitle>
        <CardDescription>{t("verification.body")}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm font-semibold break-words">{email}</p>
        <Button type="button" variant="outline" disabled={pending} onClick={handleResend}>
          {pending ? t("pending") : t("verification.resend")}
        </Button>
        {resendState === "sent" ? (
          <p role="status" className="text-sm text-muted-foreground">
            {t("verification.resent")}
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
