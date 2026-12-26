import { LitElement, css, html, type PropertyValues } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import { html as staticHtml, unsafeStatic } from 'lit/static-html.js';
import type { BlockName, HomeAssistant, LmcConfig } from '../types';
import { resolveVehicle, type VehicleEntities } from '../core/resolve';
import { SCRIPT_ENTITY } from '../core/ha-script';
import { hasActiveSources } from '../core/active';
import { DEFAULT_STYLE, styleVars } from '../core/styles';
import { t } from '../core/i18n';
import { withOptions } from '../core/units';
import { onConfirm } from './confirm-dialog';

/** Every block, in the default order; V2L is opt-in (few owners use it). */
export const ALL_BLOCKS: BlockName[] = [
  'header',
  'status',
  'car',
  'active',
  'climate',
  'heating',
  'quick_actions',
  'presets',
  'charges',
  'v2l',
  'trips',
  'location',
];
export const DEFAULT_BLOCKS: BlockName[] = ALL_BLOCKS.filter((b) => b !== 'v2l');

export type Panel = 'battery' | 'car' | 'history' | 'location';
export const PANELS: Panel[] = ['battery', 'car', 'history', 'location'];

// Allowlist doubles as the guard that makes unsafeStatic safe: only these tags are ever rendered.
const BLOCK_PART: Record<BlockName, [Panel, string]> = {
  header: ['battery', 'lmc-header'],
  status: ['battery', 'lmc-status'],
  car: ['car', 'lmc-car'],
  active: ['car', 'lmc-active'],
  climate: ['car', 'lmc-climate'],
  heating: ['car', 'lmc-heating'],
  quick_actions: ['car', 'lmc-quick-actions'],
  presets: ['car', 'lmc-presets'],
  charges: ['history', 'lmc-charges'],
  v2l: ['history', 'lmc-v2l'],
  trips: ['history', 'lmc-trips'],
  location: ['location', 'lmc-location'],
};

export const panelOf = (b: BlockName): Panel => BLOCK_PART[b][0];

// Rough height per block in 50 px rows, with the panels stacked (the narrow masonry case).
const BLOCK_SIZE: Record<BlockName, number> = {
  header: 4,
  status: 6,
  car: 5,
  active: 2,
  climate: 3,
  heating: 3,
  quick_actions: 3,
  presets: 1,
  charges: 5,
  v2l: 1,
  trips: 5,
  location: 4,
};

/** The configured blocks; before `car` existed, `status` also drew the car, so old lists keep it. */
export function configBlocks(blocks: BlockName[] | undefined): BlockName[] {
  const list = (blocks ?? DEFAULT_BLOCKS).filter((b) =>
    Object.prototype.hasOwnProperty.call(BLOCK_PART, b),
  );
  const i = list.indexOf('status');
  return blocks && i >= 0 && !blocks.includes('car')
    ? [...list.slice(0, i + 1), 'car', ...list.slice(i + 1)]
    : list;
}

/** The card surface and its colour tokens, shared by the full and the mini card. */
export const cardSurface = css`
  ha-card {
    /* Resolved once here: config colour, then theme, then style default. Blocks inherit. */
    --lmc-c-accent: var(--lmc-accent, var(--lmc-accent-default));
    --lmc-c-bg: var(--lmc-bg, var(--lmc-bg-default));
    --lmc-c-surface: var(--lmc-surface, var(--lmc-surface-default));
    --lmc-c-text: var(--lmc-text, var(--lmc-text-default));
    --lmc-c-muted: var(--lmc-text-muted, var(--lmc-text-muted-default));
    --lmc-c-ok: var(--lmc-ok, var(--lmc-ok-default));
    --lmc-c-warning: var(--lmc-warning, var(--lmc-warning-default));
    --lmc-c-alert: var(--lmc-alert, var(--lmc-alert-default));
    --lmc-c-radius: var(--lmc-radius, var(--lmc-radius-default));
    --lmc-c-radius-inner: calc(var(--lmc-c-radius) * 0.75);
    --lmc-line: color-mix(in srgb, var(--lmc-c-text) 12%, transparent);
    --lmc-surface-2: color-mix(in srgb, var(--lmc-c-text) 6%, transparent);
    container-type: inline-size;
    display: block;
    position: relative;
    overflow: hidden;
    padding: 0;
    background: var(--lmc-sky, var(--lmc-sky-default, none)) var(--lmc-c-bg);
    color: var(--lmc-c-text);
    border-radius: var(--lmc-c-radius);
    box-shadow: var(--lmc-glow, var(--lmc-glow-default));
    font-family: inherit;
    line-height: 1.4;
    font-variant-numeric: tabular-nums;
  }
`;

