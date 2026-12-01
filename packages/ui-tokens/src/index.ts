/**
 * SEMS design tokens (section 6).
 * Shared across web (Tailwind), Android and iOS. Royal blue + white + midnight navy.
 */
export const colors = {
  // brand
  midnightNavy: "#06142F",
  deepNavy: "#091C42",
  royalBlue: "#155EEF",
  brightBlue: "#2878FF",
  cyan: "#22C7E8",
  white: "#FFFFFF",
  coolGrey: "#94A3B8",
  lightBackground: "#F4F7FC",
  // status
  successGreen: "#12B76A",
  warningAmber: "#F79009",
  dangerRed: "#F04438",
  // neutrals
  slate50: "#F8FAFC",
  slate100: "#F1F5F9",
  slate200: "#E2E8F0",
  slate300: "#CBD5E1",
  slate400: "#94A3B8",
  slate500: "#64748B",
  slate600: "#475569",
  slate700: "#334155",
  slate800: "#1E293B",
  slate900: "#0F172A",
  // admin dark surfaces
  surfaceDark: "#0B1B3A",
  surfaceDarkRaised: "#0E2350",
  borderDark: "#1B2C52",
  textOnDark: "#E6ECF7",
  textMutedOnDark: "#9FB0CE",
} as const;

export const spacing = {
  xs: 4, sm: 8, md: 12, base: 16, lg: 24, xl: 32, "2xl": 48, "3xl": 64,
} as const;

export const radius = { sm: 6, md: 10, lg: 16, xl: 24, full: 9999 } as const;

export const elevation = {
  sm: "0 1px 2px rgba(6,20,47,0.08)",
  md: "0 4px 12px rgba(6,20,47,0.12)",
  lg: "0 12px 32px rgba(6,20,47,0.18)",
  dark: "0 8px 24px rgba(0,0,0,0.45)",
} as const;

export const typography = {
  fontFamily: {
    sans: '"Inter", "Segoe UI", system-ui, -apple-system, sans-serif',
    mono: '"JetBrains Mono", ui-monospace, monospace',
  },
  size: { xs: 12, sm: 13, base: 15, lg: 18, xl: 22, "2xl": 28, "3xl": 36, "4xl": 48 },
  weight: { regular: 400, medium: 500, semibold: 600, bold: 700 },
} as const;

export const breakpoints = { sm: 360, md: 390, lg: 430, xl: 768, "2xl": 1024, "3xl": 1280, "4xl": 1440, "5xl": 1920 } as const;

export const statusColors = {
  success: colors.successGreen,
  warning: colors.warningAmber,
  danger: colors.dangerRed,
  info: colors.royalBlue,
  neutral: colors.coolGrey,
} as const;

/** RN-friendly flat token object. */
export const nativeTokens = { colors, spacing, radius, typography, statusColors } as const;

export type ColorToken = keyof typeof colors;
