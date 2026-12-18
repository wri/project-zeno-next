import { describe, expect, it } from "vitest";
import {
  countWords,
  LOW_CONFIDENCE,
  LOW_RESULTS_IN_A_ROW,
  readRecognitionResults,
  soundsLikeAnotherLanguage,
  type FinalResult,
} from "../dictationConfidence";

/** A `SpeechRecognitionResultList` as the browser hands it over. */
function resultList(
  rows: { transcript: string; confidence: number; isFinal: boolean }[]
): SpeechRecognitionResultList {
  const results = rows.map(({ transcript, confidence, isFinal }) => {
    const alternative = { transcript, confidence };
    return Object.assign([alternative], {
      isFinal,
      item: () => alternative,
    });
  });
  return Object.assign(results, {
    item: (i: number) => results[i],
  }) as unknown as SpeechRecognitionResultList;
}

const low = (text = "when to cover to our"): FinalResult => ({
  text,
  confidence: 0.3,
});
const sure = (text = "how much tree cover"): FinalResult => ({
  text,
  confidence: 0.9,
});
const unscored = (text = "how much tree cover"): FinalResult => ({
  text,
  confidence: undefined,
});

describe("readRecognitionResults", () => {
  it("splits final results from the interim words", () => {
    const reading = readRecognitionResults(
      resultList([
        { transcript: "how much", confidence: 0.9, isFinal: true },
        { transcript: " tree cover", confidence: 0.4, isFinal: true },
        { transcript: " since", confidence: 0, isFinal: false },
        { transcript: " 2015", confidence: 0, isFinal: false },
      ])
    );
    expect(reading).toEqual({
      finals: [
        { text: "how much", confidence: 0.9 },
        { text: " tree cover", confidence: 0.4 },
      ],
      interim: " since 2015",
    });
  });

  it.each([0, -1, 1.5, Number.NaN])(
    "reads a score of %s as unknown, not low",
    (confidence) => {
      const { finals } = readRecognitionResults(
        resultList([{ transcript: "hello", confidence, isFinal: true }])
      );
      expect(finals[0].confidence).toBeUndefined();
    }
  );
});

describe("soundsLikeAnotherLanguage", () => {
  it("is false with no results", () => {
    expect(soundsLikeAnotherLanguage([])).toBe(false);
  });

  it("needs enough low results in a row", () => {
    const run = Array.from({ length: LOW_RESULTS_IN_A_ROW }, () => low());
    expect(soundsLikeAnotherLanguage(run.slice(1))).toBe(false);
    expect(soundsLikeAnotherLanguage(run)).toBe(true);
  });

  it("is never true when the browser gives no usable score", () => {
    expect(
      soundsLikeAnotherLanguage([unscored(), unscored(), unscored()])
    ).toBe(false);
  });

  it("skips unscored and short results rather than ending the run", () => {
    expect(
      soundsLikeAnotherLanguage([low(), unscored(), low("Pará"), low()])
    ).toBe(true);
  });

  it("does not count a short low result", () => {
    expect(soundsLikeAnotherLanguage([low("Pará"), low("ok")])).toBe(false);
  });

  it("judges the latest results: a confident one clears an earlier run", () => {
    expect(soundsLikeAnotherLanguage([low(), low(), sure()])).toBe(false);
    expect(soundsLikeAnotherLanguage([sure(), low(), low()])).toBe(true);
  });

  it("counts words in scripts written without spaces", () => {
    const chinese: FinalResult = {
      text: "我们在这里看到很多树木",
      confidence: 0.2,
    };
    expect(soundsLikeAnotherLanguage([chinese, chinese])).toBe(true);
  });

  it("treats a score at the threshold as confident", () => {
    const edge = { text: "how much tree cover", confidence: LOW_CONFIDENCE };
    expect(soundsLikeAnotherLanguage([low(), edge, low()])).toBe(false);
  });
});

describe("countWords", () => {
  it("counts by whitespace when the browser has no Intl.Segmenter", () => {
    expect(countWords("  how much   tree cover ", null)).toBe(4);
    expect(countWords("   ", null)).toBe(0);
  });

  it("counts words in scripts written without spaces with a segmenter", () => {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "word" });
    expect(countWords("我们在这里看到很多树木", segmenter)).toBeGreaterThan(3);
  });
});
