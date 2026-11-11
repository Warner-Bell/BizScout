import { defineAuth } from '@aws-amplify/backend';

/**
 * Authentication Configuration
 * General-purpose authentication with role-based access and UserProfile support
 */
export const auth = defineAuth({
  loginWith: {
    email: true,
  },
  groups: ['Admins', 'Analysts'],
  userAttributes: {
    preferredUsername: {
      required: false, // Make optional to avoid conflicts
      mutable: true,
    },
    'custom:analystId': {
      dataType: 'String',
      mutable: true,
    },
    'custom:region': {
      dataType: 'String',
      mutable: true,
    },
    'custom:role': {
      dataType: 'String',
      mutable: true,
    },
  },
});
