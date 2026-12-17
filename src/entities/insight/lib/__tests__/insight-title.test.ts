import { afterEach, describe, expect, it } from "vitest";
import { englishText, i18n } from "@/src/shared/lib/i18n";
import { insightTitle, insightTitleMessage } from "../insight-title";

const INPUT = { datasetName: "Tree cover loss", location: "Para" };

describe("insight titles", () => {
  afterEach(() => i18n.changeLanguage("en"));

  it("generates an English title whatever the language on show", async () => {
    await i18n.changeLanguage("fr");
    expect(englishText(insightTitleMessage(INPUT))).toBe(
      "Tree cover loss in Para"
    );
  });

  it("shows a title the app words in the language on show", async () => {
    await i18n.changeLanguage("fr");
    const widget = {
      title: englishText(insightTitleMessage(INPUT)),
      titleMessage: insightTitleMessage(INPUT),
    };
    expect(insightTitle(widget)).toBe("Tree cover loss : Para");
  });

  it("shows the backend's or the AI's title as written", async () => {
    await i18n.changeLanguage("fr");
    expect(insightTitle({ title: "Loss by state" })).toBe("Loss by state");
  });
});
