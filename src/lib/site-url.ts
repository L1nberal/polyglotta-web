/**
 * Dependency-free site-origin helpers. No imports on purpose: next.config.ts
 * loads this file through Next's config require hook, which does not resolve
 * the `@/` alias. Tested in `tests/site-url.test.ts`.
 */

export const DEFAULT_SITE_URL = "http://localhost:3000";

/** Env vars that mark a CI or deploy build. A value counts when it is not "", "0" or "false". */
export const DEPLOY_MARKERS = ["CI", "VERCEL", "RENDER", "NETLIFY", "CF_PAGES"] as const;

/**
 * Parses an absolute http(s) URL and returns its origin (no trailing slash).
 * Anything else is a configuration error.
 */
export function parseSiteOrigin(raw: string): string {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    throw new Error("[seo] NEXT_PUBLIC_SITE_URL must be an absolute http(s) URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("[seo] NEXT_PUBLIC_SITE_URL must be an absolute http(s) URL");
  }
  return url.origin;
}

/** localhost, *.localhost, 127.0.0.0/8, ::1 (with or without brackets) and 0.0.0.0. */
export function isLoopbackHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase();
  if (host === "localhost" || host.endsWith(".localhost")) return true;
  if (host === "::1" || host === "[::1]") return true;
  if (host === "0.0.0.0") return true;
  return /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host);
}

function isTruthyMarker(value: string | undefined): boolean {
  if (value === undefined) return false;
  const v = value.trim().toLowerCase();
  return v !== "" && v !== "0" && v !== "false";
}

/**
 * Production-build guard for the public origin. Unset or blank is an error (no
 * silent localhost canonical); a malformed value is an error; a loopback origin
 * is an error in a CI or deploy build unless ALLOW_LOCAL_SITE_URL=1, and a
 * warning on a developer machine.
 */
export function assertBuildSiteUrl(env: Record<string, string | undefined>): {
  origin: string;
  warning?: string;
} {
  const raw = (env.NEXT_PUBLIC_SITE_URL ?? "").trim();
  if (raw === "") {
    throw new Error(
      "[seo] NEXT_PUBLIC_SITE_URL must be set to the public https origin for a production build (for a local production build set it to http://localhost:<port>)",
    );
  }

  const origin = parseSiteOrigin(raw);
  if (!isLoopbackHost(new URL(origin).hostname)) return { origin };

  const inDeployBuild = DEPLOY_MARKERS.some((marker) => isTruthyMarker(env[marker]));
  if (inDeployBuild && env.ALLOW_LOCAL_SITE_URL !== "1") {
    throw new Error(
      `[seo] NEXT_PUBLIC_SITE_URL is a local origin (${origin}) in a CI or deploy build; set the public origin, or ALLOW_LOCAL_SITE_URL=1 for a local-only CI build`,
    );
  }

  return {
    origin,
    warning: `[seo] building with a local origin (${origin}): canonical, hreflang, sitemap and share URLs point at it; never deploy this build`,
  };
}
