import { beforeEach, describe, expect, it, vi } from "vitest";

import { queryClient, registerQueryErrorHandler } from "../query-client";

const fail = (key: string) =>
  queryClient
    .fetchQuery({
      queryKey: [key],
      queryFn: () => Promise.reject(new Error("boom")),
      retry: false,
    })
    .catch(() => undefined);

describe("queryClient", () => {
  beforeEach(() => {
    queryClient.clear();
  });

  it("calls the handler registered for the key, and only that one", async () => {
    const handler = vi.fn();
    registerQueryErrorHandler("registered", handler);
    await fail("registered");
    await fail("unregistered");
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(new Error("boom"));
  });
});
