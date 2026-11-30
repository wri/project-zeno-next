import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
}));

import { toaster } from "@/src/shared/ui/toaster";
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
    vi.mocked(toaster.create).mockReset();
  });

  it("toasts a failed threads load", async () => {
    await fail("threads");
    expect(toaster.create).toHaveBeenCalledTimes(1);
  });

  it("calls the handler registered for the key, and only that one", async () => {
    const handler = vi.fn();
    registerQueryErrorHandler("registered", handler);
    await fail("registered");
    await fail("unregistered");
    expect(handler).toHaveBeenCalledTimes(1);
    expect(toaster.create).not.toHaveBeenCalled();
  });
});
