/**
 * Central feature toggle map for Admin navigation and modules.
 *
 * To re-enable any hidden page or section later, set its value to `true`
 * (no files were deleted — every page remains ready to restore).
 */
export const ADMIN_FEATURES = {
  // Overview
  commandCenter: true, // Merged Command Center + Analytics
  reports:       true,

  // Elections
  elections:     true,
  results:       true,
  verification:  true,

  // Field
  observers:     true,
  assignments:   true,
  incidents:     true,
  evidence:      true,

  // Data (hidden for now — flip to `true` to restore)
  geography:     false,
  candidates:    false,
  parties:       false,

  // System (hidden for now — flip to `true` to restore)
  team:          false,
  notifications: false,
  audit:         false,
  integrations:  false,
  system:        false,
} as const;

export type AdminFeatureKey = keyof typeof ADMIN_FEATURES;
