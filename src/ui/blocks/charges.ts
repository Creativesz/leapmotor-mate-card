import { css, html, nothing, svg, type TemplateResult } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { isStale, num, str, type VehicleEntities } from '../../core/resolve';
import type { LogicalKey } from '../../core/keys';
import type { Series } from '../../core/history';
import { detectCharges, type ChargeSession } from '../../core/charges';
import { t } from '../../core/i18n';
import { dateTimeText, fmt, hoursMinutes, moreInfo } from './format';
import { HistoryBlock, numOrDash, place, type Capacity } from './history-block';

const chevron = svg`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 4l4 4-4 4" fill="none"
  stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>`;

/** Panel 3: live charging and the last charging sessions. */
export class LmcCharges extends HistoryBlock<ChargeSession> {
  protected readonly keys: LogicalKey[] = ['charging', 'charge_power', 'battery', 'location'];
  protected readonly kind = 'charges' as const;

  protected count(config: LmcConfig | undefined) {
    return config?.charges_count ?? 3;
  }

  protected detect(series: Series, ents: VehicleEntities, capacity: Capacity) {
    return detectCharges(series, ents, { capacity });
  }

  protected renderTitle(hass: HomeAssistant, ents: VehicleEntities) {
    const target = ents.charging ?? ents.battery;
    return html`<div class="head">
      <h3 class="title">${t(hass, 'charges.title')}</h3>
      ${
        target
          ? html`<button class="all" @click=${() => moreInfo(this, target)}>
              ${t(hass, 'charges.all')}${chevron}
            </button>`
          : nothing
      }
    </div>`;
  }

  protected renderBefore(hass: HomeAssistant, ents: VehicleEntities) {
    // Stale data may no longer be charging, so the live view waits for fresh data.
    if (str(hass, ents.charging) !== 'on' || isStale(hass, ents)) return nothing;
    if (num(hass, ents.charge_power) === null) return nothing;
    const power = fmt(hass, ents.charge_power, 1);
    const min = num(hass, ents.charge_time_remaining);
    const limit = num(hass, ents.charge_limit);
    return html`<div class="live" role="status">
      <div class="label">${t(hass, 'status.charging')}</div>
      <p class="line">
        ${
          min
            ? t(hass, 'header.charging_eta', { power, time: hoursMinutes(hass, min) })
            : t(hass, 'header.charging', { power })
        }
      </p>
      ${
        limit !== null
          ? html`<p class="limit">
              ${t(hass, 'charges.limit', { limit: fmt(hass, ents.charge_limit, 0) })}
            </p>`
          : nothing
      }
    </div>`;
  }

  protected renderRow(
    hass: HomeAssistant,
    ents: VehicleEntities,
    r: ChargeSession,
    estimate: TemplateResult,
  ) {
    const kwh = r.kwhAdded ?? r.kwhFromSoc;
    return html`<div class="main">
        <span class="where">${place(hass, ents, r.place)}</span>
        <span class="fig">${kwh === null ? '' : '+'}${numOrDash(hass, kwh, 1)} kWh</span>
      </div>
      <div class="sub">
        <span class="when"
          >${dateTimeText(hass, r.start)}${
            r.ongoing ? html`<span class="ongoing">${t(hass, 'status.charging')}</span>` : nothing
          }</span
        >
        <span class="details">
          <span>${numOrDash(hass, r.socFrom, 0)} → ${numOrDash(hass, r.socTo, 0)} %</span>
          <span
            >${t(hass, 'charges.power', {
              avg: numOrDash(hass, r.avgKw, 1),
              peak: numOrDash(hass, r.peakKw, 1),
            })}</span
          >
          ${estimate}
        </span>
      </div>`;
  }

  static styles = [
    ...HistoryBlock.styles,
    css`
      .head {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
      }
      .all {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        min-height: 32px;
        font-size: 0.8125em;
        font-weight: 600;
        color: var(--lmc-c-accent);
      }
      .all svg {
        width: 14px;
        height: 14px;
      }
      /* The latest session leads; older ones stay compact. */
      li.row:first-child .fig {
        font-size: 1.375em;
        font-weight: 700;
        color: var(--lmc-c-ok);
      }
      .live {
        margin-bottom: 16px;
        padding: 12px 14px;
        border-radius: 10px;
        background: color-mix(in srgb, var(--lmc-c-ok) 12%, transparent);
      }
      .live .label {
        color: var(--lmc-c-ok);
      }
      .live p {
        margin: 4px 0 0;
      }
      .line {
        font-weight: 700;
        color: var(--lmc-c-ok);
      }
      .limit {
        font-size: 0.8125em;
        color: var(--lmc-c-muted);
      }
    `,
  ];
}

if (!customElements.get('lmc-charges')) customElements.define('lmc-charges', LmcCharges);
