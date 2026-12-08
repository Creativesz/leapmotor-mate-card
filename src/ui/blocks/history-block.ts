import { LitElement, css, html, nothing, type TemplateResult } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { str, type VehicleEntities } from '../../core/resolve';
import type { LogicalKey } from '../../core/keys';
import { fetchHistory, type Series } from '../../core/history';
import { capacityFor } from '../../core/capacity';
import { t } from '../../core/i18n';
import { DASH, blockStyles, numText, placeText } from './format';

const REFETCH_MS = 5 * 60_000;

export type Capacity = ReturnType<typeof capacityFor>;

export function durationText(hass: HomeAssistant, min: number): string {
  const [n, unit] = min < 60 ? [Math.round(min), 'minute'] : [min / 60, 'hour'];
  return new Intl.NumberFormat(hass.locale?.language ?? hass.language, {
    style: 'unit',
    unit,
    unitDisplay: 'short',
    maximumFractionDigits: 1,
  }).format(n);
}

/** A detected place, or – when the car has no location tracker at all. */
export function place(hass: HomeAssistant, ents: VehicleEntities, p: string | null): string {
  return ents.location ? placeText(hass, p) : DASH;
}

export const numOrDash = (hass: HomeAssistant, n: number | null, digits: number) =>
  n === null ? DASH : numText(hass, n, digits);

