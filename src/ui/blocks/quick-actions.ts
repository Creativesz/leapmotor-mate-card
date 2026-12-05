import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig, QuickActionId } from '../../types';
import { str, type VehicleEntities } from '../../core/resolve';
import { NEEDS_CONFIRM, quickActionCall, waitForState } from '../../core/commands';
import { t } from '../../core/i18n';
import { blockStyles, confirm } from './format';

export const ALL_QUICK_ACTIONS: QuickActionId[] = [
  'lock',
  'unlock',
  'find_car',
  'open_trunk',
  'close_trunk',
  'open_windows',
  'close_windows',
  'preheat_battery',
  'unlock_charge_cable',
  'open_sunshade',
  'close_sunshade',
];
const KNOWN = new Set<string>(ALL_QUICK_ACTIONS);

export const DEFAULT_QUICK_ACTIONS: QuickActionId[] = [
  'lock',
  'unlock',
  'find_car',
  'open_trunk',
  'close_windows',
  'preheat_battery',
];

type Feedback = 'waiting' | 'sent' | 'failed';

export const ICONS: Record<QuickActionId, string> = {
  lock: 'mdi:car-door-lock',
  unlock: 'mdi:car-door-lock-open',
  // Find car sounds the horn and flashes the lights.
  find_car: 'mdi:bullhorn',
  open_trunk: 'mdi:car-back',
  close_trunk: 'mdi:car-back',
  open_windows: 'mdi:car-door',
  close_windows: 'mdi:car-door',
  preheat_battery: 'mdi:thermometer-chevron-up',
  unlock_charge_cable: 'mdi:ev-plug-type2',
  open_sunshade: 'mdi:weather-sunny',
  close_sunshade: 'mdi:weather-sunny-off',
};

/** The entity and state that prove an action took effect, when the car reports it. */
function confirmation(id: QuickActionId, ents: VehicleEntities): [string, string] | null {
  if ((id === 'lock' || id === 'unlock') && ents.door_lock)
    return [ents.door_lock, id === 'lock' ? 'locked' : 'unlocked'];
  if ((id === 'open_trunk' || id === 'close_trunk') && ents.trunk)
    return [ents.trunk, id === 'open_trunk' ? 'on' : 'off'];
  return null;
}

export class LmcQuickActions extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _feedback: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _feedback: Partial<Record<QuickActionId, Feedback>> = {};
  private _busy = new Set<QuickActionId>();
  /** The action the status line reports on. */
  private _lastId?: QuickActionId;
  private _timers = new Set<ReturnType<typeof setTimeout>>();

  disconnectedCallback() {
    super.disconnectedCallback();
    this._timers.forEach(clearTimeout);
    this._timers.clear();
  }

  private _show(id: QuickActionId, fb: Feedback | undefined, clearAfterMs?: number) {
    this._feedback = { ...this._feedback, [id]: fb };
    if (fb) this._lastId = id;
    if (clearAfterMs === undefined) return;
    const timer = setTimeout(() => {
      this._timers.delete(timer);
      this._show(id, undefined);
    }, clearAfterMs);
    this._timers.add(timer);
  }

  private async _tap(id: QuickActionId) {
    const hass = this.hass!;
    const ents = this.ents!;
    // Busy before asking, so a double tap cannot open two dialogs.
    if (this._busy.has(id)) return;
    this._busy.add(id);
    try {
      if (NEEDS_CONFIRM.has(id) && !(await confirm(this, t(hass, `confirm.${id}`)))) return;
      const c = quickActionCall(id, ents);
      if (!c) return;
      const wait = confirmation(id, ents);
      this._show(id, 'waiting');
      await hass.callService(c.domain, c.service, c.data, c.target);
      const ok = wait ? await waitForState(() => this.hass!, wait[0], wait[1]) : true;
      this._show(id, ok ? 'sent' : 'failed', 3000);
    } catch {
      this._show(id, 'failed', 3000);
    } finally {
      this._busy.delete(id);
    }
  }
  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const ids = (this.config?.quick_actions ?? DEFAULT_QUICK_ACTIONS).filter(
      (id) => KNOWN.has(id) && quickActionCall(id, ents),
    );
    if (!ids.length) return nothing;
    const lock = str(hass, ents.door_lock);
    // The lock button that matches the car's state is lit, like a toggle.
    const active = (id: QuickActionId) =>
      (id === 'lock' && lock === 'locked') || (id === 'unlock' && lock === 'unlocked');
    const last = this._lastId && this._feedback[this._lastId];
    return html`<div class="block">
      <div class="actions">
        ${ids.map((id) => {
          const label = t(hass, `qa.${id}`);
          const fb = this._feedback[id];
          return html`<button
            class="action ${id} ${fb ?? ''} ${active(id) ? 'on' : ''}"
            aria-label=${fb ? `${label}: ${t(hass, `qa.${fb}`)}` : label}
            aria-pressed=${id === 'lock' || id === 'unlock' ? String(active(id)) : nothing}
            @click=${() => void this._tap(id)}
          >
            <span class="well"><ha-icon .icon=${ICONS[id]}></ha-icon></span>
            <span class="name">${label}</span>
          </button>`;
        })}
      </div>
      <p class="line ${last || 'ready'}" role="status">${t(hass, `qa.${last || 'ready'}`)}</p>
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .actions {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 14px 0;
      }
      .action {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 6px;
        width: 78px;
        min-width: 0;
        border-radius: var(--lmc-c-radius-inner);
      }
      .well {
        display: grid;
        place-items: center;
        width: 48px;
        height: 48px;
        border: 1px solid var(--lmc-line);
        border-radius: 50%;
        background: var(--lmc-surface-2);
        --mdc-icon-size: 22px;
      }
      .on .well {
        border-color: var(--lmc-c-ok);
        background: color-mix(in srgb, var(--lmc-c-ok) 22%, transparent);
        color: var(--lmc-c-ok);
      }
      .unlock.on .well {
        border-color: var(--lmc-c-warning);
        background: color-mix(in srgb, var(--lmc-c-warning) 22%, transparent);
        color: var(--lmc-c-warning);
      }
      .name {
        max-width: 100%;
        font-size: 0.6875em;
        text-align: center;
        overflow-wrap: break-word;
        hyphens: auto;
        color: var(--lmc-c-muted);
      }
      .waiting {
        opacity: 0.6;
        cursor: progress;
      }
      .line {
        margin: 14px 0 0;
        font-size: 0.8125em;
        text-align: center;
        color: var(--lmc-c-muted);
      }
      .line.ready,
      .line.sent {
        color: var(--lmc-c-ok);
      }
      .line.failed {
        color: var(--lmc-c-alert);
      }
    `,
  ];
}

if (!customElements.get('lmc-quick-actions'))
  customElements.define('lmc-quick-actions', LmcQuickActions);
