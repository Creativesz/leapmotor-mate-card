import { describe, expect, it } from 'vitest';
import {
  parseMateTrips,
  shownConsumption,
  withShown,
  parseMateCharges,
} from '../../src/core/mate-trips';

const CSV = [
  'id,started_at,ended_at,distance_km,start_soc,end_soc,duration_min,efficiency_kwh_100km,energy_kwh,merged_into_id,note,start_place,end_place',
  '6,2026-12-05T13:26:00+00:00,2026-12-05T13:43:00+00:00,12.0,82.3,77.8,17.4,20.8,2.5,,,Thuis,Work',
  '7,2026-12-05T18:27:42+00:00,2026-12-05T18:47:11+00:00,11.0,77.8,73.3,19.5,23.6,2.6,,"a, ""quoted""\r\nnote",Work,Thuis',
  '8,2026-12-05T19:00:00+00:00,2026-12-05T19:02:00+00:00,0.0,,,2,,0.0,,,,',
  '9,2026-12-05T12:00:00+00:00,2026-12-05T12:10:00+00:00,3.0,90,89,10,,0.6,7,,,',
].join('\r\n');

describe("Mate's own trips", () => {
  it('reads the measured energy, newest first, skipping empty and merged trips', () => {
    const trips = parseMateTrips(CSV);
    expect(trips.map((t) => t.distanceKm)).toEqual([11, 12]);
    expect(trips[0]).toMatchObject({
      kwhUsed: 2.6,
      consumption: { value: 23.6, unit: 'kWh/100km' },
      from: 'Work',
      to: 'Thuis',
      measured: true,
      ongoing: false,
    });
    expect(trips[0].socUsed).toBeCloseTo(4.5);
  });

  it('anything that is not the export gives no trips', () => {
    expect(parseMateTrips('<!DOCTYPE html>')).toEqual([]);
  });

  it('shows the figure Mate shows, in any language', () => {
    const trip = parseMateTrips(CSV)[0];
    const en =
      '<b>2.60 kWh</b><div>22.6 kWh/100km</div><small>of which 0.11 kWh parked</small> whole trip 23.6 kWh/100km';
    const nl =
      '<b>2,60 kWh</b><div>22,6 kWh/100 km</div><small>waarvan 0,11 kWh geparkeerd</small> hele rit 23,6 kWh/100 km';
    const zh =
      '<b>2.60 kWh</b><div>22.6 kWh/100km</div><small>其中驻车 0.11 kWh</small> 全程 23.6 kWh/100km';
    for (const page of [en, nl, zh]) {
      expect(shownConsumption(page)).toBe(22.6);
      expect(withShown(trip, shownConsumption(page)).consumption!.value).toBe(22.6);
    }
  });

  it('keeps the whole-trip figure when the page has no usable one', () => {
    const trip = parseMateTrips(CSV)[0];
    expect(withShown(trip, shownConsumption('<p>nothing here</p>'))).toBe(trip);
    expect(withShown(trip, 99)).toBe(trip);
  });
});

describe('parseMateCharges', () => {
  const csv = [
    'id,started_at,ended_at,energy_added_kwh,duration_min,max_power_kw,start_soc,end_soc,charge_type,manual_entry,place',
    '1,2026-12-05T18:00:00+01:00,2026-12-05T20:00:00+01:00,14,120,11,40,60,AC,0,"Thuis, oprit"',
    '2,2026-12-06T12:00:00+01:00,2026-12-06T12:00:00+01:00,30.5,,,,,DC,1,',
  ].join('\n');

  it('reads measured and hand-typed charges, newest first', () => {
    const [manual, home] = parseMateCharges(csv);
    expect(manual).toMatchObject({
      kwhAdded: 30.5,
      socFrom: null,
      avgKw: null,
      peakKw: null,
      place: 'DC',
      measured: true,
    });
    expect(home).toMatchObject({
      kwhAdded: 14,
      avgKw: 7,
      peakKw: 11,
      socFrom: 40,
      socTo: 60,
      place: 'Thuis, oprit',
    });
  });

  it('is empty for an empty export', () => {
    expect(parseMateCharges('')).toEqual([]);
  });
});
