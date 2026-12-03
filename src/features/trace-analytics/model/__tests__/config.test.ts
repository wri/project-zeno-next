import { describe, expect, it } from "vitest";

import { baseThreadUrl } from "../config";

describe("baseThreadUrl", () => {
  it("points production and all-env traces at GNW Horizon", () => {
    expect(baseThreadUrl("production")).toBe(
      "https://horizon.globalnaturewatch.org/app/threads"
    );
    expect(baseThreadUrl("all")).toBe(
      "https://horizon.globalnaturewatch.org/app/threads"
    );
  });

  it("points staging traces at the staging app", () => {
    expect(baseThreadUrl("staging")).toBe(
      "https://staging.globalnaturewatch.org/app/threads"
    );
  });
});
