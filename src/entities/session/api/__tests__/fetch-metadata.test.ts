import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { API_CONFIG } from "@/src/shared/config/api";
import useAuthStore from "../../model/auth-store";
import { fetchMetadata } from "../fetch-metadata";

const fetchMock = vi.fn();
const respond = (body: unknown, status = 200) =>
  fetchMock.mockResolvedValue(new Response(JSON.stringify(body), { status }));

describe("fetchMetadata", () => {
  const endpoints = API_CONFIG.ENDPOINTS as { METADATA: string };
  const url = endpoints.METADATA;

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(console, "error").mockImplementation(() => {});
    useAuthStore.setState({ isSignupOpen: false, isLoadingMetadata: false });
  });

  afterEach(() => {
    endpoints.METADATA = url;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("requests the metadata URL with no init, so no auth header", async () => {
    respond({ is_signup_open: true });
    await fetchMetadata();
    expect(fetchMock.mock.calls).toEqual([[url]]);
  });

  it("flags loading while the request is in flight", async () => {
    respond({ is_signup_open: true });
    const pending = fetchMetadata();
    expect(useAuthStore.getState().isLoadingMetadata).toBe(true);
    await pending;
    expect(useAuthStore.getState().isLoadingMetadata).toBe(false);
  });

  it("stores whether signup is open", async () => {
    respond({ is_signup_open: true });
    await fetchMetadata();
    expect(useAuthStore.getState().isSignupOpen).toBe(true);
  });

  it.each([
    ["a non-OK response", () => respond({ is_signup_open: true }, 500)],
    ["a rejected request", () => fetchMock.mockRejectedValue(new Error("x"))],
    ["a missing endpoint", () => (endpoints.METADATA = "")],
  ])("closes signup and logs on %s", async (_, arrange) => {
    useAuthStore.setState({ isSignupOpen: true });
    arrange();
    await fetchMetadata();
    expect(useAuthStore.getState()).toMatchObject({
      isSignupOpen: false,
      isLoadingMetadata: false,
    });
    expect(console.error).toHaveBeenCalledWith(
      "Failed to fetch metadata:",
      expect.any(Error)
    );
  });
});
