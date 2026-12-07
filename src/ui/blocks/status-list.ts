import { LitElement, css, html, nothing, svg, type TemplateResult } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { isStale, num, str, type VehicleEntities } from '../../core/resolve';
import { t } from '../../core/i18n';
import { toBar } from '../../core/units';
import { DASH, blockStyles, fmt, moreInfo, reading } from './format';

const CORNERS = ['fl', 'fr', 'rl', 'rr'] as const;

function relativeTime(hass: HomeAssistant, iso: string | null): string {
  const ms = iso ? Date.parse(iso) : NaN;
  if (!Number.isFinite(ms)) return DASH;
  const s = (ms - Date.now()) / 1000;
  const rtf = new Intl.RelativeTimeFormat(hass.locale?.language ?? hass.language, {
    numeric: 'auto',
  });
  // Truncated, so 90 minutes reads "1 hour ago", never an hour the data has not reached yet.
  const abs = Math.abs(s);
  if (abs < 60) return rtf.format(Math.trunc(s), 'second');
  if (abs < 3600) return rtf.format(Math.trunc(s / 60), 'minute');
  if (abs < 86400) return rtf.format(Math.trunc(s / 3600), 'hour');
  return rtf.format(Math.trunc(s / 86400), 'day');
}

/** When the car itself last reported: data_timestamp, else Mate's last poll. */
function dataTime(hass: HomeAssistant, ents: VehicleEntities): string | null {
  const ts = str(hass, ents.data_timestamp);
  return ts && Number.isFinite(Date.parse(ts)) ? ts : str(hass, ents.last_seen);
}

/** Temperatures: whole degrees without a decimal, otherwise one. */
function temp(hass: HomeAssistant, id: string): string {
  const n = num(hass, id);
  return fmt(hass, id, n !== null && Number.isInteger(n) ? 0 : 1);
}

