import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, str, type VehicleEntities } from '../../core/resolve';
import { LockWatch, lock, locked } from '../../core/lock';
import { t } from '../../core/i18n';
import { convert } from '../../core/units';
import { blockStyles, numText } from './format';

/** How long the car gets to report the change. */
const PENDING_MS = 90000;

type Asked = { temp: number } | { on: boolean };

/** Climate without a preset: the target temperature and on/off. */
export class LmcClimate extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _drag: { state: true },
    _asked: { state: true },
    _status: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  /** The temperature under the finger, before it is sent. */
  private _drag: number | null = null;
  private _asked: Asked | null = null;
  private _status: '' | 'failed' | 'unconfirmed' = '';
  private _timer?: ReturnType<typeof setTimeout>;
  protected readonly lockWatch = new LockWatch(this);

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
    this._asked = null;
  }

  willUpdate() {
    const a = this._asked;
    if (!a) return;
    const done =
      'temp' in a
        ? num(this.hass!, this.ents?.ac_target_temperature) === a.temp
        : (str(this.hass!, this.ents?.climate) === 'on') === a.on;
    if (!done) return;
    clearTimeout(this._timer);
    this._asked = null;
  }

  private async _send(
    asked: Asked,
    domain: string,
    service: string,
    data: Record<string, unknown> | undefined,
    entity_id: string,
  ) {
    this._drag = null;
    this._asked = asked;
    this._status = '';
    lock();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._asked = null;
      this._status = 'unconfirmed';
    }, PENDING_MS);
    try {
      await this.hass!.callService(domain, service, data, { entity_id });
    } catch {
      clearTimeout(this._timer);
      this._asked = null;
      this._status = 'failed';
    }
  }

  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const id = ents.ac_target_temperature;
    const car = num(hass, id);
    const on = str(hass, ents.climate) === 'on';
    const button = on ? ents.a_c_off : ents.a_c_auto;
    if (car === null && !button) return nothing;
    const busy = !!this._asked || locked();
    const asked = this._asked && 'temp' in this._asked ? this._asked.temp : null;
    const value = this._drag ?? asked ?? car;
    const a = (id && hass.states[id]?.attributes) || {};
    const unit = typeof a.unit_of_measurement === 'string' ? a.unit_of_measurement : '°C';
    const [shown, shownUnit] = convert(hass, value ?? 0, unit);
    const text = `${numText(hass, shown, Number.isInteger(shown) ? 0 : 1)} ${shownUnit}`;
    const label = t(hass, 'climate.temperature');
    return html`<div class="block">
      <h3 class="title">${t(hass, 'climate.title')}</h3>
      ${
        car === null
          ? nothing
          : html`<div class="head">
                <label for="temp">${label}</label><span class="val">${text}</span>
              </div>
              <input
                id="temp"
                type="range"
                min=${String(Math.min(Number(a.min) || 18, car))}
                max=${String(Math.max(Number(a.max) || 32, car))}
                step=${String(Number(a.step) || 1)}
                .value=${String(value)}
                aria-valuetext=${text}
                ?disabled=${busy}
                @input=${(e: Event) => (this._drag = Number((e.target as HTMLInputElement).value))}
                @change=${(e: Event) => {
                  const temp = Number((e.target as HTMLInputElement).value);
                  void this._send({ temp }, 'number', 'set_value', { value: temp }, id!);
                }}
              />`
      }
      ${
        button
          ? html`<button
              class="power ${on ? 'on' : ''}"
              ?disabled=${busy}
              @click=${() => void this._send({ on: !on }, 'button', 'press', undefined, button)}
            >
              <ha-icon icon="mdi:power"></ha-icon>
              ${t(hass, on ? 'climate.off' : 'climate.on')}
            </button>`
          : nothing
      }
      <p class="note ${this._status}" role="status">
        ${this._asked ? t(hass, 'qa.waiting') : this._status ? t(hass, `qa.${this._status}`) : ''}
      </p>
      ${car === null ? nothing : html`<p class="hint">${t(hass, 'climate.hint')}</p>`}
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .title {
        text-align: center;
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
        min-height: 28px;
        margin: 0;
        accent-color: var(--lmc-c-accent);
        cursor: pointer;
      }
      input:disabled {
        cursor: default;
        opacity: 0.5;
      }
      input:focus-visible {
        outline: 2px solid var(--lmc-c-accent);
        outline-offset: 2px;
      }
      .power {
        display: flex;
        align-items: center;
        gap: 6px;
        min-height: 40px;
        margin: 8px auto 0;
        padding: 0 18px 0 14px;
        border-radius: 20px;
        border: 1px solid var(--lmc-line);
        background: var(--lmc-surface-2);
        font-size: 0.875em;
        font-weight: 600;
        --mdc-icon-size: 18px;
      }
      .power.on {
        border-color: var(--lmc-c-accent);
        color: var(--lmc-c-accent);
      }
      .power:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .note,
      .hint {
        margin: 4px 0 0;
        font-size: 0.75em;
        text-align: center;
        color: var(--lmc-c-muted);
      }
      .note {
        min-height: 1.2em;
      }
      .note.failed,
      .note.unconfirmed {
        color: var(--lmc-c-alert);
      }
    `,
  ];
}

if (!customElements.get('lmc-climate')) customElements.define('lmc-climate', LmcClimate);
