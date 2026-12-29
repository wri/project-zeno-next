import { API_CONFIG } from "@/src/shared/config/api";
import useAuthStore from "../model/auth-store";

/**
 * Reads whether signup is open into the auth store. Raw `fetch`, not
 * `apiFetch`: the metadata endpoint takes no auth header.
 */
export async function fetchMetadata(): Promise<void> {
  useAuthStore.setState({ isLoadingMetadata: true });
  try {
    if (!API_CONFIG.ENDPOINTS.METADATA) {
      throw new Error("API_METADATA_URL is not configured");
    }
    const response = await fetch(API_CONFIG.ENDPOINTS.METADATA);
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    const data = await response.json();
    useAuthStore.setState({
      isSignupOpen: data.is_signup_open,
      isLoadingMetadata: false,
    });
  } catch (error) {
    console.error("Failed to fetch metadata:", error);
    useAuthStore.setState({
      isLoadingMetadata: false,
      isSignupOpen: false, // Keep default false on error
    });
  }
}
