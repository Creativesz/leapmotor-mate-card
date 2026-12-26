import { LitElement, css, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import type { HomeAssistant, LmcConfig } from '../types';
import { isStale, num, resolveVehicle, str } from '../core/resolve';
import { DEFAULT_STYLE, STYLE_OPTIONS, styleVars } from '../core/styles';
import { LANGUAGES, t } from '../core/i18n';
import { convert, withOptions } from '../core/units';
import { DASH, carName, moreInfo, numText, statusKey } from './blocks/format';
import { cardSurface } from './card';
import { onConfirm } from './confirm-dialog';

export type MiniConfig = Pick<LmcConfig, 'device' | 'name' | 'language' | 'style' | 'colors'> & {
  type: 'custom:leapmotor-mate-mini-card';
};

/**
 * One row for a phone's home screen: battery with a bar, range, status, and the lock button.
 * Tap the battery for its history; the lock button works as on the full card.
 */
export class LeapmotorMateMiniCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: MiniConfig;

  static getStubConfig(): Partial<MiniConfig> {
    return { type: 'custom:leapmotor-mate-mini-card' };
  }

  /** A plain form is enough here, so Home Assistant draws the editor. */
  static getConfigForm() {
    return {
      computeLabel: (f: { name: string }) =>
        ({ device: 'Car', name: 'Name', style: 'Style', language: 'Language', units: 'Units' })[
          f.name
        ],
      schema: [
        {
          name: 'units',
          selector: {
            select: {
              mode: 'dropdown',
              options: [
                { value: 'metric', label: 'Metric (km, °C, bar)' },
                { value: 'imperial', label: 'Imperial (mi, °F, psi)' },
              ],
            },
          },
        },
        {
          name: 'device',
          selector: { device: { filter: { manufacturer: 'Leapmotor', model: 'Vehicle' } } },
        },
        { name: 'name', selector: { text: {} } },
        {
          name: 'style',
          selector: {
            select: {
              mode: 'dropdown',
              options: STYLE_OPTIONS,
            },
          },
        },
        {
          name: 'language',
          selector: {
            select: {
              mode: 'dropdown',
              options: Object.entries(LANGUAGES).map(([value, l]) => ({ value, label: l.name })),
            },
          },
        },
      ],
    };
  }

  setConfig(config: MiniConfig): void {
    if (config?.type !== 'custom:leapmotor-mate-mini-card')
      throw new Error('Invalid configuration');
    this._config = config;
  }

  getCardSize(): number {
    return 2;
  }

  getGridOptions() {
    return { columns: 6, min_columns: 4, rows: 2, min_rows: 2 };
  }

  render() {
    const config = this._config;
    if (!config) return html``;
    if (!this.hass) return html`<ha-card>${config.name ?? 'Leapmotor'}</ha-card>`;
    const hass = withOptions(this.hass, config);
    const full = { ...config, type: 'custom:leapmotor-mate-card' } as LmcConfig;
    const vars = styleMap(
      styleVars({ ...full, style: config.style ?? DEFAULT_STYLE }, hass.themes?.darkMode ?? false),
    );
    const res = resolveVehicle(hass, full);
    if (!res.ok) {
      const key = res.reason === 'multiple_devices' ? 'error.pick_device' : 'error.no_device';
      return html`<ha-card style=${vars}><div class="message">${t(hass, key)}</div></ha-card>`;
    }
    const ents = res.entities;
    const battery = num(hass, ents.battery);
    const pct = battery === null ? 0 : Math.min(100, Math.max(0, battery));
    const range = num(hass, ents.range);
    const charging = str(hass, ents.charging) === 'on';
    const level = charging ? 'charging' : battery !== null && pct < 20 ? 'low' : '';
    const stale = isStale(hass, ents);
    const status = t(hass, stale ? 'header.stale' : `status.${statusKey(hass, ents)}`);
    const rangeUnit = ents.range ? hass.states[ents.range]?.attributes.unit_of_measurement : '';
    return html`<ha-card style=${vars} @lmc-confirm=${onConfirm}>
      <div class="mini ${level}">
        <button
          class="info"
          aria-label="${t(hass, 'tile.battery')}: ${battery === null ? DASH : `${Math.round(battery)}%`}"
          @click=${() => ents.battery && moreInfo(this, ents.battery)}
        >
          <span class="top">
            <span class="name">${carName(hass, ents, full)}</span>
            <span class="status ${stale ? 'stale' : ''}">${status}</span>
          </span>
          <span class="figures">
            <span class="battery"
              >${battery === null ? DASH : numText(hass, Math.round(battery), 0)}<small
                >%</small
              ></span
            >
            ${
              range !== null
                ? html`<span class="range"
                    >${numText(hass, convert(hass, range, String(rangeUnit ?? 'km'))[0], 0)}<small>
                      ${convert(hass, range, String(rangeUnit ?? 'km'))[1]}</small
                    ></span
                  >`
                : nothing
            }
          </span>
          <span class="bar"><span style="width:${pct}%"></span></span>
        </button>
        ${
          ents.door_lock
            ? html`<lmc-quick-actions
                compact
                .hass=${hass}
                .ents=${ents}
                .config=${{ ...full, quick_actions: ['lock'] }}
              ></lmc-quick-actions>`
            : nothing
        }
      </div>
      <lmc-confirm-dialog .hass=${hass}></lmc-confirm-dialog>
    </ha-card>`;
  }

  static styles = [
    cardSurface,
    css`
      /* In the Clean style the mini card is one of the theme's own cards. */
      ha-card {
        background: var(--lmc-sky, var(--lmc-sky-default, none))
          var(--lmc-bg, var(--lmc-panel-fill-all-default, var(--lmc-c-bg)));
        box-shadow: var(--lmc-glow, var(--lmc-mini-shadow-default, var(--lmc-glow-default)));
      }
      .message {
        padding: 16px;
      }
      .mini {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 14px 12px 14px 16px;
        /* A veil over the style's sky, so the small text stays readable. */
        background: color-mix(
          in srgb,
          var(--lmc-c-surface) var(--lmc-mini-fill-default, 0%),
          transparent
        );
      }
      .info {
        flex: 1;
        min-width: 0;
        display: grid;
        gap: 4px;
        padding: 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-align: start;
        cursor: pointer;
      }
      .info:focus-visible {
        outline: 2px solid var(--lmc-c-accent);
        outline-offset: 4px;
        border-radius: 4px;
      }
      .top {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        font-size: 0.8125em;
        color: var(--lmc-c-muted);
      }
      .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
      }
      .stale {
        color: var(--lmc-c-warning);
      }
      .figures {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 8px;
      }
      .battery {
        font-size: 1.75em;
        font-weight: 600;
        line-height: 1.1;
      }
      .range {
        font-size: 1.125em;
        font-weight: 500;
      }
      small {
        font-size: 0.6em;
        font-weight: 400;
        color: var(--lmc-c-muted);
      }
      .bar {
        height: 6px;
        border-radius: 3px;
        background: var(--lmc-surface-2);
        overflow: hidden;
      }
      .bar > span {
        display: block;
        height: 100%;
        border-radius: inherit;
        background: var(--lmc-c-ok);
      }
      .low .bar > span {
        background: var(--lmc-c-warning);
      }
      .charging .bar > span {
        background: var(--lmc-c-accent);
      }
      lmc-quick-actions {
        flex: none;
      }
    `,
  ];
}
