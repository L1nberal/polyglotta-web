"use client";

import { hasLocale } from "next-intl";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { usePathname, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";

/**
 * Narrows a DOM value to a supported locale. The select value is attacker
 * controllable, so nothing but a routing locale ever reaches the router
 * (open-redirect mitigation, T-06-09).
 */
export function nextLocale(value: string): Locale | null {
  return hasLocale(routing.locales, value) ? value : null;
}

/**
 * Header language control (D-27, D-28): a content-sized Select that always
 * shows the full autonym. The value has explicit children so the name is in
 * the server HTML, and `text-clip` removes the skin's truncation.
 */
export function LanguageSwitcher({
  label,
  current,
  options,
}: {
  label: string;
  current: Locale;
  options: { locale: Locale; name: string }[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const currentName = options.find((option) => option.locale === current)?.name ?? current;

  return (
    <Select
      value={current}
      onValueChange={(code) => {
        const next = nextLocale(code);
        if (next) router.replace(pathname, { locale: next });
      }}
    >
      <SelectTrigger
        size="sm"
        aria-label={label}
        className="w-auto shrink-0 rounded-lg px-2 text-sm sm:px-4 [&>span]:overflow-visible"
      >
        <SelectValue className="overflow-visible text-clip">
          <span lang={current}>{currentName}</span>
        </SelectValue>
      </SelectTrigger>
      <SelectContent align="end" className="text-sm">
        {options.map((option) => (
          <SelectItem key={option.locale} value={option.locale}>
            <span lang={option.locale}>{option.name}</span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
