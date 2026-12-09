"use client";

import { useCallback, useState } from "react";
import type { Level, Pos } from "@/features/analysis/types";
import type { Card, CardBody, DuplicateCard } from "./types";

/** Mirrors the API limits (plan 03-02), counted as trimmed UTF-16 length like the API. The server stays the authority. */
export const CARD_LIMITS = { word: 100, phonetic: 100, meaning: 300, example: 400 } as const;

/** Text fields in DOM order, which is also the order focus moves to the first invalid one. */
export const CARD_TEXT_FIELDS = ["word", "phonetic", "meaning", "example"] as const;

export type CardTextField = (typeof CARD_TEXT_FIELDS)[number];

export type CardFormValues = {
  word: string;
  phonetic: string;
  meaning: string;
  example: string;
  /** "" means Not specified and is sent as null. */
  pos: Pos | "";
  cefr: Level | "";
};

export type CardFieldError = { key: "wordRequired" | "meaningRequired" } | { key: "tooLong"; max: number };

export type CardFormErrors = Partial<Record<CardTextField, CardFieldError>>;

export type CardSendOutcome =
  | { ok: true; card: Card }
  | { ok: false; code: string; existing?: DuplicateCard };

export type CardSubmitResult =
  | { status: "saved"; card: Card }
  | { status: "invalid"; field: CardTextField }
  | { status: "duplicate" }
  | { status: "failed"; code: string }
  | { status: "ignored" };

export const EMPTY_CARD_VALUES: CardFormValues = {
  word: "",
  phonetic: "",
  meaning: "",
  example: "",
  pos: "",
  cefr: "",
};

/** Client check on trimmed values: required Word and Meaning, then the length limits. */
export function validateCardValues(values: CardFormValues): CardFormErrors {
  const errors: CardFormErrors = {};

  for (const field of CARD_TEXT_FIELDS) {
    const length = values[field].trim().length;

    if (length === 0 && field === "word") {
      errors.word = { key: "wordRequired" };
    } else if (length === 0 && field === "meaning") {
      errors.meaning = { key: "meaningRequired" };
    } else if (length > CARD_LIMITS[field]) {
      errors[field] = { key: "tooLong", max: CARD_LIMITS[field] };
    }
  }

  return errors;
}

/** The request body: trimmed text, blank optionals as null; `allowDuplicate` only after a warning was shown. */
export function buildCardBody(values: CardFormValues, allowDuplicate: boolean): CardBody {
  const body: CardBody = {
    word: values.word.trim(),
    meaning: values.meaning.trim(),
    phonetic: values.phonetic.trim() || null,
    example: values.example.trim() || null,
    pos: values.pos || null,
    cefr: values.cefr || null,
  };

  return allowDuplicate ? { ...body, allowDuplicate: true } : body;
}

/**
 * State of the shared card form (D-11): field values, client validation that
 * sends no request, the pending flag, a server error code and the duplicate
 * warning (D-10). Nothing is auto-filled and no AI call is made (D-09).
 * `send` performs the actual request; the dialog decides what a result means
 * for focus and closing.
 */
export function useCardForm(send: (body: CardBody) => Promise<CardSendOutcome>) {
  const [values, setValues] = useState<CardFormValues>(EMPTY_CARD_VALUES);
  const [errors, setErrors] = useState<CardFormErrors>({});
  const [pending, setPending] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [duplicate, setDuplicate] = useState<DuplicateCard | null>(null);

  const reset = useCallback((next: CardFormValues = EMPTY_CARD_VALUES) => {
    setValues(next);
    setErrors({});
    setPending(false);
    setErrorCode(null);
    setDuplicate(null);
  }, []);

  const setField = useCallback(<K extends keyof CardFormValues>(field: K, value: CardFormValues[K]) => {
    setValues((current) => ({ ...current, [field]: value }));
    // The duplicate warning describes the word + POS it was computed for, so changing
    // either one disarms it: the next submit must be checked again by the server and
    // never carries allowDuplicate for a different key (D-10). Other fields keep it.
    if (field === "word" || field === "pos") {
      setDuplicate(null);
    }

    // Editing a text field clears its own client error.
    setErrors((current) => {
      if (!(field in current)) return current;

      const next = { ...current };

      delete next[field as CardTextField];

      return next;
    });
  }, []);

  const submit = useCallback(async (): Promise<CardSubmitResult> => {
    if (pending) return { status: "ignored" };

    const found = validateCardValues(values);
    const first = CARD_TEXT_FIELDS.find((field) => found[field]);

    if (first) {
      setErrors(found);
      return { status: "invalid", field: first };
    }

    setErrors({});
    setErrorCode(null);
    setPending(true);

    const outcome = await send(buildCardBody(values, duplicate !== null));

    setPending(false);

    if (outcome.ok) {
      return { status: "saved", card: outcome.card };
    }

    if (outcome.code === "CARD_DUPLICATE" && outcome.existing) {
      setDuplicate(outcome.existing);
      return { status: "duplicate" };
    }

    setErrorCode(outcome.code);

    return { status: "failed", code: outcome.code };
  }, [pending, values, duplicate, send]);

  return { values, errors, pending, errorCode, duplicate, setField, reset, submit };
}
