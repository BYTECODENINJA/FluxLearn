export { getIdentityDb, type IdentityDatabase } from "./client.js";
export {
  markIdentityVerified,
  recordIdentityVerification,
  syncIdentity,
  type IdentitySnapshot,
} from "./identity.js";
export { emailVerifications, identityUsers, oauthAccounts } from "./schema.js";