const icon = (d: string) =>
  svg`<svg viewBox="0 0 16 16" aria-hidden="true"><path d=${d} fill="none" stroke="currentColor"
    stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
const LOCK = 'M4 7.5h8v6H4zM5.5 7.5V5a2.5 2.5 0 0 1 5 0v2.5';
const SIGNAL = 'M3 13v-2M6.5 13V9M10 13V6M13.5 13V3';
const WARN = 'M8 1.5 15 14H1zM8 6v3.5M8 11.5v.5';
const CHEVRON = 'M6 4l4 4-4 4';

interface Row {
  cls: string;
  label: string;
  icon?: string;
  text: string;
  value: string | TemplateResult;
  id: string;
  /** Half-width: two of these share one line. */
  half?: boolean;
  tone?: 'ok' | 'warning' | 'muted';
  title?: string;
}

/** Panel 1 list: odometer, temperatures, tyres, security, readiness and data freshness. */
export class LmcStatus extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _tyresOpen: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _tyresOpen = false;

  private _tyreWarn(hass: HomeAssistant, id: string): boolean {
    const [lo, hi] = this.config?.tyre_range ?? [2.2, 2.9];
    const raw = num(hass, id);
    const n = raw === null ? null : toBar(raw, hass.states[id].attributes.unit_of_measurement);
    return n !== null && (n < lo || n > hi);
  }

  /** [rows above the tyre line, rows below it]. */
  private _rows(hass: HomeAssistant, ents: VehicleEntities): [Row[], Row[]] {
    const top: Row[] = [];
    const rows: Row[] = [];
    const plain = (cls: string, key: string, id: string | undefined, digits?: number) => {
      if (!id) return;
      const text = digits === undefined ? temp(hass, id) : fmt(hass, id, digits);
      top.push({ cls, label: t(hass, key), text, value: text, id, half: digits === undefined });
    };
    plain('odometer', 'list.odometer', ents.odometer, 0);
    plain('inside', 'tile.inside', ents.inside_temp);
    plain('outside', 'tile.outside', ents.outside_temp);
    plain('ac', 'list.ac_target', ents.ac_target ?? ents.ac_target_temperature);
    plain('battery-temp', 'list.battery_temp', ents.battery_temp);

    const lock = ents.door_lock;
    if (lock) {
      const s = str(hass, lock);
      const text = s === 'locked' || s === 'unlocked' ? t(hass, `state.${s}`) : DASH;
      rows.push({
        cls: 'security',
        label: t(hass, 'list.security'),
        icon: LOCK,
        text,
        value: text,
        id: lock,
        tone: s === 'locked' ? 'ok' : s === 'unlocked' ? 'warning' : undefined,
      });
    }
    if (ents.ready) {
      const s = str(hass, ents.ready);
      const text =
        s === 'on' ? t(hass, 'state.ready') : s === 'off' ? t(hass, 'state.not_ready') : DASH;
      rows.push({
        cls: 'ready',
        label: t(hass, 'list.ready'),
        text,
        value: text,
        id: ents.ready,
        tone: s === 'on' ? 'ok' : 'muted',
      });
    }
    const seen = ents.data_timestamp ?? ents.last_seen;
    if (seen) {
      const text = relativeTime(hass, dataTime(hass, ents));
      const stale = isStale(hass, ents);
      rows.push({
        cls: `seen ${stale ? 'stale' : ''}`,
        label: t(hass, 'list.last_seen'),
        text: stale ? `${text}. ${t(hass, 'header.stale')}` : text,
        value: stale ? html`${icon(WARN)}${text}` : text,
        id: seen,
        tone: stale ? 'warning' : undefined,
        title: stale ? t(hass, 'header.stale') : undefined,
      });
    }
    if (ents.data_link) {
      const s = str(hass, ents.data_link);
      const known = s === 'fresh' || s === 'no_new_data';
      const text = s === null ? DASH : known ? t(hass, `link.${s}`) : s.replace(/_/g, ' ');
      rows.push({
        cls: 'link',
        label: t(hass, 'list.link'),
        icon: SIGNAL,
        text,
        value: html`<span class="dot"></span>${text}`,
        id: ents.data_link,
        tone: s === 'fresh' ? 'ok' : 'warning',
      });
    }
    return [top, rows];
  }

  private _tyres(hass: HomeAssistant, ents: VehicleEntities) {
    const ids = CORNERS.map((c) => [c, ents[`tyre_${c}`]] as const).filter(([, id]) => id);
    if (!ids.length) return nothing;
    const warn = ids.some(([, id]) => this._tyreWarn(hass, id!));
    const state = t(hass, warn ? 'state.check' : 'state.normal');
    return html`<button
        class="row tyres ${warn ? 'warning' : 'ok'}"
        aria-expanded=${this._tyresOpen ? 'true' : 'false'}
        aria-label="${t(hass, 'list.tyres')}: ${state}"
        @click=${() => (this._tyresOpen = !this._tyresOpen)}
      >
        <span class="k">${t(hass, 'list.tyres')}</span
        ><span class="v">${state}${icon(CHEVRON)}</span>
      </button>
      ${
        this._tyresOpen
          ? html`<div class="tyre-grid">
              ${ids.map(([c, id]) => {
                const out = this._tyreWarn(hass, id!);
                const label = `${t(hass, `tyre.${c}`)}: ${fmt(hass, id, 2)}${out ? `, ${t(hass, 'tyre.out_of_range')}` : ''}`;
                return html`<button
                  class="tyre ${c} ${out ? 'warning' : ''}"
                  aria-label=${label}
                  title=${label}
                  @click=${() => moreInfo(this, id!)}
                >
                  <span class="label">${t(hass, `tyre.${c}_short`)}</span>
                  <span class="tv">${reading(hass, id, 2)?.text ?? DASH}</span>
                </button>`;
              })}
            </div>`
          : nothing
      }`;
  }

  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const [top, rows] = this._rows(hass, ents);
    const row = (r: Row) =>
      html`<button
        class="row ${r.cls} ${r.half ? 'half' : ''} ${r.tone ?? ''}"
        aria-label="${r.label}: ${r.text}"
        title=${r.title ?? nothing}
        @click=${() => moreInfo(this, r.id)}
      >
        <span class="k">${r.icon ? icon(r.icon) : nothing}${r.label}</span
        ><span class="v">${r.value}</span>
      </button>`;
    return html`<div class="block list">
      ${top.map(row)} ${this._tyres(hass, ents)} ${rows.map(row)}
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      :host {
        container-type: inline-size;
      }
      .list {
        display: grid;
        grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
        column-gap: 20px;
      }
      .row {
        grid-column: 1 / -1;
        display: flex;
        min-height: 36px;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        min-width: 0;
        text-align: left;
        font-size: 0.875em;
      }
      .row.half {
        grid-column: auto;
      }
      .k {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        color: var(--lmc-c-muted);
      }
      .v {
        display: inline-flex;
        align-items: center;
        gap: 4px;
        flex: none;
        font-weight: 700;
        white-space: nowrap;
      }
      svg {
        width: 14px;
        height: 14px;
        flex: none;
      }
      .ok .v {
        color: var(--lmc-c-ok);
      }
      .warning .v {
        color: var(--lmc-c-warning);
      }
      .muted .v {
        color: var(--lmc-c-muted);
        font-weight: 500;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: currentColor;
      }
      .tyres[aria-expanded='true'] .v svg {
        transform: rotate(90deg);
      }
      .tyre-grid {
        grid-column: 1 / -1;
        display: grid;
        grid-template-columns: repeat(4, minmax(0, 1fr));
        gap: 6px;
        margin: 2px 0 6px;
      }
      .tyre {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 2px;
        min-height: 48px;
        justify-content: center;
        border-radius: 10px;
        background: var(--lmc-surface-2);
      }
      .tv {
        font-weight: 700;
      }
      .tyre.warning .tv {
        color: var(--lmc-c-warning);
        text-decoration: underline wavy;
        text-underline-offset: 3px;
      }
      @container (max-width: 279px) {
        .row.half {
          grid-column: 1 / -1;
        }
      }
    `,
  ];
}

if (!customElements.get('lmc-status')) customElements.define('lmc-status', LmcStatus);
