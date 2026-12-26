import { LockWatch, lock, locked } from '../../core/lock';
import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, type VehicleEntities } from '../../core/resolve';
import { t } from '../../core/i18n';
import { blockStyles, confirm, numText } from './format';

/** The car confirms a new limit after a minute or so; until then the slider keeps the asked value. */
const PENDING_MS = 90000;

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
  /** The value being dragged, asked about or waiting for the car; null follows the car. */
  private _value: number | null = null;
  /** The value sent to the car and not yet reported back by it. */
  private _sent: number | null = null;
  private _status: '' | 'sent' | 'failed' | 'unconfirmed' = '';
  private _timer?: ReturnType<typeof setTimeout>;
  protected readonly lockWatch = new LockWatch(this);

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  willUpdate() {
    // The car reports the asked limit: follow it again.
    if (this._sent !== null && num(this.hass!, this.ents?.charge_limit) === this._sent) {
      clearTimeout(this._timer);
      if (this._value === this._sent) this._value = null;
      this._sent = null;
      this._status = '';
    }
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
    const from = this._sent ?? num(hass!, id)!;
    // A slider is easily moved by accident, so nothing goes to the car without a yes.
    const limit = (n: number) => `${numText(hass!, n, 0)} ${this._unit()}`;
    const question = { from: limit(from), to: limit(value) };
    if (value === from || !(await confirm(this, t(hass!, 'confirm.charge_limit', question)))) {
      this._value = this._sent;
      return;
    }
    this._sent = value;
    lock();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._value = this._sent = null;
      this._status = 'unconfirmed';
    }, PENDING_MS);
    try {
      await hass!.callService('number', 'set_value', { value }, { entity_id: id! });
      this._status = 'sent';
    } catch {
      clearTimeout(this._timer);
      this._status = 'failed';
      this._value = this._sent = null;
    }
  }

  private _unit() {
    const unit = this.hass!.states[this.ents!.charge_limit!]?.attributes.unit_of_measurement;
    return typeof unit === 'string' ? unit : '%';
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
    const label = t(hass, 'charges.limit_label');
    return html`<div class="limit">
      <div class="head">
        <label for="limit">${label}</label>
        <span class="val">${numText(hass, shown, 0)} ${this._unit()}</span>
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
          this._sent !== null && this._sent !== car
            ? t(hass, 'qa.waiting')
            : this._status
              ? t(hass, `qa.${this._status}`)
              : ''
        }
      </p>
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
      .note.failed,
      .note.unconfirmed {
        color: var(--lmc-c-alert);
      }
    `,
  ];
}

if (!customElements.get('lmc-charge-limit'))
  customElements.define('lmc-charge-limit', LmcChargeLimit);
