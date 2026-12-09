/**
 * English regular inflection, the web mirror of `isInflectedForm` in
 * polyglot-api src/services/surfaceMatch.ts (G-04-6). The two rules MUST stay
 * identical: polyglot-api tests/inflection-parity.test.ts compares them against a vendored copy of this file (re-copy it there when this changes).
 *
 * This file has no imports on purpose, so the API test runner can load it.
 * The Unicode-property pattern is built through the RegExp constructor
 * because the web tsconfig targets ES2017 (no regex-literal \p{...}).
 */

// Built once: leading and trailing code points that are not letters, numbers or marks.
const EDGE_PUNCTUATION = new RegExp("^[^\\p{L}\\p{N}\\p{M}]+|[^\\p{L}\\p{N}\\p{M}]+$", "gu");
const HAS_WHITESPACE = /\s/u;
const VOWELS = "aeiou";
const DOUBLING_CONSONANT = /^[bcdfghjklmnpqrstvz]$/;
const SIBILANT_ENDING = /(?:s|x|z|ch|sh|o)$/;

function stripEdges(value: string): string {
  return value.replace(EDGE_PUNCTUATION, "");
}

function normalizeForm(value: string, lowercase: boolean): string {
  const nfc = value.normalize("NFC");

  return stripEdges(lowercase ? nfc.toLowerCase() : nfc);
}

function isVowel(char: string | undefined): boolean {
  return char !== undefined && char !== "" && VOWELS.includes(char);
}

function endsWithOneOf(word: string, prefix: string, suffixes: readonly string[]): boolean {
  return suffixes.some((suffix) => word === prefix + suffix);
}

/**
 * Adjectives that take the bare er/est comparative and superlative. A closed list,
 * because those endings on an arbitrary lemma spell agent nouns (teacher, baker,
 * user, writer) and unrelated words (modest, honest, better, runner). The list
 * gates only the bare er/est (r/st after a final e) and the doubled forms.
 * Consonant+y adjectives get ier/iest from the general rule in isInflectedForm
 * instead. The web mirror must hold the same members (inflection-parity.test.ts
 * compares them).
 */
export const COMPARATIVE_LEMMAS: ReadonlySet<string> = new Set([
  "big", "hot", "fat", "sad", "wet", "red", "thin", "slim", "flat", "glad", "tall", "small",
  "short", "long", "high", "low", "old", "young", "new", "fast", "slow", "quick", "great",
  "strong", "weak", "cheap", "rich", "poor", "hard", "soft", "warm", "cold", "cool", "deep",
  "dark", "light", "bright", "clean", "clear", "kind", "smart", "near", "full", "loud",
  "sharp", "thick", "fresh", "sweet", "calm", "wild", "large", "nice", "late", "safe", "wide",
  "close", "wise", "brave", "rare", "fine", "pure", "simple", "gentle", "strange", "happy",
  "easy", "busy", "early", "heavy", "pretty", "funny", "lucky", "angry", "healthy", "wealthy",
  "dirty", "noisy", "lazy", "tiny", "crazy", "ugly", "friendly", "silly", "dry",
  "cute", "rude", "pale", "ripe", "free", "true", "able", "shy", "mad", "dim", "mild", "proud",
  "tough", "plain", "neat", "mean", "tight", "sick", "slight", "narrow", "quiet", "clever",
  "yellow", "bold",
  "rough", "smooth", "dull", "firm", "fair", "dear", "steep", "stiff", "strict", "broad",
  "brief", "keen", "odd", "sour", "vast", "weird", "grand", "green", "black", "white", "brown",
  "loose", "vague", "sure", "blue", "huge", "sane", "dense", "fierce", "humble", "noble",
  "subtle", "grim",
]);

/**
 * Productive verb endings whose agent nouns end in ier (identifier, intensifier,
 * supplier, multiplier), so a lemma with one of them never takes the general
 * consonant+y ier/iest rule. Not every -fy lemma: fluffy, leafy, beefy, stuffy and
 * comfy are adjectives. The web mirror must hold the same entries.
 */
export const IER_VERB_ENDINGS: readonly string[] = ["ify", "ply"];

/**
 * Consonant+y verbs and nouns whose stem plus ier or iest spells another word
 * (carrier, skier, priest, satisfier, liquefier). A verb or noun has no
 * comparative, so listing one costs no recall. Found by sweeping the system
 * dictionary for consonant+y headwords whose stem plus ier or iest is also a
 * headword. Limit: an unlisted consonant+y verb or noun whose stem plus ier
 * spells another word is still accepted; the sweep found only obscure lemmas of
 * that kind (custody/custodier, outly/outlier). The web mirror must hold the same
 * members, and no member may be in COMPARATIVE_LEMMAS.
 */
export const IER_LOOKALIKE_LEMMAS: ReadonlySet<string> = new Set([
  "accompany", "bury", "carry", "copy", "cry", "curry", "decry", "defy", "deny", "embody",
  "envy", "ferry", "fly", "fry", "harry", "hurry", "levy", "liquefy", "marry", "occupy",
  "parry", "party", "photocopy", "pity", "pry", "putrefy", "quarry", "query", "rally",
  "rarefy", "rely", "satisfy", "scurry", "sky", "spy", "study", "stupefy", "tally", "tarry",
  "terry", "try", "vary", "worry",
]);

/**
 * Strong-verb past participles spelled lemma + en (after a final e, lemma + n).
 * A closed table, because en on an arbitrary lemma accepts derived words
 * (golden, fasten, open). Compounds come from PARTICIPLE_PREFIXES. There is no
 * open e-final plus n rule, because of have/haven, heave/heaven, line/linen and
 * wide/widen. The web mirror must hold the same entries.
 */
