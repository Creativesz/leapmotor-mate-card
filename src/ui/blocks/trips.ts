import { html, nothing, type TemplateResult } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import type { VehicleEntities } from '../../core/resolve';
import type { LogicalKey } from '../../core/keys';
import type { Series } from '../../core/history';
import { detectTrips, type Trip } from '../../core/trips';
import { fetchMateTrips } from '../../core/mate-trips';
import { t } from '../../core/i18n';
import { MILES_PER_KM, convert, efficiency } from '../../core/units';
import { DASH, dateTimeText, numText } from './format';
import { HistoryBlock, durationText, place, type Capacity } from './history-block';

export class LmcTrips extends HistoryBlock<Trip> {
  protected readonly keys: LogicalKey[] = ['gear', 'speed', 'odometer', 'battery', 'location'];
  protected readonly kind = 'trips' as const;

  protected count(config: LmcConfig | undefined) {
    return config?.trips_count ?? 5;
  }

  protected detect(series: Series, ents: VehicleEntities, capacity: Capacity) {
    const trips = detectTrips(series, ents, { capacity });
    // The history is in the odometer's own unit; trips are kept in km.
    const id = ents.odometer;
    if (!id || this.hass?.states[id]?.attributes.unit_of_measurement !== 'mi') return trips;
    return trips.map((r) => ({
      ...r,
      distanceKm: r.distanceKm / MILES_PER_KM,
      consumption: r.consumption && {
        ...r.consumption,
        value: r.consumption.value * MILES_PER_KM,
      },
    }));
  }

  protected external(hass: HomeAssistant) {
    return fetchMateTrips(hass, this.count(this.config));
  }

  protected recap(hass: HomeAssistant, r: Trip): [string, string | null][] {
    const [distance, unit] = convert(hass, r.distanceKm, 'km');
    const [speed] = convert(
      hass,
      r.durationMin > 0 ? r.distanceKm / (r.durationMin / 60) : 0,
      'km',
    );
    const c = r.consumption && efficiency(hass, r.consumption);
    return [
      ['start', dateTimeText(hass, r.start)],
      ['end', r.ongoing ? null : dateTimeText(hass, r.end)],
      ['duration', durationText(hass, r.durationMin)],
      ['distance', `${numText(hass, distance, 1)} ${unit}`],
      ['speed', r.durationMin > 0 ? `${numText(hass, speed, 0)} ${unit}/h` : null],
      ['energy', r.kwhUsed === null ? null : `${numText(hass, r.kwhUsed, 1)} kWh`],
      ['consumption', c ? `${numText(hass, c.value, 1)} ${c.unit}` : null],
      ['battery', r.socUsed === null ? null : `−${numText(hass, r.socUsed, 0)} %`],
    ];
  }

  protected renderRow(
    hass: HomeAssistant,
    ents: VehicleEntities,
    r: Trip,
    estimate: TemplateResult,
  ) {
    const [distance, unit] = convert(hass, r.distanceKm, 'km');
    const c = r.consumption && efficiency(hass, r.consumption);
    return html`<div class="main">
        <span class="where">${place(hass, ents, r.from)} → ${place(hass, ents, r.to)}</span>
        <span class="fig">${numText(hass, distance, 1)} ${unit}</span>
      </div>
      <div class="sub">
        <span class="when"
          >${dateTimeText(hass, r.start)}${
            r.ongoing ? html`<span class="ongoing">${t(hass, 'status.driving')}</span>` : nothing
          }</span
        >
        <span class="details">
          <span>${durationText(hass, r.durationMin)}</span>
          <span>${c ? `${numText(hass, c.value, 1)} ${c.unit}` : DASH}</span>
          ${r.measured ? nothing : estimate}
        </span>
      </div>`;
  }
}

if (!customElements.get('lmc-trips')) customElements.define('lmc-trips', LmcTrips);