/** Shared fetch/refetch and list rendering for the trips and charges blocks. */
export abstract class HistoryBlock<Row> extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _rows: { state: true },
    _error: { state: true },
    _open: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _rows?: Row[];
  private _error = false;
  private _fetchedAt = 0;
  private _watch?: string;
  private _inFlight = false;
  private _gen = 0;

  protected abstract readonly keys: LogicalKey[];
  protected abstract readonly kind: 'trips' | 'charges';
  protected abstract count(config: LmcConfig | undefined): number;
  protected abstract detect(series: Series, ents: VehicleEntities, capacity: Capacity): Row[];
  /** The row whose recap is open, by its start time. */
  private _open?: number;

  /** What the recap of a row shows: translation key under `recap.` and the value, if known. */
  protected abstract recap(hass: HomeAssistant, row: Row): [string, string | null][];

  private _item(hass: HomeAssistant, ents: VehicleEntities, r: Row, estimate: TemplateResult) {
    const start = (r as { start: number }).start;
    const open = this._open === start;
    return html`<li class="row">
      <button
        class="toggle"
        aria-expanded=${String(open)}
        @click=${() => (this._open = open ? undefined : start)}
      >
        ${this.renderRow(hass, ents, r, estimate)}
      </button>
      ${
        open
          ? html`<dl class="recap">
              ${this.recap(hass, r).map(([key, value]) =>
                value === null
                  ? nothing
                  : html`<dt>${t(hass, `recap.${key}`)}</dt>
                      <dd>${value}</dd>`,
              )}
            </dl>`
          : nothing
      }
    </li>`;
  }

  /** One row: `main` is the place and the headline figure, `sub` the time and the details. */
  protected abstract renderRow(
    hass: HomeAssistant,
    ents: VehicleEntities,
    row: Row,
    estimate: TemplateResult,
  ): TemplateResult;

  /** Optional extras: a heading with more than the title, content above the heading and below the list. */
  /** Rows from elsewhere (the Mate add-on); null falls back to detecting them from history. */
  protected external?(hass: HomeAssistant): Promise<Row[] | null>;
  protected renderTitle?(hass: HomeAssistant, ents: VehicleEntities): TemplateResult;
  protected renderBefore?(hass: HomeAssistant, ents: VehicleEntities): unknown;
  protected renderAfter?(hass: HomeAssistant, ents: VehicleEntities): unknown;

  disconnectedCallback() {
    super.disconnectedCallback();
    // HA disconnects cards on view switches: keep the cache, but a fetch still in flight
    // is dropped, so refetch on the next update.
    this._gen++;
    if (this._inFlight) this._fetchedAt = 0;
    this._inFlight = false;
  }

  updated() {
    const { hass, ents } = this;
    if (!hass || !ents || this._inFlight) return;
    const watch = `${str(hass, ents.charging)}|${str(hass, ents.state)}`;
    if (watch === this._watch && Date.now() - this._fetchedAt < REFETCH_MS) return;
    void this._fetch(hass, ents, watch);
  }

  private async _fetch(hass: HomeAssistant, ents: VehicleEntities, watch: string) {
    this._watch = watch;
    this._fetchedAt = Date.now();
    this._inFlight = true;
    const gen = ++this._gen;
    const ids = this.keys.map((k) => ents[k]).filter((id): id is string => !!id);
    const end = new Date();
    const start = new Date(end.getTime() - (this.config?.history_days ?? 7) * 86_400_000);
    try {
      const own = (await this.external?.(hass)) ?? null;
      if (gen !== this._gen) return;
      if (own) this._rows = own;
      else {
        const series = ids.length ? await fetchHistory(hass, ids, start, end) : {};
        if (gen !== this._gen) return;
        this._rows = this.detect(series, ents, this.config ? capacityFor(this.config) : null);
      }
      this._error = false;
    } catch {
      if (gen === this._gen) this._error = true;
    } finally {
      if (gen === this._gen) this._inFlight = false;
    }
  }

  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const cap = this.config ? capacityFor(this.config) : null;
    const mark = cap
      ? t(hass, 'estimate.tooltip', { capacity: numText(hass, cap.kwh, 1) })
      : t(hass, 'estimate.history');
    const rows = this._rows?.slice(0, this.count(this.config));
    const estimate = html`<span class="estimate" title=${mark} aria-label=${mark}>≈</span>`;
    return html`<div class="block">
      ${this.renderBefore?.(hass, ents)}
      ${this.renderTitle?.(hass, ents) ?? html`<h3 class="title">${t(hass, `${this.kind}.title`)}</h3>`}
      ${this._error ? html`<div class="error" role="alert">${t(hass, 'history.error')}</div>` : nothing}
      ${
        rows === undefined
          ? nothing
          : rows.length
            ? html`<ul>
                ${rows.map((r) => this._item(hass, ents, r, estimate))}
              </ul>`
            : html`<p class="empty">${t(hass, `${this.kind}.empty`)}</p>`
      }
      ${this.renderAfter?.(hass, ents)}
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      ul {
        margin: 0;
        padding: 0;
        list-style: none;
      }
      .row {
        padding: 8px 0;
        border-top: 1px solid var(--lmc-line);
      }
      .toggle {
        display: block;
        width: 100%;
        text-align: left;
      }
      .recap {
        display: grid;
        grid-template-columns: auto 1fr;
        gap: 4px 16px;
        margin: 8px 0 0;
        padding: 10px 12px;
        border-radius: 10px;
        background: var(--lmc-surface-2);
        font-size: 0.8125em;
      }
      .recap dt {
        color: var(--lmc-c-muted);
      }
      .recap dd {
        margin: 0;
        text-align: right;
        font-weight: 600;
      }
      .row:first-child {
        border-top: 0;
      }
      .main,
      .sub {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        column-gap: 16px;
      }
      .sub,
      .empty,
      .error {
        font-size: 0.8125em;
        color: var(--lmc-c-muted);
      }
      .where {
        min-width: 0;
      }
      .fig {
        font-weight: 500;
        white-space: nowrap;
      }
      .details {
        display: flex;
        flex-wrap: wrap;
        justify-content: flex-end;
        gap: 4px 12px;
        margin-left: auto;
        white-space: nowrap;
      }
      .estimate {
        cursor: help;
      }
      .error {
        margin: 0 0 8px;
        color: var(--lmc-c-alert);
      }
      .ongoing {
        margin-left: 8px;
        color: var(--lmc-c-accent);
      }
      .empty {
        margin: 0;
        padding: 12px 0;
        text-align: center;
      }
    `,
  ];
}
