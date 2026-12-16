/**
 * Public API of the `user` entity (FSD slice): rules about a GNW account
 * that more than one feature applies. Consumers import ONLY from this barrel.
 */
export {
  AUDIENCE_LABELS,
  AUDIENCE_OPTIONS,
  audienceOf,
  type Audience,
} from "./model/audience";