export class LeapmotorMateCard extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: LmcConfig;
  /** The entities of the last drawing, and when that was. */
  private _watched: string[] = [];
  private _drawnAt = 0;

  /**
   * Home Assistant hands over `hass` on every change of anything; draw only for what the card shows,
   * and once a minute so "last seen" and the stale warning move along.
   */
  shouldUpdate(changed: PropertyValues) {
    const old = changed.get('hass') as HomeAssistant | undefined;
    const hass = this.hass;
    if (changed.size !== 1 || !old || !hass) return true;
    return (
      Date.now() - this._drawnAt > 60_000 ||
      (['entities', 'devices', 'themes', 'locale', 'language', 'user'] as const).some(
        (k) => old[k] !== hass[k],
      ) ||
      [...this._watched, SCRIPT_ENTITY, 'zone.home'].some(
        (id) => old.states[id] !== hass.states[id],
      )
    );
  }

  static getStubConfig(): Partial<LmcConfig> {
    return { type: 'custom:leapmotor-mate-card', style: DEFAULT_STYLE };
  }

  static getConfigElement(): HTMLElement {
    return document.createElement('leapmotor-mate-card-editor');
  }

  setConfig(config: LmcConfig): void {
    if (config?.type !== 'custom:leapmotor-mate-card') throw new Error('Invalid configuration');
    this._config = config;
  }

  private get _blocks(): BlockName[] {
    return configBlocks(this._config?.blocks);
  }

  getCardSize(): number {
    return this._blocks.reduce((n, b) => n + BLOCK_SIZE[b], 0);
  }

  /** Sections view: full width by default, at least half. */
  getGridOptions() {
    return { columns: 12, min_columns: 6, rows: 'auto' };
  }

  /** Blocks known to draw nothing are left out, so a panel never stays as an empty box. */
  private _shows(b: BlockName, ents: VehicleEntities): boolean {
    // No presets key means the defaults; an empty list means the user removed them all.
    if (b === 'presets') return this._config?.presets?.length !== 0;
    if (b === 'location') return !!ents.location;
    if (b === 'active') return hasActiveSources(ents);
    if (b === 'climate') return !!(ents.ac_target_temperature ?? ents.a_c_auto);
    if (b === 'v2l') return !!(ents.v2l_active ?? ents.v2l_power ?? ents.v2l_session_energy);
    return true;
  }

  render() {
    const config = this._config;
    if (!config) return html``;
    if (!this.hass) return html`<ha-card>${config.name ?? 'Leapmotor'}</ha-card>`;
    const hass = withOptions(this.hass, config);
    const vars = styleMap(styleVars(config, hass.themes?.darkMode ?? false));
    const res = resolveVehicle(hass, config);
    if (!res.ok) {
      const key = res.reason === 'multiple_devices' ? 'error.pick_device' : 'error.no_device';
      return html`<ha-card style=${vars}>
        <div class="panels">
          <section class="panel message">${t(hass, key)}</section>
        </div>
      </ha-card>`;
    }
    this._watched = Object.values(res.entities);
    this._drawnAt = Date.now();
    const parts = this._blocks
      .filter((b) => this._shows(b, res.entities))
      .map((b) => BLOCK_PART[b]);
    // Panels appear in the order of their first block, so the block order sets the panel order too.
    const panels = [...new Set(parts.map(([p]) => p))].map((p) => {
      const tags = parts.filter(([at]) => at === p).map(([, tag]) => unsafeStatic(tag));
      return html`<section class="panel ${p}">
        ${tags.map(
          (tag) =>
            staticHtml`<${tag} .hass=${hass} .ents=${res.entities} .config=${config}></${tag}>`,
        )}
      </section>`;
    });
    // Three columns at most: a fourth panel shares the last column.
    const cols =
      panels.length > 3
        ? [...panels.slice(0, 2), html`<div class="side">${panels.slice(2)}</div>`]
        : panels;
    return html`<ha-card style=${vars} @lmc-confirm=${onConfirm}>
      <div class="panels">${cols}</div>
      <lmc-confirm-dialog .hass=${hass}></lmc-confirm-dialog>
    </ha-card>`;
  }

  static styles = [
    cardSurface,
    css`
      /* A style may leave the drawing to its panels; without these the card draws itself. */
      ha-card {
        background: var(--lmc-sky, var(--lmc-sky-default, none))
          var(--lmc-frame-fill-default, var(--lmc-c-bg));
        border-width: var(--lmc-frame-border-default, var(--ha-card-border-width, 1px));
        -webkit-backdrop-filter: var(
          --lmc-frame-filter-default,
          var(--ha-card-backdrop-filter, none)
        );
        backdrop-filter: var(--lmc-frame-filter-default, var(--ha-card-backdrop-filter, none));
        overflow: var(--lmc-frame-overflow-default, hidden);
      }
      .message {
        padding: 8px 4px;
      }
      /* Narrow (the usual masonry column): panels stacked. */
      .panels,
      .side {
        display: grid;
        grid-template-columns: minmax(0, 1fr);
        gap: 12px;
      }
      .panels {
        padding: var(--lmc-frame-pad-default, 12px);
      }
      .side {
        align-content: start;
      }
      .panel {
        display: flex;
        flex-direction: column;
        gap: 20px;
        min-width: 0;
        padding: 20px;
        border: var(--lmc-panel-border-default, 1px solid var(--lmc-line));
        border-radius: var(--lmc-panel-radius-default, var(--lmc-c-radius-inner));
        /* Solid, unless the style lets its sky or the dashboard shine through. */
        background: var(
          --lmc-panel-fill-all-default,
          color-mix(in srgb, var(--lmc-c-surface) var(--lmc-panel-fill-default, 100%), transparent)
        );
        -webkit-backdrop-filter: var(--lmc-panel-filter-default, none);
        backdrop-filter: var(--lmc-panel-filter-default, none);
        box-shadow: var(--lmc-panel-edge-default, none);
      }
      @container (max-width: 399px) {
        .panels,
        .side {
          gap: 8px;
        }
        .panels {
          padding: var(--lmc-frame-pad-default, 8px);
        }
        .panel {
          padding: 16px;
        }
      }
      /* Medium: battery and car side by side, the rest full width below. */
      @container (min-width: 560px) {
        .panels {
          grid-template-columns: repeat(2, minmax(0, 1fr));
        }
        .side,
        .panels > :nth-child(3):last-child {
          grid-column: 1 / -1;
        }
      }
      /* Wide: three columns; history and location share the third. */
      @container (min-width: 900px) {
        .panels {
          grid-template-columns: none;
          grid-auto-flow: column;
          grid-auto-columns: minmax(0, 1fr);
        }
        .side,
        .panels > :nth-child(3):last-child {
          grid-column: auto;
        }
        .side {
          grid-template-rows: 1fr;
          grid-auto-rows: auto;
        }
      }
    `,
  ];
}
