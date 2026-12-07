import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import type { VehicleEntities } from '../../core/resolve';
import { fetchMateCharges, fetchMateTrips } from '../../core/mate-trips';
import { monthSummary, type MonthSummary } from '../../core/month';
import { convert, efficiency } from '../../core/units';
import { t } from '../../core/i18n';
import { DASH, blockStyles, money, numText } from './format';

const REFETCH_MS = 5 * 60_000;

/** This month beside the previous one, from the Mate add-on; hidden when Mate cannot be reached. */
export class LmcMonth extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _months: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _months?: MonthSummary[];
  private _fetchedAt = 0;

  updated() {
    this.toggleAttribute('hidden', !this._months);
    if (!this.hass || Date.now() - this._fetchedAt < REFETCH_MS) return;
    this._fetchedAt = Date.now();
    void this._fetch(this.hass);
  }

  private async _fetch(hass: HomeAssistant) {
    const [trips, charges] = await Promise.all([fetchMateTrips(hass, 0), fetchMateCharges(hass)]);
    if (!trips || !charges) return;
    const now = new Date();
    this._months = [0, 1].map((back) => monthSummary(trips, charges, now, back));
  }

  private _cells(hass: HomeAssistant, m: MonthSummary): string[] {
    const [distance, unit] = convert(hass, m.km ?? 0, 'km');
    const use = m.per100 === null ? null : efficiency(hass, { value: m.per100, unit: 'kWh/100km' });
    return [
      m.km === null ? DASH : `${numText(hass, distance, 0)} ${unit}`,
      m.kwhCharged === null ? DASH : `${numText(hass, m.kwhCharged, 1)} kWh`,
      m.cost === null ? DASH : money(hass, m.cost),
      use ? `${numText(hass, use.value, 1)} ${use.unit}` : DASH,
    ];
  }

  render() {
    const hass = this.hass;
    if (!hass || !this._months) return nothing;
    const now = new Date();
    const name = new Intl.DateTimeFormat(hass.locale?.language ?? hass.language, {
      month: 'long',
    });
    const columns = this._months.map((m) => this._cells(hass, m));
    return html`<div class="block">
      <h3 class="title">${t(hass, 'month.title')}</h3>
      <table>
        <thead>
          <tr>
            <td></td>
            ${[0, 1].map(
              (back) =>
                html`<th scope="col">
                  ${name.format(new Date(now.getFullYear(), now.getMonth() - back, 1))}
                </th>`,
            )}
          </tr>
        </thead>
        <tbody>
          ${['distance', 'charged', 'cost', 'consumption'].map(
            (key, row) =>
              html`<tr>
                <th scope="row">${t(hass, `month.${key}`)}</th>
                ${columns.map((c) => html`<td>${c[row]}</td>`)}
              </tr>`,
          )}
        </tbody>
      </table>
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      :host([hidden]) {
        display: none;
      }
      table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.875em;
      }
      th,
      td {
        padding: 4px 0 4px 8px;
        text-align: right;
        font-weight: 600;
      }
      thead th,
      tbody th {
        font-weight: 400;
        color: var(--lmc-c-muted);
      }
      tbody th {
        padding-left: 0;
        text-align: left;
      }
      td + td {
        color: var(--lmc-c-muted);
        font-weight: 400;
      }
    `,
  ];
}

if (!customElements.get('lmc-month')) customElements.define('lmc-month', LmcMonth);
