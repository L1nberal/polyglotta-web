import { LogoMark } from "@/features/illustration/LogoMark";
import { LogoutButton } from "@/features/auth/LogoutButton";
import { TourHelpMenu } from "@/features/tour/TourHelpMenu";

/**
 * Shared authenticated header (AUTH-05): brand left, Log out right. Used by
 * the (app) shell and the onboarding page so the two cannot drift. Vertical
 * padding is load-bearing: the header (52px) plus AppNav (40px, (app) layout
 * only) form the 92px header block that the analysis panel max-height assumes.
 * The 24px P-bubble mark sits before the Baloo 2 wordmark (D-36); it is decorative
 * (the text stays the name) and adds no height.
 * The Help menu (a 32px icon button) shows only when both help labels are passed
 * (the (app) layout); the onboarding page passes neither and renders no menu.
 */
export function AppHeader({
  locale,
  brand,
  logoutLabel,
  helpLabel,
  showTourLabel,
}: {
  locale: string;
  brand: string;
  logoutLabel: string;
  helpLabel?: string;
  showTourLabel?: string;
}) {
  return (
    <header className="flex items-center justify-between border-b bg-card px-6 py-3">
      <span className="inline-flex items-center gap-2 font-heading text-base font-semibold tracking-normal">
        <LogoMark size={24} />
        {brand}
      </span>
      {helpLabel && showTourLabel ? (
        <div className="flex items-start gap-2">
          <TourHelpMenu locale={locale} helpLabel={helpLabel} showTourLabel={showTourLabel} />
          <LogoutButton locale={locale} label={logoutLabel} />
        </div>
      ) : (
        <LogoutButton locale={locale} label={logoutLabel} />
      )}
    </header>
  );
}
