import { defineStorage } from '@aws-amplify/backend';

/**
 * S3 Storage Configuration
 * Secure storage for reports and analysis artifacts
 */
export const storage = defineStorage({
  // NOTE: kept as the original logical resource name to avoid replacing/losing
  // an already-deployed bucket during the rebrand. Safe to rename on a fresh
  // deployment with no existing data.
  name: 'kycInsightsStorage',
  access: (allow) => ({
    // `allow.entity('identity')` already scopes each caller to their own
    // `reports/{their-identity-id}/*` prefix. The previous
    // `allow.groups(['Analysts'])` grant applied to EVERY entity_id (group
    // rules aren't scoped by the {entity_id} token), so any Analyst could
    // read/overwrite every other user's reports — removed. Admins keep
    // cross-tenant access for support/ops.
    'reports/{entity_id}/*': [
      allow.entity('identity').to(['read', 'write', 'delete']),
      allow.groups(['Admins']).to(['read', 'write', 'delete']),
    ],
    // Dropped the Analysts write grant on `public/*`, which is readable by
    // every authenticated user — any Analyst could otherwise upload
    // arbitrary content to a path everyone reads. Admins retain write for
    // publishing shared assets.
    'public/*': [
      allow.authenticated.to(['read']),
      allow.groups(['Admins']).to(['read', 'write', 'delete']),
    ],
  }),
});
