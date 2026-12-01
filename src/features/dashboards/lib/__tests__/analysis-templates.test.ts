import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { createI18n, type MessageKey } from "@/src/shared/lib/i18n";
import {
  ANALYSIS_TEMPLATE_CARDS,
  templateErrorMessage,
  templateStatus,
} from "../analysis-templates";

// The keys as an English reader sees them.
const en = createI18n("en");
const text = (key: MessageKey | undefined) => key && en.t(key);

const withStatus = (status: number) =>
  Object.assign(new Error("x"), { status });

describe("ANALYSIS_TEMPLATE_CARDS", () => {
  it("gives every card a unique registry name, a label and an image", () => {
    const names = ANALYSIS_TEMPLATE_CARDS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const card of ANALYSIS_TEMPLATE_CARDS) {
      expect(text(card.label)?.trim()).not.toBe("");
      expect(card.image).toMatch(/^\//);
      // The thumbnail ships under /public, or the card shows a broken image.
      expect(existsSync(join("public", card.image))).toBe(true);
    }
  });

  it("offers the post-2020 forest loss template", () => {
    expect(
      text(
        ANALYSIS_TEMPLATE_CARDS.find((c) => c.name === "post-2020-forest-loss")
          ?.label
      )
    ).toBe("Post-2020 forest loss");
  });

  it("offers the forest loss and drivers template", () => {
    expect(
      text(
        ANALYSIS_TEMPLATE_CARDS.find((c) => c.name === "forest-loss-drivers")
          ?.label
      )
    ).toBe("Forest loss and its drivers");
  });
});

describe("templateErrorMessage", () => {
  it("names the cause for each documented status", () => {
    expect(text(templateErrorMessage(withStatus(422)).description)).toContain(
      "no area"
    );
    expect(text(templateErrorMessage(withStatus(404)).description)).toContain(
      "isn't yours"
    );
    expect(text(templateErrorMessage(withStatus(502)).title)).toBe(
      "Couldn't get the data for this template"
    );
  });

  it("falls back to a retry for anything else", () => {
    expect(text(templateErrorMessage(new Error("offline")).description)).toBe(
      "Please try again."
    );
    expect(text(templateErrorMessage(undefined).description)).toBe(
      "Please try again."
    );
  });
});

describe("templateStatus", () => {
  it("is idle when nothing is pending", () => {
    expect(templateStatus("a", [])).toBe("idle");
  });

  it("is building when this template is pending", () => {
    expect(templateStatus("a", ["a"])).toBe("building");
    expect(templateStatus("a", ["b", "a"])).toBe("building");
  });

  it("is disabled while only another template is pending", () => {
    expect(templateStatus("a", ["b"])).toBe("disabled");
  });
});
