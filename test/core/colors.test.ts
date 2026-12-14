import { describe, expect, it } from 'vitest';
import { carPhoto } from '../../src/core/photos';
import {
  CAR_COLORS,
  COLOR_SOURCES,
  carColorHex,
  colorsFor,
  modelFamily,
} from '../../src/core/colors';
import { MODELS } from '../../src/core/capacity';

const families = new Set(MODELS.map((m) => modelFamily(m.id)));

describe('car colours', () => {
  it('only lists models from MODELS, each with an official source', () => {
    for (const c of CAR_COLORS) {
      expect(c.models.length).toBeGreaterThan(0);
      for (const m of c.models) {
        expect(families).toContain(m);
        expect(COLOR_SOURCES[m]).toMatch(/^https:\/\/www\.leapmotor\.net\//);
      }
    }
  });

  it('every colour has a unique id and a valid hex', () => {
    expect(new Set(CAR_COLORS.map((c) => c.id)).size).toBe(CAR_COLORS.length);
    for (const c of CAR_COLORS) expect(c.hex).toMatch(/^#[0-9a-f]{6}$/);
  });

  it('gives the colours of the selected model, all colours otherwise', () => {
    const b05 = colorsFor('b05-67').map((c) => c.name);
    expect(b05).toEqual(
      expect.arrayContaining(['Lightning Yellow', 'Starry Night Blue', 'Windy Grey']),
    );
    expect(b05).toHaveLength(5);
    expect(b05).not.toContain('Sunstone Orange');
    expect(colorsFor('b10-reev-19').map((c) => c.id)).toContain('dawn-purple');
    expect(colorsFor('custom')).toEqual(CAR_COLORS);
    expect(colorsFor(undefined)).toEqual(CAR_COLORS);
  });

  it('resolves car_color ids and custom hex values', () => {
    expect(carColorHex({ car_color: 'galaxy-silver' })).toBe('#b8bcc0');
    expect(carColorHex({ car_color: '#123abc' })).toBe('#123abc');
    expect(carColorHex({ car_color: 'red' })).toBeUndefined();
    expect(carColorHex({})).toBeUndefined();
  });
});

describe('carPhoto', () => {
  it('links the side view of the model and paint on leapmotor.net, or nothing', () => {
    const url = carPhoto({ vehicle_model: 'b05-67', car_color: 'lightning-yellow' })!;
    expect(url).toMatch(/^https:\/\/www\.leapmotor\.net\/_next\/image\?url=https%3A.*&w=750&q=90$/);
    expect(carPhoto({ vehicle_model: 'b05-67', car_color: '#ff0000' })).toBeUndefined();
    expect(carPhoto({ car_color: 'lightning-yellow' })).toBeUndefined();
  });
});
