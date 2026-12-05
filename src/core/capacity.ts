import type { LmcConfig } from '../types';

export interface ModelInfo {
  id: string;
  label: string;
  kwh: number;
  usable: boolean;
  source: string;
}

const NL = 'https://www.leapmotor.net/nl-nl/modellen/';
const C10_PRICES =
  'https://www.leapmotor.net/docs/lpmiwebsitenlnllibraries/prijslijsten/my27/leapmotor-c10-prijslijst_2026.pdf';

// Official pages give "Batterijcapaciteit" without saying gross or net, so every figure is
// treated as nominal (usable: false) and capacityFor marks it an estimate.
export const MODELS: ModelInfo[] = [
  { id: 'b03x-40', label: 'B03X — 39.8 kWh', kwh: 39.8, usable: false, source: `${NL}b03x` },
  { id: 'b03x-53', label: 'B03X — 53.0 kWh', kwh: 53.0, usable: false, source: `${NL}b03x` },
  { id: 'b05-56', label: 'B05 — 56.2 kWh', kwh: 56.2, usable: false, source: `${NL}b05` },
  { id: 'b05-67', label: 'B05 — 67.1 kWh', kwh: 67.1, usable: false, source: `${NL}b05` },
  { id: 'b10-56', label: 'B10 — 56.2 kWh', kwh: 56.2, usable: false, source: `${NL}b10` },
  { id: 'b10-67', label: 'B10 — 67.1 kWh', kwh: 67.1, usable: false, source: `${NL}b10` },
  {
    id: 'b10-reev-19',
    label: 'B10 REEV — 18.8 kWh',
    kwh: 18.8,
    usable: false,
    source: `${NL}b10-hybrid`,
  },
  { id: 'c10-70', label: 'C10 — 69.9 kWh', kwh: 69.9, usable: false, source: C10_PRICES },
  { id: 'c10-82', label: 'C10 — 81.9 kWh', kwh: 81.9, usable: false, source: C10_PRICES },
  { id: 'c10-reev-28', label: 'C10 REEV — 28.4 kWh', kwh: 28.4, usable: false, source: C10_PRICES },
  { id: 't03-37', label: 'T03 — 37.3 kWh', kwh: 37.3, usable: false, source: `${NL}t03` },
];

export function capacityFor(config: LmcConfig): { kwh: number; estimate: boolean } | null {
  if (config.vehicle_model === 'custom') {
    return config.capacity_kwh && config.capacity_kwh > 0
      ? { kwh: config.capacity_kwh, estimate: true }
      : null;
  }
  const m = MODELS.find((x) => x.id === config.vehicle_model);
  return m ? { kwh: m.kwh, estimate: !m.usable } : null;
}

/** Model family of a MODELS id (`b05-67` → `b05`, `b10-reev-19` → `b10-reev`). */
export const familyOf = (id: string) => id.replace(/-\d+$/, '');

/** Families in MODELS order, each with its label and its battery variants. */
export const FAMILIES = [...new Set(MODELS.map((m) => familyOf(m.id)))].map((id) => {
  const variants = MODELS.filter((m) => familyOf(m.id) === id);
  return { id, label: variants[0].label.split(' — ')[0], variants };
});
