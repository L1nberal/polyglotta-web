import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { JsonLd } from "@/features/public/JsonLd";
import {
  absoluteUrl,
  organizationJsonLd,
  serializeJsonLd,
  webApplicationJsonLd,
  webPageJsonLd,
  websiteJsonLd,
} from "@/lib/seo";
import { LOCALES } from "./helpers";

const FORBIDDEN_KEYS = ["aggregateRating", "review", "offers", "price"];

function keysDeep(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(keysDeep);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, child]) => [key, ...keysDeep(child)]);
  }
  return [];
}

describe("JSON-LD builders", () => {
  it("declare the schema.org context and the expected types", () => {
    const website = websiteJsonLd({ locale: "en", description: "d" });
    const organization = organizationJsonLd();
    const application = webApplicationJsonLd({ locale: "en", description: "d" });

    for (const data of [website, organization, application]) {
      expect(data["@context"]).toBe("https://schema.org");
    }
    expect(website["@type"]).toBe("WebSite");
    expect(organization["@type"]).toBe("Organization");
    expect(application["@type"]).toBe("WebApplication");
  });

  it.each(LOCALES)("describe the WebApplication in %s", (locale) => {
    const application = webApplicationJsonLd({ locale, description: "d" });

    expect(application.applicationCategory).toBe("EducationalApplication");
    expect(application.operatingSystem).toBe("Web");
    expect(application.inLanguage).toBe(locale);
    expect(websiteJsonLd({ locale, description: "d" }).inLanguage).toBe(locale);
  });

  it("make no rating, review, offer or price claims", () => {
    const keys = [
      websiteJsonLd({ locale: "vi", description: "d" }),
      organizationJsonLd(),
      webApplicationJsonLd({ locale: "zh", description: "d" }),
    ].flatMap(keysDeep);

    for (const forbidden of FORBIDDEN_KEYS) expect(keys).not.toContain(forbidden);
  });
});

describe("WebSite @id and webPageJsonLd", () => {
  it.each(LOCALES)("gives the %s WebSite node an @id and keeps its fields", (locale) => {
    const website = websiteJsonLd({ locale, description: "d" });

    expect(website["@id"]).toBe(absoluteUrl(`/${locale}`) + "#website");
    expect(website["@type"]).toBe("WebSite");
    expect(website.name).toBe("Polyglot");
    expect(website.url).toBe(absoluteUrl(`/${locale}`));
    expect(website.inLanguage).toBe(locale);
    expect(website.description).toBe("d");
  });

  it("builds a WebPage that references the landing WebSite by @id only", () => {
    const page = webPageJsonLd({
      locale: "en",
      path: "/privacy",
      name: "Privacy Policy",
      description: "How we handle data",
    });

    expect(page).toEqual({
      "@context": "https://schema.org",
      "@type": "WebPage",
      url: absoluteUrl("/en/privacy"),
      name: "Privacy Policy",
      description: "How we handle data",
      inLanguage: "en",
      isPartOf: { "@id": absoluteUrl("/en") + "#website" },
    });
    for (const forbidden of FORBIDDEN_KEYS) expect(keysDeep(page)).not.toContain(forbidden);
  });
});

describe("serializeJsonLd", () => {
  it("cannot be used to close the script tag", () => {
    const out = serializeJsonLd({ name: "</script><b>" });

    expect(out).not.toContain("</script");
    expect(out).not.toContain("<");
    expect(out).toContain("\\u003c");
  });
});

describe("JsonLd component", () => {
  it("renders one application/ld+json script that parses back to the data", () => {
    const data = webApplicationJsonLd({ locale: "en", description: "Learn <words>" });
    const html = renderToStaticMarkup(createElement(JsonLd, { data }));

    expect(html.startsWith("<script")).toBe(true);
    expect(html).toContain('type="application/ld+json"');

    const body = html.slice(html.indexOf(">") + 1, html.lastIndexOf("</script>"));
    expect(JSON.parse(body)).toEqual(data);
  });
});
