import { createNavigation } from "next-intl/navigation";
import { routing } from "./routing";

/**
 * Locale-aware navigation helpers. `useRouter().replace(pathname, { locale })`
 * moves to the same page in another locale and refreshes the locale cookie.
 */
export const { Link, redirect, usePathname, useRouter, getPathname } = createNavigation(routing);
