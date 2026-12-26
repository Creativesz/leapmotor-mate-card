import { describe, expect, it } from 'vitest';
import { STYLES, styleVars } from '../../src/core/styles';
import type { LmcConfig, StyleName } from '../../src/types';

const VARS = [
  '--lmc-accent',
  '--lmc-bg',
  '--lmc-surface',
  '--lmc-text',
  '--lmc-text-muted',
  '--lmc-ok',
  '--lmc-warning',
  '--lmc-alert',
  '--lmc-radius',
  '--lmc-glow',
];
const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };

describe('styleVars', () => {
  it('puts config colours on --lmc-* and style defaults on --lmc-*-default', () => {
    const vars = styleVars(
      { ...base, style: 'neon', colors: { accent: '#ff00aa', radius: 4 } },
      true,
    );
    expect(vars['--lmc-accent']).toBe('#ff00aa');
    expect(vars['--lmc-radius']).toBe('4px');
    expect(vars['--lmc-bg-default']).toBe(STYLES.neon.dark['--lmc-bg']);
  });

  it('leaves --lmc-* unset without config colours so a theme can apply', () => {
    const vars = styleVars({ ...base, style: 'neon' }, false);
    expect(vars['--lmc-accent']).toBeUndefined();
    expect(vars['--lmc-accent-default']).toBe(STYLES.neon.light['--lmc-accent']);
  });

  it('maps glow:false to none and glow:true to nothing', () => {
    expect(styleVars({ ...base, colors: { glow: false } }, false)['--lmc-glow']).toBe('none');
    expect(styleVars({ ...base, colors: { glow: true } }, false)['--lmc-glow']).toBeUndefined();
  });

  it('maps colour keys to their css var names', () => {
    const vars = styleVars({ ...base, colors: { background: '#000', ok: '#0f0' } }, false);
    expect(vars['--lmc-bg']).toBe('#000');
    expect(vars['--lmc-ok']).toBe('#0f0');
  });

  it('falls back to clean for an unknown style', () => {
    const vars = styleVars({ ...base, style: 'bogus' as StyleName }, false);
    expect(vars['--lmc-accent-default']).toBe('var(--primary-color)');
  });
});

describe('STYLES', () => {
  it('defines all ten variables for light and dark in every style', () => {
    for (const style of Object.values(STYLES))
      for (const palette of [style.light, style.dark])
        for (const v of VARS) expect(palette[v], v).toBeTruthy();
  });

  it('clean maps to HA theme vars', () => {
    expect(STYLES.clean.light['--lmc-bg']).toBe('var(--card-background-color)');
  });

  it('only Ocean Drive paints a sky, and an own background replaces it', () => {
    const cfg: LmcConfig = { ...base, style: 'ocean-drive' };
    const night = styleVars(cfg, true);
    const day = styleVars(cfg, false);
    expect(night['--lmc-sky-default']).toContain('gradient');
    expect(night['--lmc-car-scene-default']).toMatch(/^url\("data:image\/svg\+xml,/);
    expect(day['--lmc-car-scene-default']).not.toBe(night['--lmc-car-scene-default']);
    expect(night['--lmc-car-shadow-default']).toBe('none');
    expect(day['--lmc-car-shadow-default']).toBe('none');
    expect(night['--lmc-sky']).toBeUndefined();
    expect(styleVars({ ...cfg, colors: { background: '#000' } }, true)['--lmc-sky']).toBe('none');
    expect(styleVars({ ...base, style: 'mate' }, true)['--lmc-sky-default']).toBeUndefined();
  });

  it('every style has the same corner radius as App, except Clean (from the theme) and Ocean Drive (as Biscayne)', () => {
    for (const [name, st] of Object.entries(STYLES))
      for (const pal of [st.light, st.dark])
        if (name === 'clean') expect(pal['--lmc-radius']).toContain('var(--ha-card-border-radius');
        else expect(pal['--lmc-radius']).toBe(name === 'ocean-drive' ? '14px' : '20px');
  });

  it('clean draws its panels as cards of the theme, and own colours still win', () => {
    const cfg: LmcConfig = { ...base, style: 'clean' };
    const vars = styleVars(cfg, true);
    expect(vars['--lmc-panel-fill-all-default']).toBe(
      'var(--lmc-surface, var(--ha-card-background, var(--card-background-color, #fff)))',
    );
    expect(vars['--lmc-panel-filter-default']).toContain('--ha-card-backdrop-filter');
    expect(vars['--lmc-frame-fill-default']).toBe('var(--lmc-bg, transparent)');
    expect(vars['--lmc-frame-pad-default']).toBe('0px');
    const own = styleVars({ ...cfg, colors: { background: '#000000' } }, true);
    expect(own['--lmc-bg']).toBe('#000000');
    expect(own['--lmc-frame-pad-default']).toBeUndefined();
    for (const style of ['mate', 'neon', 'app', 'ocean-drive'] as const)
      expect(styleVars({ ...base, style }, true)['--lmc-frame-fill-default']).toBeUndefined();
  });
});
