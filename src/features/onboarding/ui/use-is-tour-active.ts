import useOnboardingStore, {
  selectTourActive,
} from "../model/onboarding-store";

/**
 * Whether the tour is running, so the app can hold back other asks
 * meanwhile, e.g. the front door's profile ask in the chat layout. Always
 * false with the onboarding flag off.
 */
export function useIsTourActive(): boolean {
  return useOnboardingStore(selectTourActive);
}
