import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({ apiFetch: vi.fn() }));

import { apiFetch } from "@/src/shared/api/api-client";
import { httpCode, httpDetail, httpStatus, readJson } from "../http";
import { jsonResponse } from "./fixtures";

const mockedFetch = vi.mocked(apiFetch);

async function failure(status: number, body: unknown) {
  mockedFetch.mockResolvedValue(jsonResponse(status, body));
  return readJson("/x").catch((error: unknown) => error);
}

describe("readJson errors", () => {
  beforeEach(() => mockedFetch.mockReset());

  it("keeps a string detail as the message", async () => {
    const error = await failure(502, { detail: "analytics down" });
    expect(httpStatus(error)).toBe(502);
    expect(httpDetail(error)).toBe("analytics down");
    expect(httpCode(error)).toBeUndefined();
  });

  it("reads the code and message of an object detail", async () => {
    const error = await failure(422, {
      detail: { code: "area_too_small", message: "Choose a larger area." },
    });
    expect(httpStatus(error)).toBe(422);
    expect(httpCode(error)).toBe("area_too_small");
    expect(httpDetail(error)).toBe("Choose a larger area.");
  });

  it("keeps the code of an object detail that has no message", async () => {
    const error = await failure(422, { detail: { code: "area_too_small" } });
    expect(httpCode(error)).toBe("area_too_small");
    expect(httpDetail(error)).toBeUndefined();
  });

  it("reads nothing from an object detail with an empty code", async () => {
    const error = await failure(422, {
      detail: { code: "", message: "stack trace" },
    });
    expect(httpCode(error)).toBeUndefined();
    expect(httpDetail(error)).toBeUndefined();
  });

  it("shows no message from an object detail without a code", async () => {
    const error = await failure(500, {
      detail: { message: "stack trace", errors: ["x"] },
    });
    expect(httpDetail(error)).toBeUndefined();
    expect(httpCode(error)).toBeUndefined();
  });

  it("ignores the list a validation 422 carries", async () => {
    const error = await failure(422, { detail: [{ loc: ["body"], msg: "x" }] });
    expect(httpStatus(error)).toBe(422);
    expect(httpCode(error)).toBeUndefined();
    expect(httpDetail(error)).toBeUndefined();
  });
});
