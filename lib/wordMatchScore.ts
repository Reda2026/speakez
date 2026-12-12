/**
 * Offline word-overlap scoring between an expected phrase and an ASR transcript.
 * Intentionally simple (no phoneme model) — suitable for Whisper-style transcripts.
 */

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/['']/g, "'")
    .replace(/[^a-z0-9'\s]/g, ' ')
    .split(/\s+/)
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
}

export interface WordMatchResult {
  scorePercent: number;
  matched: number;
  expectedCount: number;
  transcript: string;
  missingWords: string[];
}

export function scoreWordMatch(expectedPhrase: string, transcript: string): WordMatchResult {
  return scoreWordMatchAgainstOne(expectedPhrase, transcript);
}

function scoreWordMatchAgainstOne(expectedPhrase: string, transcript: string): WordMatchResult {
  const expected = tokenize(expectedPhrase);
  const spoken = tokenize(transcript);

  if (expected.length === 0) {
    return {
      scorePercent: 0,
      matched: 0,
      expectedCount: 0,
      transcript: transcript.trim(),
      missingWords: [],
    };
  }

  const spokenCounts = new Map<string, number>();
  for (const w of spoken) {
    spokenCounts.set(w, (spokenCounts.get(w) ?? 0) + 1);
  }

  let matched = 0;
  const missingWords: string[] = [];

  for (const word of expected) {
    const left = spokenCounts.get(word) ?? 0;
    if (left > 0) {
      matched += 1;
      spokenCounts.set(word, left - 1);
    } else {
      missingWords.push(word);
    }
  }

  const scorePercent = Math.round((matched / expected.length) * 100);

  return {
    scorePercent,
    matched,
    expectedCount: expected.length,
    transcript: transcript.trim(),
    missingWords,
  };
}

/** Picks the best score among phrasing variants (e.g. written vs casual reductions). */
export function scoreWordMatchBest(expectedPhrases: string[], transcript: string): WordMatchResult {
  const unique = [...new Set(expectedPhrases.map((p) => p.trim()).filter(Boolean))];
  if (unique.length === 0) {
    return scoreWordMatchAgainstOne('', transcript);
  }
  let best = scoreWordMatchAgainstOne(unique[0], transcript);
  for (let i = 1; i < unique.length; i++) {
    const next = scoreWordMatchAgainstOne(unique[i], transcript);
    if (next.scorePercent > best.scorePercent) {
      best = next;
    }
  }
  return best;
}

export function formatWordMatchFeedback(result: WordMatchResult): string {
  if (result.expectedCount === 0) {
    return 'Could not score this phrase — try again.';
  }
  const base = `Speech match: ${result.scorePercent}% of target words (${result.matched}/${result.expectedCount}).`;
  if (result.missingWords.length === 0) {
    return `${base} Nice — transcript lined up with the model phrase.`;
  }
  const missing = result.missingWords.slice(0, 6).join(', ');
  const more = result.missingWords.length > 6 ? '…' : '';
  return `${base} Listen for: ${missing}${more}. Use Shadow compare to hear pacing.`;
}