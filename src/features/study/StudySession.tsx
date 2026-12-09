"use client";

import { useEffect, useId, useMemo, useRef } from "react";
import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import type { SupportedLanguage } from "@/features/analysis/types";
import { AnswerForm } from "./AnswerForm";
import { preselectRating } from "./answer-check";
import { AnswerReveal } from "./AnswerReveal";
import { ClozePrompt } from "./ClozePrompt";
import { RatingButtons, ratingLabelKey } from "./RatingButtons";
import { StudyEmptyState } from "./StudyEmptyState";
import { StudyErrorBlock } from "./StudyErrorBlock";
import { StudySummary } from "./StudySummary";
import { browserTimeZone } from "./study-api";
import { studyErrorKey } from "./study-errors";
import type { EmptyReason, StudySummary as StudySummaryData } from "./types";
import { useStudySession } from "./useStudySession";

type StudySessionProps = {
  collectionId: string;
  /** The collection's display name (the default collection's name is localized by the page). */
  displayName: string;
  locale: string;
  targetLanguage: SupportedLanguage;
  nativeLanguage: SupportedLanguage;
  /** The server's word-level switch; false hides the reveal's level badge (G-05-12). */
  wordLevels?: boolean;
};

/**
 * The study view of one collection (STUDY-01, STUDY-02): back link, heading, a
 * status region and one card at a time. Which block shows is decided by the
 * session phase; later cards arrive inside the review answer, so there is no
 * loading screen between cards (D-21). Expansion plans add grading, the
 * summary and the error block with retry on top of this shell.
 */
export function StudySession({
  collectionId,
  displayName,
  locale,
  targetLanguage,
  nativeLanguage,
  wordLevels = true,
}: StudySessionProps) {
  const t = useTranslations("study");
  const collectionsT = useTranslations("collections");
  const session = useStudySession({ collectionId, targetLanguage });
  const { state, submitAnswer, select, confirmRating, retry } = session;
  const promptId = useId();
  // Only the date line of the next review needs the zone here; the hook sends its own with each request.
  const timeZone = useMemo(() => browserTimeZone() ?? "UTC", []);
  const collectionHref = `/${locale}/collections/${collectionId}`;
  const { phase, card, cloze, check } = state;
  const suggested = check ? preselectRating(check.verdict, state.hintUsed) : null;

  let status = "";

  if (phase === "loading") {
    status = t("loading");
  } else if (phase === "submitting") {
    status = t("rating.saving");
  } else if (phase === "prompt" && state.hintUsed && cloze) {
    status = t("hint.shown", { letter: cloze.hintChar });
  } else if (phase === "revealed" && check && suggested) {
    status = t("announce.revealed", {
      verdict: t(`verdict.${check.verdict}`),
      rating: t(`rating.${ratingLabelKey(suggested)}`),
    });
  }

  // A notice stays until the next rating starts; it is read together with the phase's own message.
  const statusText = [state.notice ? t(state.notice) : "", status].filter(Boolean).join(" ");

  const showCounts =
    state.counts !== null && (phase === "prompt" || phase === "revealed" || phase === "submitting");

  return (
    <>
      <Link
        href={collectionHref}
        className="inline-flex items-center gap-1 text-sm font-semibold max-md:min-h-11"
      >
        <ChevronLeft aria-hidden="true" className="size-4" />
        {t("back")}
      </Link>
      <h1 className="mt-8 min-w-0 break-words font-heading text-base font-semibold tracking-normal">
        {t("heading", { name: displayName })}
      </h1>
      {state.counts && showCounts ? (
        <p className="mt-2 text-sm text-muted-foreground">
          {t("counts", {
            new: state.counts.new,
            learning: state.counts.learning,
            review: state.counts.review,
          })}
        </p>
      ) : null}
      <p role="status" aria-live="polite" aria-atomic="true" className="mt-2 min-h-5 text-sm">
        {statusText}
      </p>
      <div className="mt-4">
        {phase === "loading" ? (
          <Card aria-hidden="true" className="gap-4 p-4">
            <div className="h-6 w-2/3 animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div className="h-9 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
            <div className="h-11 w-full animate-pulse rounded bg-muted motion-reduce:animate-none" />
          </Card>
        ) : null}
        {phase === "prompt" && card && cloze ? (
          <Card data-motion="study-prompt" className="gap-6 rounded-2xl p-6">
            <ClozePrompt
              id={promptId}
              card={card}
              cloze={cloze}
              targetLanguage={targetLanguage}
              nativeLanguage={nativeLanguage}
              revealed={false}
              hintUsed={state.hintUsed}
            />
            <AnswerForm
              key={card.id}
              promptId={promptId}
              targetLanguage={targetLanguage}
              hintUsed={state.hintUsed}
              onHint={() => session.useHint()}
              onSubmit={submitAnswer}
            />
          </Card>
        ) : null}
        {(phase === "revealed" || phase === "submitting") && card && cloze && check && suggested ? (
          <Card className="gap-6 rounded-2xl p-6">
            <ClozePrompt
              id={promptId}
              card={card}
              cloze={cloze}
              targetLanguage={targetLanguage}
              nativeLanguage={nativeLanguage}
              revealed
            />
            <div data-motion="study-reveal" className="flex flex-col gap-6">
              <AnswerReveal
                card={card}
                check={check}
                typed={state.typed}
                cloze={cloze}
                targetLanguage={targetLanguage}
                nativeLanguage={nativeLanguage}
                showLevel={wordLevels}
              />
              {state.ratingError ? (
                <div
                  role="alert"
                  className="flex flex-col gap-1 rounded-lg border p-4 text-sm text-destructive"
                >
                  <p className="break-words">{t(studyErrorKey(state.ratingError))}</p>
                  <p className="break-words">{t("errors.ratingNotSaved")}</p>
                </div>
              ) : null}
              <RatingButtons
                selected={state.selected}
                suggested={suggested}
                hintNote={state.hintUsed && check.verdict === "correct"}
                disabled={phase === "submitting"}
                onSelect={select}
                onConfirm={confirmRating}
              />
            </div>
          </Card>
        ) : null}
        {phase === "done" ? (
          <DoneScreen
            emptyReason={state.emptyReason}
            summary={state.summary}
            ratedThisVisit={state.ratedThisVisit}
            collectionId={collectionId}
            locale={locale}
            timeZone={timeZone}
          />
        ) : null}
        {phase === "error" ? (
          <StudyErrorBlock
            code={state.errorCode ?? ""}
            onRetry={state.errorCode === "STUDY_INVALID_TIME_ZONE" ? undefined : retry}
          />
        ) : null}
        {phase === "gone" ? (
          <CollectionGone
            title={collectionsT("notFound.title")}
            body={collectionsT("notFound.body")}
            actionLabel={collectionsT("back")}
            href={`/${locale}/collections`}
          />
        ) : null}
      </div>
    </>
  );
}

