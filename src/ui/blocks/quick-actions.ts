import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig, QuickActionId } from '../../types';
import { str, type VehicleEntities } from '../../core/resolve';
import { NEEDS_CONFIRM, quickActionCall, waitForState } from '../../core/commands';
import { t } from '../../core/i18n';
import { blockStyles, confirm } from './format';

export const ALL_QUICK_ACTIONS: QuickActionId[] = [
  'lock',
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
  'find_car',
  'open_trunk',
  'close_windows',
  'preheat_battery',
];

/** Lock and unlock are one button now; older configs may still list 'unlock'. */
export const normalizeActions = (ids: QuickActionId[]): QuickActionId[] => [
  ...new Set(ids.map((id): QuickActionId => (id === 'unlock' ? 'lock' : id))),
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

const STATE_ICON = { locked: 'mdi:lock', unlocked: 'mdi:lock-open-variant' };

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
    /** Buttons only, without the status line (the mini card). */
    compact: { type: Boolean },
    _feedback: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  compact = false;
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
      // The one lock button does the opposite of the car's state.
      const action: QuickActionId =
        id === 'lock' && str(hass, ents.door_lock) === 'locked' ? 'unlock' : id;
      if (NEEDS_CONFIRM.has(action) && !(await confirm(this, t(hass, `confirm.${action}`)))) return;
      const c = quickActionCall(action, ents);
      if (!c) return;
      const wait = confirmation(action, ents);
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
    const ids = normalizeActions(this.config?.quick_actions ?? DEFAULT_QUICK_ACTIONS).filter(
      (id) => KNOWN.has(id) && quickActionCall(id, ents),
    );
    if (!ids.length) return nothing;
    const lock = str(hass, ents.door_lock);
    const last = this._lastId && this._feedback[this._lastId];
    return html`<div class="block">
      <div class="actions">
        ${ids.map((id) => {
          // The lock button shows the car's state: green locked, orange not locked.
          const state = id === 'lock' && (lock === 'locked' || lock === 'unlocked') ? lock : '';
          const label = state ? t(hass, `qa.${state}`) : t(hass, `qa.${id}`);
          const full = state
            ? `${label}. ${t(hass, state === 'locked' ? 'qa.tap_unlock' : 'qa.tap_lock')}`
            : label;
          const fb = this._feedback[id];
          return html`<button
            class="action ${id} ${fb ?? ''} ${state}"
            aria-label=${fb ? `${full}: ${t(hass, `qa.${fb}`)}` : full}
            title=${full}
            @click=${() => void this._tap(id)}
          >
            <span class="well"
              ><ha-icon .icon=${state ? STATE_ICON[state] : ICONS[id]}></ha-icon
            ></span>
            <span class="name">${label}</span>
          </button>`;
        })}
      </div>
      ${
        this.compact
          ? nothing
          : html`<p class="line ${last || 'ready'}" role="status">
              ${t(hass, `qa.${last || 'ready'}`)}
            </p>`
      }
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
      .locked .well {
        border-color: var(--lmc-c-ok);
        background: color-mix(in srgb, var(--lmc-c-ok) 22%, transparent);
        color: var(--lmc-c-ok);
      }
      .unlocked .well {
        border-color: var(--lmc-c-warning);
        background: color-mix(in srgb, var(--lmc-c-warning) 22%, transparent);
        color: var(--lmc-c-warning);
      }
      .locked .name {
        color: var(--lmc-c-ok);
      }
      .unlocked .name {
        color: var(--lmc-c-warning);
        font-weight: 600;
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
