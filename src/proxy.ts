import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Next.js 16 name for what used to be middleware.ts.
export default createMiddleware(routing);

export const config = {
  // Excludes api, trpc, _next, _vercel, the extension-less generated apple-icon
  // route and anything with a dot (static files), so OAuth callbacks, API paths
  // and the home-screen icon are never rewritten.
  matcher: "/((?!api|trpc|_next|_vercel|apple-icon|.*\\..*).*)",
};
