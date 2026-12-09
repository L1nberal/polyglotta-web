import { Blob } from "@/features/illustration/Blob";
import { ReviewNotice } from "./ReviewNotice";

export type LegalSectionData = {
  id: string;
  title: string;
  paragraphs: string[];
  items: string[];
};

type LegalPageProps = {
  locale: string;
  title: string;
  updated: string;
  /** Review notice text; set only while the legal copy is unreviewed. */
  notice?: string;
  sections: LegalSectionData[];
};

/**
 * Shared layout of the Privacy and Terms pages (D-11, D-21): a sky header
 * band with one blob, the h1 and the "last updated" line, then the optional
 * review notice and the h2 sections of paragraphs and bullet lists inside a
 * white rounded card (ring and soft shadow: white is only 1.07:1 from the ice page,
 * G-06-3.1). No motion. Server component; all text arrives as props
 * already translated.
 */
export function LegalPage({ locale, title, updated, notice, sections }: LegalPageProps) {
  const text = locale === "zh" ? "text-base leading-7" : "text-base leading-6";

  return (
    <article className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <header className="relative overflow-hidden rounded-2xl bg-band-sky p-6 sm:p-8">
        <Blob tint="coral" size={128} className="absolute -right-6 -top-6" />
        <h1 className="relative font-heading text-2xl font-semibold tracking-normal">{title}</h1>
        <p className="relative mt-2 text-sm text-muted-foreground">{updated}</p>
      </header>
      {notice ? (
        <div className="mt-6">
          <ReviewNotice text={notice} />
        </div>
      ) : null}
      <div className="mt-6 space-y-8 rounded-2xl bg-card p-6 text-card-foreground sm:p-8 shadow-(--shadow-soft) ring-1 ring-border">
        {sections.map((section) => (
          <section key={section.id} aria-labelledby={`legal-${section.id}`}>
            <h2
              id={`legal-${section.id}`}
              className="font-heading text-base font-semibold leading-snug"
            >
              {section.title}
            </h2>
            <div className="mt-2 space-y-6">
              {section.paragraphs.map((paragraph, index) => (
                <p key={index} className={text}>
                  {paragraph}
                </p>
              ))}
              {section.items.length > 0 ? (
                <ul className={`list-disc space-y-2 pl-6 ${text}`}>
                  {section.items.map((item, index) => (
                    <li key={index}>{item}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          </section>
        ))}
      </div>
    </article>
  );
}
