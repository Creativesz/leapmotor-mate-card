import { describe, expect, it } from 'vitest';
import { MODELS, capacityFor, familyOf } from '../../src/core/capacity';
import type { LmcConfig } from '../../src/types';

const cfg = (c: Partial<LmcConfig>): LmcConfig => ({ type: 'custom:leapmotor-mate-card', ...c });

describe('MODELS', () => {
  it('has the B05 67.1 kWh entry', () => {
    expect(MODELS.find((m) => m.id === 'b05-67')?.kwh).toBe(67.1);
  });

  it('every entry has a positive kWh and an https source', () => {
    for (const m of MODELS) {
      expect(m.kwh).toBeGreaterThan(0);
      expect(m.source.startsWith('https://')).toBe(true);
    }
  });

  it('names the version and battery; a version id keeps its family', () => {
    expect(MODELS.find((m) => m.id === 'b05-67-design')?.label).toBe(
      'B05 — Design ProMax — 67.1 kWh',
    );
    expect(familyOf('b05-67-design')).toBe('b05');
    expect(familyOf('b10-reev-19-design')).toBe('b10-reev');
  });

  it('has unique ids', () => {
    expect(new Set(MODELS.map((m) => m.id)).size).toBe(MODELS.length);
  });
});

describe('capacityFor', () => {
  it('uses capacity_kwh for a custom model', () => {
    expect(capacityFor(cfg({ vehicle_model: 'custom', capacity_kwh: 50 }))).toEqual({
      kwh: 50,
      estimate: true,
    });
  });

  it('returns null without a model', () => {
    expect(capacityFor(cfg({}))).toBeNull();
  });

  it('marks gross figures as estimates', () => {
    const m = MODELS[0]!;
    expect(capacityFor(cfg({ vehicle_model: m.id }))).toEqual({ kwh: m.kwh, estimate: !m.usable });
  });
});
