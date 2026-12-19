/**
 * Reduction pronunciation rubric — scores **connected speech** (weak forms, elisions,
 * linking, flapping, contractions), not textbook citation reading.
 *
 * Word highlights (green / yellow / red) come **only** from STT transcript alignment.
 */

import { scoreWordMatch, type WordMatchResult } from './wordMatchScore';

export type WordHighlightStatus = 'match' | 'partial' | 'miss';

export interface WordHighlight {
  word: string;
  status: WordHighlightStatus;
}

export function squash(text: string): string {
  return text
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const REDUCTION_ALIAS_RULES: [RegExp, string][] = [
  [/\bwhat did you\b/g, 'whadja'],
  [/\bwhat do you\b/g, 'whaddya'],
  [/\bwhat are you\b/g, 'whatcha'],
  [/\bwhat have you\b/g, 'whatcha'],
  [/\bdid you\b/g, 'didja'],
  [/\bdo you\b/g, 'dya'],
  [/\bcould you\b/g, 'couldja'],
  [/\bcan you\b/g, 'cancha'],
  [/\bwant to\b/g, 'wanna'],
  [/\bgoing to\b/g, 'gonna'],
  [/\bgot to\b/g, 'gotta'],
  [/\blet me\b/g, 'lemme'],
  [/\bgive me\b/g, 'gimme'],
  [/\bcup of\b/g, 'cuppa'],
  [/\blot of\b/g, 'lotta'],
  [/\bkind of\b/g, 'kinda'],
  [/\bdo not know\b/g, 'dunno'],
  [/\bdon't know\b/g, 'dunno'],
  [/\babout your\b/g, 'boutcher'],
  [/\babout\b/g, 'bout'],
  [/\bend of\b/g, 'enda'],
  [/\bout of\b/g, 'outta'],
  [/\bin a\b/g, 'ina'],
  [/\bgot a\b/g, 'gotta'],
  [/\bit is\b/g, 'its'],
  [/\bthat is\b/g, 'thats'],
  [/\byou are\b/g, 'yer'],
  [/\bwe are\b/g, 'wer'],
  [/\bthey are\b/g, 'theyre'],
];

/** Apply ordered multi-word reductions, then light weak-form folding for token compare. */
export function applyReductionAliases(text: string): string {
  let t = squash(text);
  for (const [pattern, repl] of REDUCTION_ALIAS_RULES) {
    t = t.replace(pattern, repl);
  }
  return t
    .replace(/\bto\b/g, 't')
    .replace(/\byou\b/g, 'ya')
    .replace(/\bi am\b/g, 'im')
    .replace(/\bi'm\b/g, 'im');
}

export function reductionTokens(text: string): string[] {
  return applyReductionAliases(text)
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = i - 1;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j];
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, prev + cost);
      prev = tmp;
    }
  }
  return row[b.length];
}

function tokenMatchStatus(expected: string, pool: Map<string, number>): WordHighlightStatus {
  const left = pool.get(expected) ?? 0;
  if (left > 0) {
    pool.set(expected, left - 1);
    return 'match';
  }
  for (const [spoken] of pool) {
    if (pool.get(spoken)! <= 0) continue;
    if (levenshtein(expected, spoken) <= 1) {
      pool.set(spoken, (pool.get(spoken) ?? 1) - 1);
      return 'partial';
    }
  }
  return 'miss';
}

function displayTokens(text: string): string[] {
  return squash(text)
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
}

/** Map practiced-line words to reduction match tokens (merge labels when aliases collapse words). */
function highlightUnits(line: string): { label: string; matchToken: string }[] {
  const words = displayTokens(line);
  const matchTokens = reductionTokens(line);
  if (words.length === 0) return [];
  if (words.length === matchTokens.length) {
    return words.map((label, i) => ({ label, matchToken: matchTokens[i]! }));
  }

  const units: { label: string; matchToken: string }[] = [];
  let wi = 0;
  for (const mt of matchTokens) {
    const labelParts: string[] = [];
    while (wi < words.length) {
      labelParts.push(words[wi]!);
      wi += 1;
      const reduced = reductionTokens(labelParts.join(' ')).join(' ');
      if (reduced === mt) break;
      if (labelParts.length >= 4) break;
    }
    units.push({
      label: labelParts.join(' ') || mt,
      matchToken: mt,
    });
  }
  while (wi < words.length) {
    const w = words[wi]!;
    wi += 1;
    units.push({ label: w, matchToken: reductionTokens(w)[0] ?? w });
  }
  return units;
}

