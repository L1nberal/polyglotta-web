"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { signOutAndRedirect } from "./auth-requests";

/**
 * AUTH-05: ends the session on the API origin, then returns to signup. A
 * failed sign-out keeps the user here with an inline error instead of
 * navigating as if it worked.
 */
export function LogoutButton({
  locale,
  label,
}: {
  locale: string;
  label: string;
}) {
  const t = useTranslations("nav");
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);

  async function handleLogout() {
    if (pending) return;

    setPending(true);
    setFailed(false);

    const signedOut = await signOutAndRedirect(locale);

    // On success the page is navigating away, so pending stays set.
    if (!signedOut) {
      setPending(false);
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col items-end gap-2">
      <Button type="button" variant="outline" size="sm" disabled={pending} onClick={handleLogout}>
        {label}
      </Button>
      {failed ? (
        <p role="alert" className="text-sm text-destructive text-right">
          {t("logoutError")}
        </p>
      ) : null}
    </div>
  );
}
