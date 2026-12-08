import { LitElement, css, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, str, type VehicleEntities } from '../../core/resolve';
import { t } from '../../core/i18n';
import { DASH, blockStyles, fmt, moreInfo, numText, reading, statusKey } from './format';
import { convert } from '../../core/units';

const unitOf = (hass: HomeAssistant, id: string | undefined) => {
  const u = id ? hass.states[id]?.attributes.unit_of_measurement : undefined;
  return typeof u === 'string' ? u : '';
};

/** Big number with its unit, split so the unit can be set smaller. */
function figure(hass: HomeAssistant, id: string | undefined) {
  const r = reading(hass, id, 0);
  if (!r) return html`<span class="n">${DASH}</span>`;
  return html`<span class="n">${r.text}</span>${
      r.unit ? html`<span class="u">${r.unit}</span>` : nothing
    }`;
}

/** Range the car would show at 100 %: range / battery × 100. Too noisy below 5 %. */
export function rangeAtFull(range: number | null, battery: number | null): number | null {
  if (range === null || battery === null || battery < 5) return null;
  return Math.round((range / battery) * 100);
}

/** Panel 1 top: battery and range, the gauge, and the state / speed / gear tiles. */
export class LmcHeader extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;

  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const battery = num(hass, ents.battery);
    const charging = str(hass, ents.charging) === 'on';
    const pct = battery === null ? 0 : Math.min(100, Math.max(0, battery));
    const limit = num(hass, ents.charge_limit);
    const status = statusKey(hass, ents);
    const full = rangeAtFull(num(hass, ents.range), battery);
    const level = charging
      ? 'charging'
      : battery === null
        ? ''
        : pct < 10
          ? 'alert'
          : pct < 20
            ? 'low'
            : '';
    return html`<div class="block ${level} ${this.config?.animations ? 'anim' : ''}">
      <div class="hero">
        <div>
          <div class="label">${t(hass, 'tile.battery')}</div>
          <button
            class="battery"
            @click=${() => ents.battery && moreInfo(this, ents.battery)}
            aria-label="${t(hass, 'tile.battery')}: ${battery === null ? DASH : `${Math.round(battery)}%`}"
          >
            ${
              battery === null
                ? html`<span class="n">${DASH}</span>`
                : html`<span class="n">${numText(hass, Math.round(battery), 0)}</span
                    ><span class="u">%</span>`
            }
          </button>
        </div>
        ${
          ents.range
            ? html`<div class="end">
                <div class="label">${t(hass, 'tile.range')}</div>
                <button
                  class="range"
                  @click=${() => moreInfo(this, ents.range!)}
                  aria-label="${t(hass, 'tile.range')}: ${fmt(hass, ents.range, 0)}"
                >
                  ${figure(hass, ents.range)}
                </button>
                ${
                  full === null
                    ? nothing
                    : html`<div class="full">
                        ${t(hass, 'header.at_full')}
                        <b>${numText(hass, convert(hass, full, unitOf(hass, ents.range))[0], 0)}</b>
                        ${convert(hass, full, unitOf(hass, ents.range))[1]}
                      </div>`
                }
              </div>`
            : nothing
        }
      </div>
      <div class="gauge ${level}" aria-hidden="true">
        <div class="fill" style=${styleMap({ width: `${pct}%` })}></div>
        ${
          limit !== null && limit > 0 && limit < 100
            ? html`<div class="limit" style=${styleMap({ left: `${limit}%` })}></div>`
            : nothing
        }
      </div>
      <div class="tiles">
        <button class="tile" @click=${() => ents.state && moreInfo(this, ents.state)}>
          <span class="label">${t(hass, 'tile.state')}</span>
          <span class="v status ${status}">${t(hass, `status.${status}`)}</span>
        </button>
        ${
          ents.speed
            ? html`<button class="tile speed" @click=${() => moreInfo(this, ents.speed!)}>
                <span class="label">${t(hass, 'tile.speed')}</span>
                <span class="v">${figure(hass, ents.speed)}</span>
              </button>`
            : nothing
        }
        ${
          ents.gear
            ? html`<button class="tile gear" @click=${() => moreInfo(this, ents.gear!)}>
                <span class="label">${t(hass, 'tile.gear')}</span>
                <span class="v">${str(hass, ents.gear) ?? DASH}</span>
              </button>`
            : nothing
        }
      </div>
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      :host {
        container-type: inline-size;
      }
      .block {
        --level: var(--lmc-c-ok);
      }
      .low {
        --level: var(--lmc-c-warning);
      }
      .alert {
        --level: var(--lmc-c-alert);
      }
      .hero {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 16px;
      }
      .end {
        text-align: right;
      }
      .battery,
      .range {
        display: block;
        margin-top: 4px;
        line-height: 1;
        white-space: nowrap;
      }
      .n {
        font-size: 2.25em;
        font-weight: 700;
        letter-spacing: -0.02em;
      }
      /* Tap for the history graph. */
      .range {
        margin-left: auto;
      }
      .battery {
        color: var(--level);
      }
      .battery .n {
        font-size: 3em;
      }
      .u {
        margin-left: 2px;
        font-size: 1em;
        font-weight: 600;
      }
      .range .u {
        margin-left: 4px;
        color: var(--lmc-c-muted);
      }
      .full {
        margin-top: 6px;
        font-size: 0.75em;
        color: var(--lmc-c-muted);
      }
      .full b {
        color: var(--lmc-c-accent);
      }
      .gauge {
        position: relative;
        height: 10px;
        margin-top: 16px;
        border-radius: 5px;
        background: var(--lmc-surface-2);
      }
      .fill {
        position: relative;
        height: 100%;
        overflow: hidden;
        border-radius: inherit;
        background: var(--level);
        transition: width 0.6s ease;
      }
      .limit {
        position: absolute;
        top: -3px;
        width: 2px;
        height: 16px;
        margin-left: -1px;
        border-radius: 1px;
        background: var(--lmc-c-muted);
      }
      .tiles {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(0, 1fr));
        gap: 8px;
        margin-top: 16px;
      }
      .tile {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 4px;
        min-width: 0;
        padding: 10px 4px;
        border-radius: 10px;
        background: var(--lmc-surface-2);
        text-align: center;
      }
      .tile .v {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-weight: 700;
      }
      .tile .n {
        font-size: 1em;
        font-weight: 700;
        letter-spacing: 0;
      }
      .tile .u {
        margin-left: 3px;
        font-size: 0.75em;
        font-weight: 500;
        color: var(--lmc-c-muted);
      }
      .status {
        color: var(--lmc-c-ok);
      }
      .status.driving {
        color: var(--lmc-c-accent);
      }
      @container (max-width: 299px) {
        .tile {
          padding: 10px 2px;
        }
        .tile .v {
          font-size: 0.875em;
        }
        .tile .label {
          letter-spacing: 0.02em;
        }
      }
      @media (prefers-reduced-motion: no-preference) {
        .anim.charging .fill::after {
          content: '';
          position: absolute;
          inset: 0;
          background: linear-gradient(90deg, transparent, rgb(255 255 255 / 0.35), transparent);
          transform: translateX(-100%);
          animation: sheen 2.4s ease-in-out infinite;
        }
      }
      @media (prefers-reduced-motion: reduce) {
        .fill {
          transition: none;
        }
      }
      @keyframes sheen {
        to {
          transform: translateX(100%);
        }
      }
    `,
  ];
}

if (!customElements.get('lmc-header')) customElements.define('lmc-header', LmcHeader);
