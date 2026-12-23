import type { LmcColors, LmcConfig, StyleName } from '../types';

type Palette = Record<string, string>;

const cleanPalette: Palette = {
  '--lmc-accent': 'var(--primary-color)',
  '--lmc-bg': 'var(--card-background-color)',
  '--lmc-surface': 'var(--secondary-background-color, var(--card-background-color))',
  '--lmc-text': 'var(--primary-text-color)',
  '--lmc-text-muted': 'var(--secondary-text-color)',
  '--lmc-ok': 'var(--success-color, #43a047)',
  '--lmc-warning': 'var(--warning-color, #ffa600)',
  '--lmc-alert': 'var(--error-color, #db4437)',
  '--lmc-radius': '20px',
  '--lmc-glow': 'none',
};

// Navy dashboard look; the same in light and dark mode (it is a deliberate dark card).
const matePalette: Palette = {
  '--lmc-accent': '#22c55e',
  '--lmc-bg': '#111a2b',
  '--lmc-surface': '#1b2638',
  '--lmc-text': '#f8fafc',
  '--lmc-text-muted': '#94a3b8',
  '--lmc-ok': '#22c55e',
  '--lmc-warning': '#f59e0b',
  '--lmc-alert': '#f87171',
  '--lmc-radius': '20px',
  '--lmc-glow': 'none',
};

export const DEFAULT_STYLE: StyleName = 'mate';

/** The choices both editors offer; style names are not translated. */
export const STYLE_OPTIONS: { value: StyleName; label: string }[] = [
  { value: 'mate', label: 'Mate' },
  { value: 'clean', label: 'Clean' },
  { value: 'neon', label: 'Neon' },
  { value: 'app', label: 'App' },
];

export const STYLES: Record<StyleName, { light: Palette; dark: Palette }> = {
  mate: { light: matePalette, dark: matePalette },
  // Follows the active HA theme, which already handles light/dark.
  clean: { light: cleanPalette, dark: cleanPalette },
  neon: {
    light: {
      '--lmc-accent': '#0090b8',
      '--lmc-bg': '#f4f7fb',
      '--lmc-surface': '#ffffff',
      '--lmc-text': '#0b1220',
      '--lmc-text-muted': '#4a5568',
      '--lmc-ok': '#0a8f4e',
      '--lmc-warning': '#a16207',
      '--lmc-alert': '#d61f4f',
      '--lmc-radius': '20px',
      '--lmc-glow': '0 0 10px rgba(0, 144, 184, 0.35)',
    },
    dark: {
      '--lmc-accent': '#00e5ff',
      '--lmc-bg': '#0b0f1a',
      '--lmc-surface': '#141a2b',
      '--lmc-text': '#e8f1ff',
      '--lmc-text-muted': '#8fa3bf',
      '--lmc-ok': '#39ff88',
      '--lmc-warning': '#ffc400',
      '--lmc-alert': '#ff3d71',
      '--lmc-radius': '20px',
      '--lmc-glow': '0 0 12px rgba(0, 229, 255, 0.55)',
    },
  },
  app: {
    light: {
      '--lmc-accent': '#2f6bff',
      '--lmc-bg': '#f2f4f7',
      '--lmc-surface': '#ffffff',
      '--lmc-text': '#1c2430',
      '--lmc-text-muted': '#5b6675',
      '--lmc-ok': '#15803d',
      '--lmc-warning': '#b45309',
      '--lmc-alert': '#dc2626',
      '--lmc-radius': '20px',
      '--lmc-glow': '0 4px 16px rgba(16, 24, 40, 0.08)',
    },
    dark: {
      '--lmc-accent': '#5b8cff',
      '--lmc-bg': '#0f1318',
      '--lmc-surface': '#1a2028',
      '--lmc-text': '#eef2f6',
      '--lmc-text-muted': '#9aa5b1',
      '--lmc-ok': '#34c77b',
      '--lmc-warning': '#f5a524',
      '--lmc-alert': '#f05252',
      '--lmc-radius': '20px',
      '--lmc-glow': '0 4px 16px rgba(0, 0, 0, 0.4)',
    },
  },
};

const COLOR_VARS: Record<keyof LmcColors, string> = {
  accent: '--lmc-accent',
  background: '--lmc-bg',
  surface: '--lmc-surface',
  text: '--lmc-text',
  ok: '--lmc-ok',
  warning: '--lmc-warning',
  alert: '--lmc-alert',
  radius: '--lmc-radius',
  glow: '--lmc-glow',
};

/** Style defaults as `--lmc-*-default`, config colours as `--lmc-*` (theme `--lmc-*` sits between). */
export function styleVars(config: LmcConfig, dark: boolean): Record<string, string> {
  const style = STYLES[config.style ?? DEFAULT_STYLE] ?? STYLES.clean;
  const vars: Record<string, string> = {};
  for (const [name, value] of Object.entries(dark ? style.dark : style.light))
    vars[`${name}-default`] = value;
  for (const [key, value] of Object.entries(config.colors ?? {})) {
    const name = COLOR_VARS[key as keyof LmcColors];
    if (!name || value === undefined || value === true) continue;
    if (key === 'radius') vars[name] = `${value}px`;
    else if (key === 'glow') vars[name] = 'none';
    else vars[name] = String(value);
  }
  return vars;
}
