import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { str, type VehicleEntities } from '../../core/resolve';
import { LockWatch, lock, locked } from '../../core/lock';
import { t } from '../../core/i18n';
import { blockStyles } from './format';

/** How long Mate gets to echo the plan back. */
const PENDING_MS = 90000;

export interface ChargeWindow {
  start: string;
  end: string;
  active: boolean;
}

/** The plan as Mate echoes it after a write ({start, stop, soc, active, days}); null until then. */
export function parseSchedule(json: string | null): ChargeWindow | null {
  let s: Record<string, unknown> | null;
  try {
    s = JSON.parse(json ?? 'null') as Record<string, unknown> | null;
  } catch {
    return null;
  }
  const clock = (v: unknown) => (typeof v === 'string' && /^\d{1,2}:\d{2}$/.test(v) ? v : '');
  const start = clock(s?.start);
  const end = clock(s?.stop);
  return start && end ? { start, end, active: !!s!.active } : null;
}

/**
 * The charging window: what Mate last reported, and a small form to set it. Only start, end and
 * on/off are sent; Mate keeps the days and the charge limit the car already has.
 */
export class LmcChargeWindow extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _draft: { state: true },
    _asked: { state: true },
    _status: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  /** What the form holds once touched; null follows Mate. */
  private _draft: ChargeWindow | null = null;
  private _asked: ChargeWindow | null = null;
  private _status: '' | 'failed' | 'unconfirmed' = '';
  private _timer?: ReturnType<typeof setTimeout>;
  protected readonly lockWatch = new LockWatch(this);

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
    this._asked = null;
  }

  private get _plan(): ChargeWindow | null {
    return parseSchedule(str(this.hass!, this.ents?.charge_schedule_json));
  }

  willUpdate() {
    const asked = this._asked;
    const plan = asked && this._plan;
    if (
      !asked ||
      !plan ||
      plan.active !== asked.active ||
      (asked.start && (plan.start !== asked.start || plan.end !== asked.end))
    )
      return;
    clearTimeout(this._timer);
    this._asked = null;
    this._draft = null;
  }

  private async _save(w: ChargeWindow) {
    const id = this.ents!.charge_schedule_json!;
    // Without times only on/off changes; Mate keeps the window the car has.
    const times = !!w.start && !!w.end;
    const value = JSON.stringify(
      times ? { start: w.start, stop: w.end, active: w.active } : { active: w.active },
    );
    // Wait for what was sent: a single filled-in time never comes back.
    this._asked = times ? w : { start: '', end: '', active: w.active };
    this._status = '';
    lock();
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      this._asked = null;
      this._status = 'unconfirmed';
    }, PENDING_MS);
    try {
      await this.hass!.callService('text', 'set_value', { value }, { entity_id: id });
    } catch {
      clearTimeout(this._timer);
      this._asked = null;
      this._status = 'failed';
    }
  }

  render() {
    const { hass, ents } = this;
    const id = ents?.charge_schedule_json;
    if (!hass || !id || !hass.states[id] || hass.states[id].state === 'unavailable') return nothing;
    const plan = this._plan;
    const w = this._draft ?? this._asked ?? plan ?? { start: '', end: '', active: true };
    const edit = (patch: Partial<ChargeWindow>) => {
      this._draft = { ...w, ...patch };
      this._status = '';
    };
    const valid = !w.active || (!!w.start && !!w.end && w.start !== w.end);
    const time = (cls: 'start' | 'stop', key: 'start' | 'end') =>
      html`<label>
        <span>${t(hass, `window.${cls}`)}</span>
        <input
          type="time"
          class=${cls}
          .value=${w[key]}
          @input=${(e: Event) => edit({ [key]: (e.target as HTMLInputElement).value })}
        />
      </label>`;
    return html`<div class="window">
      ${
        plan?.active && plan.start !== plan.end
          ? html`<p class="plan">
              ${t(hass, 'charges.schedule', { window: `${plan.start} – ${plan.end}` })}
            </p>`
          : nothing
      }
      <details>
        <summary>${t(hass, 'window.title')}</summary>
        <div class="times">${time('start', 'start')} ${time('stop', 'end')}</div>
        <label class="use">
          <input
            type="checkbox"
            class="active"
            .checked=${w.active}
            @change=${(e: Event) => edit({ active: (e.target as HTMLInputElement).checked })}
          />
          <span>${t(hass, 'window.active')}</span>
        </label>
        <button
          class="save"
          ?disabled=${!valid || !!this._asked || locked()}
          @click=${() => void this._save(w)}
        >
          ${t(hass, 'window.save')}
        </button>
        <p class="note ${this._status}" role="status">
          ${this._asked ? t(hass, 'qa.waiting') : this._status ? t(hass, `qa.${this._status}`) : ''}
        </p>
        ${plan ? nothing : html`<p class="hint">${t(hass, 'window.hint')}</p>`}
      </details>
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .window {
        margin-bottom: 14px;
        font-size: 0.875em;
      }
      .plan {
        margin: 0 0 4px;
        color: var(--lmc-c-muted);
      }
      summary {
        min-height: 32px;
        line-height: 32px;
        font-weight: 600;
        color: var(--lmc-c-accent);
        cursor: pointer;
      }
      .times {
        display: flex;
        flex-wrap: wrap;
        gap: 12px;
        margin: 4px 0 8px;
      }
      .times label {
        display: grid;
        gap: 2px;
      }
      input[type='time'] {
        font: inherit;
        color: inherit;
        color-scheme: light dark;
        padding: 6px 8px;
        border: 1px solid var(--lmc-line);
        border-radius: 8px;
        background: var(--lmc-surface-2);
      }
      .use {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 8px;
      }
      input[type='checkbox'] {
        accent-color: var(--lmc-c-accent);
      }
      .save {
        min-height: 36px;
        padding: 0 18px;
        border-radius: 18px;
        border: 1px solid var(--lmc-c-accent);
        font-weight: 600;
        color: var(--lmc-c-accent);
      }
      .save:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .note {
        min-height: 1.2em;
        margin: 4px 0 0;
        font-size: 0.85em;
        color: var(--lmc-c-muted);
      }
      .note.failed,
      .note.unconfirmed {
        color: var(--lmc-c-alert);
      }
      .hint {
        margin: 4px 0 0;
        font-size: 0.85em;
        color: var(--lmc-c-muted);
      }
    `,
  ];
}

if (!customElements.get('lmc-charge-window'))
  customElements.define('lmc-charge-window', LmcChargeWindow);
