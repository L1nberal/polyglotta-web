import { serializeJsonLd } from "@/lib/seo";

/**
 * Emits one JSON-LD script. This is the only permitted dangerouslySetInnerHTML
 * in the app (UI-SPEC): the payload is a build-time object made from catalog
 * copy and constants, never user data, and serializeJsonLd escapes every "<".
 */
export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }}
    />
  );
}
