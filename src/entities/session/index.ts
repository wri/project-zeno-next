/**
 * Public API of the `session` entity (FSD slice): who is signed in, their
 * prompt quota and the agent profile they chose. Consumers import ONLY from
 * this barrel.
 */
export { default as useAuthStore } from "./model/auth-store";
export { default as useAgentProfileStore } from "./model/agent-profile-store";
export {
  EXPERIMENTAL_PROFILE,
  LGMS_PROFILE,
  canUseFeatureFlags,
  chatFeatureFlag,
} from "./model/feature-flags";
export { fetchMetadata } from "./api/fetch-metadata";
export { parseAuthMe, type AuthMe, type AuthMeStatus } from "./api/auth-me";
export {
  ListUsersResponseSchema,
  UserModelSchema,
  UserTypeEnum,
  type ListUsersResponse,
  type UserModel,
  type UserType,
} from "./api/schemas/user";
export {
  PROMPT_METER_THRESHOLD,
  UNLIMITED_PROMPTS_THRESHOLD,
  hasLimitedQuota,
  isQuotaExhausted,
  shouldShowPromptMeter,
  usePromptQuota,
} from "./ui/use-prompt-quota";
