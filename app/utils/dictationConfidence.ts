/**
 * The "This doesn't sound like {language}" check. The Web Speech API cannot
 * name the language being spoken: the only signal is the confidence the
 * recogniser gives each final result. Speech in another language, decoded as
 * the set one, comes back as low-confidence words. The rule is cautious,
 * because a wrong nudge interrupts someone dictating correctly and a missed
 * one only costs a redo. Tune the three values below in the browser check.
 */

/**
 * A final result scored below this counts as low. Clear speech in the set
 * language usually scores 0.8 to 0.95 in Chrome; another language read as
 * the set one tends to score well under 0.6.
 */
export const LOW_CONFIDENCE = 0.5;

/** Low final results in a row it takes to show the nudge. */
export const LOW_RESULTS_IN_A_ROW = 2;

/**
 * A final result with fewer words than this is skipped: a word or two (a
 * place name, "OK") often scores low in any language.
 */
export const MIN_WORDS = 3;

/** One final result, as read from the browser. */
export interface FinalResult {
  text: string;
  /** Absent when the browser gave no usable score (Chrome can send 0). */
  confidence?: number;
}

interface RecognitionReading {
  /** This recognition session's final results, in order. */
  finals: FinalResult[];
  /** The words still being recognised, shown greyed. */
  interim: string;
}

/** A score in (0, 1], else undefined: 0 means "unknown", not "low". */
function usableConfidence(raw: number): number | undefined {
  return Number.isFinite(raw) && raw > 0 && raw <= 1 ? raw : undefined;
}

/** Reads a `SpeechRecognitionResultList` once, at the boundary. */
export function readRecognitionResults(
  results: SpeechRecognitionResultList
): RecognitionReading {
  const finals: FinalResult[] = [];
  let interim = "";
  for (let i = 0; i < results.length; i++) {
    const best = results[i][0];
    if (results[i].isFinal) {
      finals.push({
        text: best.transcript,
        confidence: usableConfidence(best.confidence),
      });
    } else {
      interim += best.transcript;
    }
  }
  return { finals, interim };
}

// Word-aware for scripts written without spaces (Chinese, Japanese, Thai).
// Absent in older browsers (Firefox ESR, old Safari): created only when there.
const wordSegmenter =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter(undefined, { granularity: "word" })
    : null;

/** Counts words with the segmenter, else by whitespace. */
export function countWords(
  text: string,
  segmenter: Intl.Segmenter | null = wordSegmenter
): number {
  if (!segmenter) return text.trim().split(/\s+/).filter(Boolean).length;
  let count = 0;
  for (const segment of segmenter.segment(text))
    if (segment.isWordLike) count++;
  return count;
}

/**
 * True when the latest scored results sound like another language: the last
 * `LOW_RESULTS_IN_A_ROW` final results of at least `MIN_WORDS` words with a
 * usable score are all below `LOW_CONFIDENCE`. Results without a usable
 * score or with too few words are skipped; a confident result ends the run.
 */
export function soundsLikeAnotherLanguage(
  finals: readonly FinalResult[]
): boolean {
  let run = 0;
  for (let i = finals.length - 1; i >= 0; i--) {
    const { text, confidence } = finals[i];
    if (confidence === undefined || countWords(text) < MIN_WORDS) continue;
    if (confidence >= LOW_CONFIDENCE) return false;
    run++;
    if (run >= LOW_RESULTS_IN_A_ROW) return true;
  }
  return false;
}
