import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { englishT } from "@/src/shared/lib/i18n";
import {
  ANALYSIS_TEMPLATE_CARDS,
  templateErrorMessage,
  templateLabelKey,
  templateOffer,
  templateStatus,
  type TemplateOfferInputs,
  type TemplateStatus,
} from "../analysis-templates";

const withStatus = (status: number) =>
  Object.assign(new Error("x"), { status });

describe("ANALYSIS_TEMPLATE_CARDS", () => {
  it("gives every card a unique registry name, a label and an image", () => {
    const names = ANALYSIS_TEMPLATE_CARDS.map((c) => c.name);
    expect(new Set(names).size).toBe(names.length);
    for (const card of ANALYSIS_TEMPLATE_CARDS) {
      expect(englishT(card.labelKey).trim()).not.toBe("");
      expect(card.image).toMatch(/^\//);
      // The thumbnail ships under /public, or the card shows a broken image.
      expect(existsSync(join("public", card.image))).toBe(true);
    }
  });

  it("offers the post-2020 forest loss template", () => {
    expect(
      englishT(
        ANALYSIS_TEMPLATE_CARDS.find((c) => c.name === "post-2020-forest-loss")!
          .labelKey
      )
    ).toBe("Post-2020 forest loss");
  });

  it("offers the forest loss and drivers template", () => {
    expect(
      englishT(
        ANALYSIS_TEMPLATE_CARDS.find((c) => c.name === "forest-loss-drivers")!
          .labelKey
      )
    ).toBe("Forest loss and its drivers");
  });
});

describe("templateLabelKey", () => {
  it("names a template the cards know from the catalog", () => {
    expect(englishT(templateLabelKey("nrt-monitoring")!)).toBe(
      "Near real-time monitoring"
    );
  });

  it("has no key for a template the cards do not know", () => {
    expect(templateLabelKey("land-cover-change")).toBeUndefined();
  });
});

describe("templateErrorMessage", () => {
  it("names the cause for each documented status", () => {
    expect(
      englishT(templateErrorMessage(withStatus(422)).descriptionKey)
    ).toContain("no area");
    expect(
      englishT(templateErrorMessage(withStatus(404)).descriptionKey)
    ).toContain("isn't yours");
    expect(englishT(templateErrorMessage(withStatus(502)).titleKey)).toBe(
      "Couldn't get the data for this template"
    );
  });

  it("falls back to a retry for anything else", () => {
    expect(
      englishT(templateErrorMessage(new Error("offline")).descriptionKey)
    ).toBe("Please try again.");
    expect(englishT(templateErrorMessage(undefined).descriptionKey)).toBe(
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

describe("templateOffer", () => {
  const owner: TemplateOfferInputs = {
    canAdd: true,
    templateNames: ["nrt-monitoring", "post-2020-forest-loss"],
    pendingTemplates: [],
  };

  it.each<[string, Partial<TemplateOfferInputs>]>([
    ["to a viewer, or on a dashboard without an area", { canAdd: false }],
    [
      "while the registry loads or after it failed",
      { templateNames: undefined },
    ],
    [
      "when the registry lacks it",
      { templateNames: ["post-2020-forest-loss"] },
    ],
  ])("offers nothing %s", (_, overrides) => {
    expect(
      templateOffer("nrt-monitoring", { ...owner, ...overrides })
    ).toBeUndefined();
  });

  it.each<[string, string[], TemplateStatus]>([
    ["idle while nothing applies", [], "idle"],
    ["building while it applies", ["nrt-monitoring"], "building"],
    ["disabled while another applies", ["post-2020-forest-loss"], "disabled"],
  ])("offers it %s", (_, pendingTemplates, expected) => {
    expect(
      templateOffer("nrt-monitoring", { ...owner, pendingTemplates })
    ).toBe(expected);
  });
});
