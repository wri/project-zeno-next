// @vitest-environment happy-dom
/**
 * The chat layout's first-visit order: What's new waits on a visit that runs
 * the tour, and the profile ask waits while the tour runs, then comes at the
 * first answer after it.
 */
import { act, render, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/src/shared/api/api-client", () => ({
  apiFetch: vi.fn(),
  getToken: () => "token",
}));
vi.mock("@/src/shared/ui/toaster", () => ({
  toaster: { create: vi.fn() },
  Toaster: () => null,
}));

import { apiFetch } from "@/src/shared/api/api-client";
import { queryClient } from "@/src/shared/api/query-client";
import { useAuthStore } from "@/src/entities/session";
import useChatStore from "@/app/store/chatStore";
import { ProfileAskTrigger } from "@/src/features/front-door";
import { firstRunTourStarts } from "@/src/features/onboarding";
import useOnboardingStore from "@/src/features/onboarding/model/onboarding-store";
import type { Tour } from "@/src/features/onboarding/model/tour";
import { useFirstVisitOrder } from "../useFirstVisitOrder";

const TOUR: Tour<unknown> = {
  id: "test",
  version: 1,
  steps: [{ id: "a", title: "a", body: null }],
};

/** The profile ask as the chat layout mounts it. */
function ProfileAskAsMounted() {
  const { profileAskWaits } = useFirstVisitOrder();
  return profileAskWaits ? null : <ProfileAskTrigger />;
}

function signInWithoutProfile() {
  useAuthStore.getState().setAuthStatus({
    email: "maria@example.org",
    id: "u-1",
    hasProfile: false,
    userType: null,
    termsAccepted: true,
  });
}

/** Simulates a finished live answer, as sendMessage signals it. */
async function answer() {
  await act(async () => {
    useChatStore.setState((s) => ({
      completedAnswers: s.completedAnswers + 1,
    }));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe("useFirstVisitOrder", () => {
  beforeEach(() => {
    vi.mocked(apiFetch).mockReset();
    vi.mocked(apiFetch).mockImplementation(async (path) =>
      path === "/api/profile/config"
        ? new Response(
            JSON.stringify({
              sectors: {},
              sector_roles: {},
              countries: {},
              languages: {},
            })
          )
        : new Response("", { status: 404 })
    );
    queryClient.clear();
    localStorage.clear();
    sessionStorage.clear();
    useChatStore.getState().reset();
    useAuthStore.getState().clearAuth();
    useOnboardingStore.setState({ tour: null });
  });

  it("holds What's new back by the rule the tour starts by", () => {
    const { result } = renderHook(() => useFirstVisitOrder());

    expect(result.current.holdWhatsNew).toBe(firstRunTourStarts);
  });

  it("holds the profile ask while the tour runs, then asks at the next answer", async () => {
    signInWithoutProfile();
    useOnboardingStore.getState().startTour(TOUR);
    render(<ProfileAskAsMounted />);

    await answer();
    expect(apiFetch).not.toHaveBeenCalled();
    expect(localStorage.length).toBe(0);
    expect(useChatStore.getState().messages.some((m) => m.transient)).toBe(
      false
    );

    act(() => useOnboardingStore.getState().endTour(true));
    await answer();
    await vi.waitFor(() =>
      expect(
        useChatStore
          .getState()
          .messages.some((m) => m.type === "profile-prompt")
      ).toBe(true)
    );
    expect(localStorage.getItem("gnw_profile_ask_v2:u-1")).toContain(
      '"cardShown":true'
    );
  });
});
