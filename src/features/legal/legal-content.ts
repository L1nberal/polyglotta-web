import type { LegalSectionData } from "./LegalPage";

/**
 * Structure of the legal pages. The words live in the message catalogs under
 * `legal.<page>.sections.<id>`; this module only says which sections exist, in
 * which order, and how many bullets each one has. Server-only: nothing here may
 * be imported by a client component (RESEARCH Pattern 9).
 */
export type LegalSectionDef = {
  id: string;
  /** Number of bullets: `items.1` .. `items.N` in the catalog. */
  items: number;
  /** True when the body mentions `{contact}` (the legal.contact placeholder). */
  contact?: boolean;
};

export const PRIVACY_SECTIONS: readonly LegalSectionDef[] = [
  { id: "collect", items: 7 },
  { id: "use", items: 4 },
  { id: "providers", items: 5 },
  { id: "abroad", items: 0 },
  { id: "youtube", items: 0 },
  { id: "cookies", items: 3 },
  { id: "noAds", items: 0 },
  { id: "retention", items: 3 },
  { id: "choices", items: 0, contact: true },
  { id: "rights", items: 0 },
  { id: "children", items: 0 },
  { id: "changes", items: 0 },
];

export const TERMS_SECTIONS: readonly LegalSectionDef[] = [
  { id: "accept", items: 0 },
  { id: "account", items: 2 },
  { id: "fairUse", items: 4 },
  { id: "content", items: 0 },
  { id: "ai", items: 0 },
  { id: "youtube", items: 0 },
  { id: "availability", items: 0 },
  { id: "ending", items: 0 },
  { id: "liability", items: 0 },
  { id: "changes", items: 0 },
  { id: "law", items: 0 },
  { id: "contact", items: 0, contact: true },
];

/** The slice of a next-intl translator these pages use (namespace "legal.<page>"). */
export type SectionTranslator = (key: string, values?: Record<string, string>) => string;

/**
 * Builds the section data for one page. `t` is scoped to the page namespace
 * (`legal.privacy` or `legal.terms`); `contact` is the legal.contact placeholder.
 */
export function buildLegalSections(
  t: SectionTranslator,
  defs: readonly LegalSectionDef[],
  contact: string,
): LegalSectionData[] {
  return defs.map((def) => ({
    id: def.id,
    title: t(`sections.${def.id}.title`),
    paragraphs: [t(`sections.${def.id}.body`, def.contact ? { contact } : undefined)],
    items: Array.from({ length: def.items }, (_, index) => t(`sections.${def.id}.items.${index + 1}`)),
  }));
}