type DoneScreenProps = {
  emptyReason: EmptyReason | null;
  summary: StudySummaryData | null;
  ratedThisVisit: number;
  collectionId: string;
  locale: string;
  timeZone: string;
};

/**
 * Chooses the end-of-queue screen from the server's emptyReason (D-20): a
 * reached limit shows the summary only when the learner rated a card in this
 * visit, otherwise the limit screen.
 */
function DoneScreen({ emptyReason, summary, ratedThisVisit, ...rest }: DoneScreenProps) {
  if (emptyReason === "no-cards") {
    return <StudyEmptyState variant="no-cards" summary={summary} {...rest} />;
  }

  if (emptyReason === "nothing-due") {
    return <StudyEmptyState variant="nothing-due" summary={summary} {...rest} />;
  }

  if (emptyReason === "limit-reached" && ratedThisVisit === 0) {
    return <StudyEmptyState variant="limit" summary={summary} {...rest} />;
  }

  return (
    <StudySummary
      summary={summary}
      emptyReason={emptyReason}
      ratedThisVisit={ratedThisVisit}
      {...rest}
    />
  );
}

type CollectionGoneProps = {
  title: string;
  body: string;
  actionLabel: string;
  href: string;
};

/** The collection was deleted while the learner studied: the not-found copy and the way out. */
function CollectionGone({ title, body, actionLabel, href }: CollectionGoneProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="flex flex-col gap-4 py-12">
      <h2
        ref={headingRef}
        tabIndex={-1}
        className="font-heading text-2xl font-semibold tracking-normal outline-none"
      >
        {title}
      </h2>
      <p className="break-words text-sm text-muted-foreground">{body}</p>
      <Button asChild variant="outline" size="lg" className="max-sm:h-11 max-sm:w-full sm:self-start">
        <Link href={href}>{actionLabel}</Link>
      </Button>
    </div>
  );
}
