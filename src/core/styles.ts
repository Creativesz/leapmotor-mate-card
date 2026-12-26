import type { LmcColors, LmcConfig, StyleName } from '../types';
import { OCEAN_DAY, OCEAN_NIGHT } from './ocean-drive';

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
  '--lmc-radius': 'var(--ha-card-border-radius, var(--ha-border-radius-lg, 12px))',
  '--lmc-glow': 'none',
  // Each panel is drawn as one of the theme's own cards (its glass, border, corners and shadow), so
  // the card around them stays invisible. A `--lmc-bg` or `--lmc-surface` of the user still wins.
  '--lmc-frame-fill': 'var(--lmc-bg, transparent)',
  '--lmc-frame-pad': '0px',
  '--lmc-frame-border': '0px',
  '--lmc-frame-filter': 'none',
  '--lmc-frame-overflow': 'visible',
  '--lmc-panel-fill-all':
    'var(--lmc-surface, var(--ha-card-background, var(--card-background-color, #fff)))',
  '--lmc-panel-filter': 'var(--ha-card-backdrop-filter, none)',
  '--lmc-panel-edge': 'var(--ha-card-box-shadow, none)',
  '--lmc-panel-border':
    'var(--ha-card-border-width, 1px) solid var(--ha-card-border-color, var(--divider-color, #e0e0e0))',
  '--lmc-panel-radius': 'var(--lmc-c-radius)',
  '--lmc-mini-shadow': 'var(--ha-card-box-shadow, none)',
  // Most car pictures bring their own shadow.
  '--lmc-car-shadow': 'none',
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
  { value: 'ocean-drive', label: 'Biscayne Ocean Drive' },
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
  // Miami at sunrise and after sunset: glass panels over a painted sky. Pairs with the Biscayne
  // Home Assistant theme, but does not need it.
  'ocean-drive': {
    light: {
      '--lmc-accent': '#b0206b',
      '--lmc-bg': '#fdeee9',
      '--lmc-surface': '#ffffff',
      '--lmc-text': '#17304a',
      '--lmc-text-muted': '#48627a',
      '--lmc-ok': '#006d79',
      '--lmc-warning': '#8f4700',
      '--lmc-alert': '#b81f3a',
      '--lmc-radius': '14px',
      '--lmc-glow': '0 10px 28px -14px rgba(58, 90, 122, 0.28)',
      '--lmc-sky':
        'linear-gradient(170deg, #b8e2e7, #dfebe7 24%, #fce4dc 50%, #fed3c7 72%, #c4e8e3)',
      '--lmc-panel-fill': '62%',
      '--lmc-mini-fill': '45%',
      '--lmc-panel-edge':
        'inset 0 1px 0 rgba(255, 255, 255, 0.7), inset 0 0 0 1px rgba(255, 255, 255, 0.35)',
      '--lmc-car-scene': OCEAN_DAY,
      // The car stands in the scene, and most pictures bring their own shadow.
      '--lmc-car-shadow': 'none',
    },
    dark: {
      '--lmc-accent': '#f78fbb',
      '--lmc-bg': '#0c2136',
      '--lmc-surface': '#143450',
      '--lmc-text': '#eff6f9',
      '--lmc-text-muted': '#b5d6e4',
      '--lmc-ok': '#6fdccb',
      '--lmc-warning': '#f3c583',
      '--lmc-alert': '#f59aa4',
      '--lmc-radius': '14px',
      '--lmc-glow': '0 10px 28px -14px rgba(2, 12, 22, 0.55)',
      '--lmc-sky':
        'linear-gradient(170deg, #162043, #34254d 28%, #4f2f4b 52%, #123d54 80%, #0c2b44)',
      '--lmc-panel-fill': '62%',
      '--lmc-mini-fill': '45%',
      '--lmc-panel-edge':
        'inset 0 1px 0 rgba(255, 255, 255, 0.14), inset 0 0 0 1px rgba(155, 231, 245, 0.05)',
      '--lmc-car-scene': OCEAN_NIGHT,
      // The car stands in the scene, and most pictures bring their own shadow.
      '--lmc-car-shadow': 'none',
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
  // An own background replaces the painted sky as well.
  if (config.colors?.background) {
    vars['--lmc-sky'] = 'none';
    // The background is visible now, so it needs its margin around the panels.
    delete vars['--lmc-frame-pad-default'];
  }
  return vars;
}