export function buildWordHighlights(primaryLine: string, transcript: string): WordHighlight[] {
  const pool = new Map<string, number>();
  for (const t of reductionTokens(transcript)) {
    pool.set(t, (pool.get(t) ?? 0) + 1);
  }

  return highlightUnits(primaryLine).map(({ label, matchToken }) => ({
    word: label,
    status: tokenMatchStatus(matchToken, pool),
  }));
}

export function highlightsFromAzureAccuracy(
  azureWords: { word: string; accuracyScore: number }[],
  fallbackLine: string
): WordHighlight[] {
  if (azureWords.length === 0) {
    return buildWordHighlights(fallbackLine, '');
  }
  return azureWords.map((w) => {
    let status: WordHighlightStatus = 'miss';
    if (w.accuracyScore >= 80) status = 'match';
    else if (w.accuracyScore >= 55) status = 'partial';
    return { word: w.word, status };
  });
}

function scoreVariant(variant: string, transcript: string): WordMatchResult {
  const expected = reductionTokens(variant);
  const spoken = reductionTokens(transcript);
  const syntheticExpected = expected.join(' ');
  const syntheticSpoken = spoken.join(' ');
  return scoreWordMatch(syntheticExpected, syntheticSpoken);
}

export interface ReductionEvaluation extends WordMatchResult {
  bestVariant: string;
  wordHighlights: WordHighlight[];
  overArticulated: boolean;
}

function reductionTokenCount(line: string): number {
  return reductionTokens(line).length;
}

function pickBestVariant(
  primarySpoken: string,
  extraVariants: string[],
  transcript: string
): { result: WordMatchResult; line: string } {
  const variants = extraVariants.filter((v) => v && v.trim() && v !== primarySpoken);
  let bestLine = primarySpoken;
  let best = scoreVariant(primarySpoken, transcript);
  const primaryLen = reductionTokenCount(primarySpoken);
  const primaryScore = best.scorePercent;

  for (const variant of variants) {
    const scored = scoreVariant(variant, transcript);
    const variantLen = reductionTokenCount(variant);
    if (variantLen < primaryLen && scored.scorePercent > primaryScore) {
      continue;
    }

    const betterScore = scored.scorePercent > best.scorePercent;
    const tieBreak =
      scored.scorePercent === best.scorePercent &&
      (scored.matched > best.matched ||
        (scored.matched === best.matched && variantLen > reductionTokenCount(bestLine)));

    if (betterScore || tieBreak) {
      best = scored;
      bestLine = variant;
    }
  }
  return { result: best, line: bestLine };
}

export function evaluateReductionAttempt(
  primarySpoken: string,
  extraVariants: string[],
  transcript: string
): ReductionEvaluation {
  const { result: best, line: bestLine } = pickBestVariant(primarySpoken, extraVariants, transcript);
  const wordHighlights = buildWordHighlights(primarySpoken, transcript);

  const reducedPrimary = scoreVariant(primarySpoken, transcript);
  const literal = scoreWordMatch(primarySpoken, transcript);
  const overArticulated =
    literal.scorePercent < reducedPrimary.scorePercent - 12 &&
    /\b(to|you|and|of)\b/i.test(transcript) &&
    !/\b(t|ya|n)\b/i.test(reductionTokens(transcript).join(' '));

  return {
    ...best,
    bestVariant: bestLine,
    wordHighlights,
    overArticulated,
  };
}

export function formatReductionFeedback(result: ReductionEvaluation): string {
  if (result.expectedCount === 0) {
    return 'Could not score this reduction — try recording again.';
  }
  const base = `Reduction match: ${result.scorePercent}% (${result.matched}/${result.expectedCount} pieces).`;
  if (result.overArticulated) {
    return `${base} Try softer connected forms — shadow the slowed model.`;
  }
  if (result.missingWords.length === 0) {
    return `${base} Strong match for "${result.bestVariant}".`;
  }
  const missing = result.missingWords.slice(0, 4).join(', ');
  return `${base} Focus reductions: ${missing}${result.missingWords.length > 4 ? '…' : ''}.`;
}

/** @deprecated Use evaluateReductionAttempt */
export { evaluateReductionAttempt as scoreReductionMatch };