import { describe, expect, it } from "vitest";

import * as metadata from "@/app/constants/dataset-metadata";
import * as boundaries from "@/app/constants/dataset-metadata/boundaries";
import type { DatasetMetadata } from "@/app/constants/dataset-metadata/types";

// DatasetInfoModal renders each field with react-markdown + remark-breaks and
// no remark-gfm. These checks catch text that renders badly there.

const LIST_ITEM = /^(- |\d+\. )/;
const MARKDOWN_LINK = /\[[^\]]*\]\([^)]*\)/g;
const DOMAIN_WITH_PATH = /\b[\w-]+(\.[\w-]+)*\.(org|com|net|io|gov|edu)\//i;

function formattingProblems(text: string): string[] {
  const problems: string[] = [];
  const lines = text.split("\n");

  lines.forEach((line, i) => {
    const next = lines[i + 1];
    if (
      line !== "" &&
      next !== undefined &&
      next !== "" &&
      !(LIST_ITEM.test(line) && LIST_ITEM.test(next))
    ) {
      problems.push(
        `Single newline between "${line.slice(0, 40)}" and "${next.slice(0, 40)}" (use a blank line, or join two list items)`
      );
    }
    if (/^\s/.test(line) && line !== "") {
      problems.push(`Line starts with whitespace: "${line.slice(0, 40)}"`);
    }
    if (line.startsWith("#")) {
      problems.push(`Line starts with #: "${line.slice(0, 40)}"`);
    }
  });

  if (/\n{3,}/.test(text)) {
    problems.push("Three or more newlines in a row");
  }

  const withoutLinks = text.replace(MARKDOWN_LINK, "");
  const bare = withoutLinks.match(/https?:\/\/\S*|www\.\S*/gi) ?? [];
  const domain = withoutLinks.match(DOMAIN_WITH_PATH);
  for (const url of bare) problems.push(`Bare URL: ${url}`);
  if (domain && bare.length === 0) problems.push(`Bare URL: ${domain[0]}`);

  const placeholder = text.match(/\[date\]|<date>/gi);
  if (placeholder) problems.push(`Placeholder: ${placeholder[0]}`);

  const instruction = text.match(
    /use the following credit|accessed through|accessed on/i
  );
  if (instruction) {
    problems.push(`Publisher instruction: "${instruction[0]}"`);
  }

  const badLink = text.match(/\[(here|this blog|this page)\]\(/i);
  if (badLink) problems.push(`Link text is "${badLink[1]}"`);

  return problems;
}

describe("formattingProblems", () => {
  it("accepts well-formed text", () => {
    const good =
      "First paragraph with a [descriptive link](https://example.org/a).\n\nIntro to the list:\n\n- one\n- two\n1. three\n\nLast paragraph.";
    expect(formattingProblems(good)).toEqual([]);
  });

  it.each([
    ["single newline", "One.\nTwo."],
    ["list item then paragraph", "- one\nTwo."],
    ["three newlines", "One.\n\n\nTwo."],
    ["indented line", "One.\n\n  Two."],
    ["heading", "One.\n\n# Heading"],
    ["bare https URL", "See https://example.org/page now."],
    ["bare www URL", "See www.example.org now."],
    ["bare domain with path", "See globalforestwatch.org/blog/post now."],
    ["[date] placeholder", "Accessed 1 May [date]."],
    ["<DATE> placeholder", "Cited on <DATE>."],
    ["Use the following credit", "Use the following credit: X."],
    ["Accessed through", "Accessed through a portal."],
    ["Accessed on", "accessed on 1 May."],
    ["link text here", "Read [here](https://example.org/a)."],
    ["link text this blog", "Read [This Blog](https://example.org/a)."],
    ["link text this page", "Read [this page](https://example.org/a)."],
  ])("flags %s", (_name, text) => {
    expect(formattingProblems(text).length).toBeGreaterThan(0);
  });

  it("does not flag a URL inside a markdown link", () => {
    expect(
      formattingProblems("[https://doi.org/10.1/x](https://doi.org/10.1/x)")
    ).toEqual([]);
  });
});

const RENDERED_FIELDS = [
  "summary",
  "description",
  "methodology",
  "cautions",
  "citation",
] as const satisfies readonly (keyof DatasetMetadata)[];

const cases: [string, string][] = [];
for (const [name, value] of Object.entries(metadata)) {
  if (typeof value === "string") {
    cases.push([name, value]);
  } else if (value && typeof value === "object") {
    for (const field of RENDERED_FIELDS) {
      const text = (value as Record<string, unknown>)[field];
      if (typeof text === "string") cases.push([`${name}.${field}`, text]);
    }
  }
}

describe("dataset metadata text", () => {
  it("covers the exports", () => {
    expect(cases.length).toBeGreaterThan(20);
    expect(cases.some(([n]) => n.startsWith("LGMS_"))).toBe(true);
  });

  // The boundary layers' text sits in a subfolder; a layer missing from the
  // main barrel would go unchecked.
  it.each(Object.keys(boundaries))("covers the boundary text %s", (name) => {
    expect(cases.some(([n]) => n.startsWith(`${name}.`))).toBe(true);
  });

  it.each(cases)("%s renders cleanly", (_name, text) => {
    expect(formattingProblems(text)).toEqual([]);
  });
});
