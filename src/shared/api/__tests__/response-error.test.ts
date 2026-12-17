import { describe, expect, it } from "vitest";
import { responseError } from "../response-error";

const response = (body: string, statusText = "Forbidden") =>
  new Response(body, { status: 403, statusText });

describe("responseError", () => {
  it.each([
    [
      "the server's detail",
      '{"detail":"Superuser access required"}',
      "Superuser access required",
    ],
    ["the server's error", '{"error":"Not allowed"}', "Not allowed"],
    [
      "the status text when the body has no reason",
      "{}",
      "Request failed: Forbidden",
    ],
    [
      "the status text when the body is not JSON",
      "<html>",
      "Request failed: Forbidden",
    ],
  ])("gives %s", async (_, body, message) => {
    expect((await responseError(response(body))).message).toBe(message);
  });
});
