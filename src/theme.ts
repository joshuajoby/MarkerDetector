/**
 * theme.ts
 * Central design tokens for the Marker Detector app.
 * Dark-mode first palette with vivid accent colors.
 */

export const Colors = {
  background: '#0A0A0F',
  surface: '#14141E',
  surfaceElevated: '#1E1E2E',
  border: '#2A2A3E',

  accent: '#00E5FF',       // cyan — detection highlight
  accentGlow: '#00E5FF33',
  success: '#00FF9D',      // green — captured
  warning: '#FFB800',
  error: '#FF4C6A',

  textPrimary: '#F0F0FF',
  textSecondary: '#8888AA',
  textMuted: '#55556A',

  overlayDark: 'rgba(0,0,0,0.6)',
  overlayLight: 'rgba(255,255,255,0.07)',
};

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

export const Radius = {
  sm: 6,
  md: 12,
  lg: 20,
  full: 9999,
};

export const Typography = {
  displaySize: 28,
  titleSize: 20,
  bodySize: 15,
  captionSize: 12,
  monoFamily: 'monospace' as const,
};
