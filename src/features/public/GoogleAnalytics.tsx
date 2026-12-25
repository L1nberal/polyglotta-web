import Script from "next/script";

/** Public by design: a GA4 measurement id is visible in every page that uses it. */
export const GA_MEASUREMENT_ID = "G-MSW708GY7M";

/**
 * Google Analytics page counts, on the live site only: not in development, tests or
 * Vercel previews. Advertising storage and signals stay off, as the privacy page
 * promises. GA4 counts client-side navigations itself (enhanced measurement), so no
 * route listener is needed. Never put learner content in a URL: GA records it.
 */
export function GoogleAnalytics() {
  if (process.env.NODE_ENV !== "production" || process.env.VERCEL_ENV === "preview") return null;

  return (
    <>
      <Script id="ga-setup">
        {`window.dataLayer = window.dataLayer || [];
function gtag(){dataLayer.push(arguments);}
gtag('consent', 'default', {ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied'});
gtag('js', new Date());
gtag('config', '${GA_MEASUREMENT_ID}', {allow_google_signals: false, allow_ad_personalization_signals: false});`}
      </Script>
      <Script src={`https://www.googletagmanager.com/gtag/js?id=${GA_MEASUREMENT_ID}`} />
    </>
  );
}