export const EN_PARTICIPLES: ReadonlyMap<string, string> = new Map([
  ["be", "been"],
  ["eat", "eaten"],
  ["beat", "beaten"],
  ["fall", "fallen"],
  ["see", "seen"],
  ["give", "given"],
  ["take", "taken"],
  ["shake", "shaken"],
  ["drive", "driven"],
  ["rise", "risen"],
  ["arise", "arisen"],
  ["forgive", "forgiven"],
  ["mistake", "mistaken"],
  ["forsake", "forsaken"],
  ["prove", "proven"],
  ["strive", "striven"],
  ["shave", "shaven"],
  ["thrive", "thriven"],
  ["partake", "partaken"],
]);

/**
 * Prefixes that build participle compounds from EN_PARTICIPLES (overtake to
 * overtaken, foresee to foreseen). Kept minimal: each prefix is untested surface,
 * and matching a suffix of the base instead would readmit threat/threaten through
 * "eat". The web mirror must hold the same entries.
 */
export const PARTICIPLE_PREFIXES: readonly string[] = ["over", "under", "re", "fore", "dis"];

/**
 * Whether `word` is a regular English inflection of `lemma`, over NFC,
 * lowercased, edge-trimmed single words: regular endings (s and es, y to ies and
 * ied, d only after a final e, ed, ing with e-drop for lemmas of 4 or more
 * letters or 3 letters when vowel-initial with a non-vowel middle, ie to ying and
 * consonant doubling), consonant+y to ier and iest unless the lemma ends in an
 * IER_VERB_ENDINGS entry or is in IER_LOOKALIKE_LEMMAS, other comparatives and
 * superlatives only for the lemmas in COMPARATIVE_LEMMAS, and en participles only
 * from the closed EN_PARTICIPLES table or as a PARTICIPLE_PREFIXES compound of one
 * of its keys. Derived words such as teacher, golden and fasten are rejected. The
 * two copies and all five exported lists must stay identical (parity test); the
 * API copy documents why the rule is no wider.
 */
export function isInflectedForm(word: string, lemma: string): boolean {
  const w = normalizeForm(word, true);
  const l = normalizeForm(lemma, true);

  if (!w || !l || HAS_WHITESPACE.test(w) || HAS_WHITESPACE.test(l) || w === l) {
    return false;
  }

  const points = Array.from(l);
  const length = points.length;

  if (length < 2) return false;

  const last = points[length - 1] ?? "";
  const beforeLast = points[length - 2] ?? "";
  const beforeThat = points[length - 3];
  const stem = l.slice(0, -1);

  // (a) closed table of en participles, and prefixed compounds of its keys.
  if (EN_PARTICIPLES.get(l) === w) return true;

  for (const prefix of PARTICIPLE_PREFIXES) {
    const participle = l.startsWith(prefix) ? EN_PARTICIPLES.get(l.slice(prefix.length)) : undefined;

    if (participle !== undefined && w === prefix + participle) return true;
  }

  // (b) two-letter lemmas take only ing, and es after o.
  if (length === 2) {
    return w === `${l}ing` || (last === "o" && w === `${l}es`);
  }

  // (c) s, ed, ing.
  if (endsWithOneOf(w, l, ["s", "ed", "ing"])) return true;

  // (d) es after s, x, z, ch, sh, o.
  if (SIBILANT_ENDING.test(l) && w === `${l}es`) return true;

  if (last === "e") {
    // (e) d after a final e.
    if (w === `${l}d`) return true;

    // (f) e-drop before ing. A 3-letter lemma qualifies only when vowel-initial with
    // a non-vowel middle (use, age, ice, owe), which keeps the/thing, bee/being and
    // die/ding false.
    if ((length >= 4 || (isVowel(points[0]) && !isVowel(beforeLast))) && w === `${stem}ing`) {
      return true;
    }
  }

  // (g) ie to ying.
  if (l.endsWith("ie") && w === `${l.slice(0, -2)}ying`) return true;

  const consonantY = last === "y" && !isVowel(beforeLast);

  // (h) consonant + y to ies and ied.
  if (consonantY && endsWithOneOf(w, stem, ["ies", "ied"])) return true;

  const doubling = DOUBLING_CONSONANT.test(last) && isVowel(beforeLast) && !isVowel(beforeThat);

  // (i) consonant doubling before ed and ing.
  if (doubling && endsWithOneOf(w, l + last, ["ed", "ing"])) return true;

  // (j-pre) consonant + y to ier and iest, unless the lemma is a verb or noun whose
  // stem plus ier spells another word (carrier, identifier, skier, priest).
  if (
    consonantY &&
    !IER_VERB_ENDINGS.some((ending) => l.endsWith(ending)) &&
    !IER_LOOKALIKE_LEMMAS.has(l) &&
    endsWithOneOf(w, stem, ["ier", "iest"])
  ) {
    return true;
  }

  // (j) comparative and superlative, only for listed adjectives.
  if (COMPARATIVE_LEMMAS.has(l)) {
    if (last === "e" ? endsWithOneOf(w, l, ["r", "st"]) : endsWithOneOf(w, l, ["er", "est"])) {
      return true;
    }

    if (consonantY && endsWithOneOf(w, stem, ["ier", "iest"])) return true;
    if (doubling && endsWithOneOf(w, l + last, ["er", "est"])) return true;
  }

  return false;
}
