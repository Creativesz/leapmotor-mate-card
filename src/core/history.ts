import type { HomeAssistant } from '../types';

export type Series = Record<string, { t: number; v: string }[]>;

type CompactRow = { s: string; lu?: number; lc?: number };

export async function fetchHistory(
  hass: HomeAssistant,
  entityIds: string[],
  start: Date,
  end: Date,
): Promise<Series> {
  if (!entityIds.length) return {};
  // Detection reads states only; attributes (tracker coordinates) would bloat days of samples.
  const res = await hass.callWS<Record<string, CompactRow[]>>({
    type: 'history/history_during_period',
    start_time: start.toISOString(),
    end_time: end.toISOString(),
    entity_ids: entityIds,
    minimal_response: false,
    no_attributes: true,
    significant_changes_only: false,
  });
  return Object.fromEntries(
    Object.entries(res).map(([id, rows]) => [
      id,
      rows.map((r) => ({ t: (r.lu ?? r.lc ?? 0) * 1000, v: r.s })),
    ]),
  );
}
