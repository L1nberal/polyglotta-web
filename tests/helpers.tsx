import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { ReactElement } from "react";
import { NextIntlClientProvider } from "next-intl";
import { renderToStaticMarkup } from "react-dom/server";

export const LOCALES = ["vi", "en", "zh"] as const;
export type TestLocale = (typeof LOCALES)[number];

export type Catalog = { [key: string]: string | Catalog };

export function loadCatalog(locale: string): Catalog {
  return JSON.parse(
    readFileSync(resolve(process.cwd(), "messages", `${locale}.json`), "utf8"),
  ) as Catalog;
}

/** Renders a component inside the same provider the [locale] layout mounts. */
export function renderLocalized(locale: TestLocale, element: ReactElement): string {
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} messages={loadCatalog(locale)} timeZone="UTC">
      {element}
    </NextIntlClientProvider>,
  );
}

/** Flattens a nested catalog into dotted key -> message pairs. */
export function flatten(catalog: Catalog, prefix = ""): Record<string, string> {
  const result: Record<string, string> = {};

  for (const [key, value] of Object.entries(catalog)) {
    const path = prefix ? `${prefix}.${key}` : key;

    if (typeof value === "string") {
      result[path] = value;
    } else {
      Object.assign(result, flatten(value, path));
    }
  }

  return result;
}
