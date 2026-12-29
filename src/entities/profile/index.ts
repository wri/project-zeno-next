/**
 * Public API of the `profile` entity (FSD slice): the fields of a user's
 * profile, their wire schemas, the account form's validation and the
 * requirement marker. Consumers import ONLY from this barrel.
 */
export {
  REQUIRED_PROFILE_FIELDS,
  isProfileFieldRequired,
  type ProfileFieldKey,
} from "./config/profile-fields";
export {
  getSettingsFormSchema,
  type SettingsFormSchema,
} from "./model/account-form";
export {
  PatchProfilePartialRequestSchema,
  PatchProfileRequestSchema,
  type PatchProfilePartialRequest,
  type PatchProfileRequest,
} from "./api/schemas/patch";
export { ProfileConfigSchema, type ProfileConfig } from "./api/schemas/config";
export {
  default as RequirementHint,
  OptionalMarker,
} from "./ui/RequirementHint";
