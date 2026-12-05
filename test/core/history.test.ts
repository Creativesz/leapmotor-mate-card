import { describe, expect, it, vi } from 'vitest';
import { fetchHistory } from '../../src/core/history';
import type { HomeAssistant } from '../../src/types';

type Res = Record<string, unknown[]>;
type Hass = HomeAssistant & { callWS: ReturnType<typeof vi.fn> };

/** callWS answers each request with only the rows for the ids it asked for. */
const hassWith = (res: Res) =>
  ({
    callWS: vi.fn((msg: { entity_ids: string[] }) =>
      Promise.resolve(
        Object.fromEntries(Object.entries(res).filter(([id]) => msg.entity_ids.includes(id))),
      ),
    ),
  }) as unknown as Hass;

const start = new Date('2026-12-01T00:00:00Z');
const end = new Date('2026-12-04T00:00:00Z');
const msg = (entity_ids: string[]) => ({
  type: 'history/history_during_period',
  start_time: start.toISOString(),
  end_time: end.toISOString(),
  entity_ids,
  minimal_response: false,
  no_attributes: true,
  significant_changes_only: false,
});

describe('fetchHistory', () => {
  it('sends one request without attributes for all ids, falls back to lc', async () => {
    const hass = hassWith({
      'sensor.y': [{ s: '2', lu: 10.5 }],
      'device_tracker.z': [
        { s: 'home', lc: 20 },
        { s: 'x', lu: 30 },
      ],
    });
    const out = await fetchHistory(hass, ['sensor.y', 'device_tracker.z'], start, end);
    expect(hass.callWS).toHaveBeenCalledTimes(1);
    expect(hass.callWS).toHaveBeenCalledWith(msg(['sensor.y', 'device_tracker.z']));
    expect(out).toStrictEqual({
      'sensor.y': [{ t: 10500, v: '2' }],
      'device_tracker.z': [
        { t: 20000, v: 'home' },
        { t: 30000, v: 'x' },
      ],
    });
  });

  it('sends nothing for no ids', async () => {
    const hass = hassWith({});
    expect(await fetchHistory(hass, [], start, end)).toEqual({});
    expect(hass.callWS).not.toHaveBeenCalled();
  });
});
