import { LockWatch, lock, locked } from '../../core/lock';
import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, type VehicleEntities } from '../../core/resolve';
import { t } from '../../core/i18n';
import { fetchMateSchedule, type ChargeWindow } from '../../core/mate-trips';
import { blockStyles, numText } from './format';

/** The car confirms a new limit after a minute or so; until then the slider keeps the asked value. */
const PENDING_MS = 90000;

/** Slider for the charge limit (the car's own range, usually 50–100 %). Sets it when released. */
export class LmcChargeLimit extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _value: { state: true },
    _status: { state: true },
    _window: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  /** The value being dragged or waiting for the car; null follows the car. */
  private _value: number | null = null;
  private _status: '' | 'sent' | 'failed' = '';
  private _timer?: ReturnType<typeof setTimeout>;
  protected readonly lockWatch = new LockWatch(this);
  private _window: ChargeWindow | null = null;

  updated() {
    // Cached for half an hour, and the same answer does not redraw.
    if (this.hass) void fetchMateSchedule(this.hass).then((w) => (this._window = w));
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  willUpdate() {
    // The car reports the asked limit: follow it again.
    if (this._value !== null && num(this.hass!, this.ents?.charge_limit) === this._value)
      this._value = null;
  }

  private _drag(e: Event) {
    this._value = Number((e.target as HTMLInputElement).value);
    this._status = '';
  }

  private async _set(e: Event) {
    const { hass, ents } = this;
    const id = ents?.charge_limit;
    const value = Number((e.target as HTMLInputElement).value);
    this._value = value;
    lock();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => (this._value = null), PENDING_MS);
    try {
      await hass!.callService('number', 'set_value', { value }, { entity_id: id! });
      this._status = 'sent';
    } catch {
      this._status = 'failed';
      this._value = null;
    }
  }

  render() {
    const { hass, ents } = this;
    const id = ents?.charge_limit;
    if (!hass || !id) return nothing;
    const state = hass.states[id];
    const car = num(hass, id);
    if (!state || car === null) return nothing;
    const a = state.attributes;
    const min = Math.min(Number(a.min) || 50, car);
    const max = Math.max(Number(a.max) || 100, car);
    const step = Number(a.step) || 1;
    const shown = this._value ?? car;
    const unit = typeof a.unit_of_measurement === 'string' ? a.unit_of_measurement : '%';
    const label = t(hass, 'charges.limit_label');
    return html`<div class="limit">
      <div class="head">
        <label for="limit">${label}</label>
        <span class="val">${numText(hass, shown, 0)} ${unit}</span>
      </div>
      <input
        id="limit"
        type="range"
        .min=${String(min)}
        .max=${String(max)}
        .step=${String(step)}
        .value=${String(shown)}
        ?disabled=${locked()}
        @input=${this._drag}
        @change=${(e: Event) => void this._set(e)}
      />
      <p class="note ${this._status}" role="status">
        ${
          this._value !== null && this._value !== car
            ? t(hass, 'qa.waiting')
            : this._status
              ? t(hass, `qa.${this._status}`)
              : ''
        }
      </p>
      ${
        this._window
          ? html`<p class="plan">
              ${
                this._window.end
                  ? t(hass, 'charges.schedule', {
                      window: `${this._window.start} – ${this._window.end}`,
                    })
                  : t(hass, 'charges.schedule_from', { time: this._window.start })
              }
            </p>`
          : nothing
      }
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .limit {
        margin-bottom: 14px;
      }
      .head {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        font-size: 0.875em;
      }
      .val {
        font-weight: 600;
      }
      input {
        width: 100%;
        margin: 6px 0 0;
        accent-color: var(--lmc-c-accent);
        cursor: pointer;
      }
      input:focus-visible {
        outline: 2px solid var(--lmc-c-accent);
        outline-offset: 2px;
      }
      .note {
        min-height: 1.2em;
        margin: 2px 0 0;
        font-size: 0.75em;
        color: var(--lmc-c-muted);
      }
      .plan {
        margin: 4px 0 0;
        font-size: 0.8125em;
        color: var(--lmc-c-muted);
      }
      .note.failed {
        color: var(--lmc-c-alert);
      }
    `,
  ];
}

if (!customElements.get('lmc-charge-limit'))
  customElements.define('lmc-charge-limit', LmcChargeLimit);
