import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, type VehicleEntities } from '../../core/resolve';
import type { LogicalKey } from '../../core/keys';
import { mateIngressBase } from '../../core/mate-image';
import { setMateSeat } from '../../core/mate-trips';
import { LockWatch, lock, locked } from '../../core/lock';
import { t } from '../../core/i18n';
import { blockStyles } from './format';

interface Row {
  id: 'driver' | 'passenger' | 'steering';
  sensor: LogicalKey;
  on: LogicalKey;
  off: LogicalKey;
  /** The seat's name at Mate; the wheel has no levels there. */
  seat?: 'driver' | 'copilot';
  /** The level the car's "on" button sets. */
  top: number;
}

const ROWS: Row[] = [
  {
    id: 'driver',
    sensor: 'seat_heating_driver',
    on: 'driver_seat_heat_on',
    off: 'driver_seat_heat_off',
    seat: 'driver',
    top: 3,
  },
  {
    id: 'passenger',
    sensor: 'seat_heating_passenger',
    on: 'passenger_seat_heat_on',
    off: 'passenger_seat_heat_off',
    seat: 'copilot',
    top: 3,
  },
  // Remotely the wheel only goes off or to level 2 (its level 1 is a button in the car).
  {
    id: 'steering',
    sensor: 'steering_wheel_heat',
    on: 'steering_heat_on',
    off: 'steering_heat_off',
    top: 2,
  },
];

/** How long the car gets to report the change before it is sent once more. */
const BUSY_MS = 45000;

/** Sliders for seat and steering wheel heating. Sends when released. */
export class LmcHeating extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _mate: { state: true },
    _asked: { state: true },
    _note: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  /** Mate can be reached (administrators), so the seats have all three levels. */
  private _mate = false;
  private _asked: { row: Row; level: number; levels: boolean } | null = null;
  private _note = '';
  private _timer?: ReturnType<typeof setTimeout>;
  protected readonly lockWatch = new LockWatch(this);

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
    this._asked = null;
  }

  updated() {
    // The lookup is cached, and the same answer does not redraw.
    if (this.hass) void mateIngressBase(this.hass).then((b) => (this._mate = !!b));
  }

  willUpdate() {
    const a = this._asked;
    if (!a) return;
    const now = num(this.hass!, this.ents?.[a.row.sensor]) ?? 0;
    if (a.levels ? now === a.level : now > 0 === a.level > 0) {
      clearTimeout(this._timer);
      this._asked = null;
      this._note = '';
    }
  }

  private async _set(row: Row, levels: boolean, value: number, retry = false) {
    const { hass, ents } = this;
    const level = levels || !value ? value : row.top;
    this._asked = { row, level, levels };
    this._note = t(hass!, retry ? 'heating.retry' : 'qa.waiting');
    lock();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      if (!retry) return void this._set(row, levels, value, true);
      this._asked = null;
      this._note = t(this.hass!, 'step.not_confirmed', { seconds: (BUSY_MS * 2) / 1000 });
    }, BUSY_MS);
    try {
      if (levels) await setMateSeat(hass!, row.seat!, level);
      else
        await hass!.callService('button', 'press', undefined, {
          entity_id: ents![value ? row.on : row.off]!,
        });
    } catch {
      clearTimeout(this._timer);
      this._asked = null;
      this._note = t(hass!, 'qa.failed');
    }
  }

  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const rows = ROWS.filter((r) => ents[r.sensor] && ents[r.on] && ents[r.off]);
    if (!rows.length) return nothing;
    return html`<div class="block">
      <h3 class="title">${t(hass, 'heating.title')}</h3>
      ${rows.map((row) => {
        const levels = this._mate && !!row.seat;
        const level =
          this._asked?.row === row
            ? this._asked.level
            : Math.min(Math.max(num(hass, ents[row.sensor]) ?? 0, 0), row.top);
        const text = level ? String(level) : t(hass, 'heating.off');
        const label = t(hass, `heating.${row.id}`);
        return html`<label class="row ${row.id} ${level ? 'on' : ''}">
          <span class="name">${label}</span>
          <span class="val">${text}</span>
          <input
            type="range"
            min="0"
            max=${levels ? row.top : 1}
            step="1"
            .value=${String(levels ? level : level ? 1 : 0)}
            aria-label=${label}
            aria-valuetext=${text}
            ?disabled=${!!this._asked || locked()}
            @change=${(e: Event) =>
              void this._set(row, levels, Number((e.target as HTMLInputElement).value))}
          />
        </label>`;
      })}
      <p class="note" role="status">${this._note}</p>
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .title {
        text-align: center;
      }
      .row {
        display: grid;
        grid-template-columns: 1fr auto;
        align-items: baseline;
        margin-top: 8px;
        font-size: 0.875em;
      }
      .val {
        font-weight: 600;
        color: var(--lmc-c-muted);
      }
      .on .val {
        color: var(--lmc-c-ok);
      }
      input {
        grid-column: 1 / -1;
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
      .note {
        min-height: 1.2em;
        margin: 4px 0 0;
        font-size: 0.75em;
        text-align: center;
        color: var(--lmc-c-muted);
      }
    `,
  ];
}

if (!customElements.get('lmc-heating')) customElements.define('lmc-heating', LmcHeating);
