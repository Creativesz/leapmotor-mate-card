import { LockWatch, lock, locked } from '../../core/lock';
import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig, QuickActionId } from '../../types';
import { num, str, type VehicleEntities } from '../../core/resolve';
import { NEEDS_CONFIRM, quickActionCall, waitForState } from '../../core/commands';
import { t } from '../../core/i18n';
import { blockStyles, confirm } from './format';

export const ALL_QUICK_ACTIONS: QuickActionId[] = [
  'lock',
  'find_car',
  'trunk',
  'windows',
  'sunshade',
  'preheat_battery',
  'unlock_charge_cable',
];
const KNOWN = new Set<string>(ALL_QUICK_ACTIONS);

export const DEFAULT_QUICK_ACTIONS: QuickActionId[] = [
  'lock',
  'find_car',
  'trunk',
  'windows',
  'preheat_battery',
];

/** Buttons that show a state and do the opposite: [action when on (locked/open), when off]. */
const TOGGLES: Partial<Record<QuickActionId, [QuickActionId, QuickActionId]>> = {
  lock: ['unlock', 'lock'],
  trunk: ['close_trunk', 'open_trunk'],
  windows: ['close_windows', 'open_windows'],
  sunshade: ['close_sunshade', 'open_sunshade'],
};
/** Older configs list each half; they now share one button. */
const PART_OF: Partial<Record<QuickActionId, QuickActionId>> = {
  unlock: 'lock',
  open_trunk: 'trunk',
  close_trunk: 'trunk',
  open_windows: 'windows',
  close_windows: 'windows',
  open_sunshade: 'sunshade',
  close_sunshade: 'sunshade',
};
export const normalizeActions = (ids: QuickActionId[]): QuickActionId[] => [
  ...new Set(ids.map((id) => PART_OF[id] ?? id)),
];

/** Locked, open or closed as the car reports it; null when it does not. */
function stateOf(id: QuickActionId, hass: HomeAssistant, ents: VehicleEntities) {
  const on = (e?: string) => (str(hass, e) === null ? null : str(hass, e) === 'on');
  switch (id) {
    case 'lock': {
      const s = str(hass, ents.door_lock);
      return s === 'locked' ? true : s === 'unlocked' ? false : null;
    }
    case 'trunk':
      return on(ents.trunk);
    case 'windows':
      return on(ents.any_window);
    case 'sunshade': {
      const pos = num(hass, ents.sunshade_position);
      return on(ents.sunshade) ?? (pos === null ? null : pos > 0);
    }
    default:
      return null;
  }
}

/** What a tap sends: the opposite of the state; unknown state does the usual, safe thing. */
function actionOf(id: QuickActionId, hass: HomeAssistant, ents: VehicleEntities): QuickActionId {
  const pair = TOGGLES[id];
  if (!pair) return id;
  const s = stateOf(id, hass, ents);
  if (s !== null) return s ? pair[0] : pair[1];
  // Unknown: lock, close windows and sunshade, open the trunk.
  return id === 'trunk' ? pair[1] : id === 'lock' ? 'lock' : pair[0];
}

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
  trunk: 'mdi:car-back',
  windows: 'mdi:car-door',
  sunshade: 'mdi:weather-sunny',
};

/** Icon, label key and look per state of a toggle button. */
const LOOK: Partial<Record<QuickActionId, Record<'on' | 'off', [string, string, string]>>> = {
  lock: { on: ['mdi:lock', 'locked', 'ok'], off: ['mdi:lock-open-variant', 'unlocked', 'warn'] },
  trunk: { on: ['mdi:car-back', 'trunk_open', 'warn'], off: ['mdi:car-back', 'trunk_closed', ''] },
  windows: {
    on: ['mdi:car-door', 'windows_open', 'warn'],
    off: ['mdi:car-door', 'windows_closed', ''],
  },
  // An open sunshade is fine, so it is only lit, not a warning.
  sunshade: {
    on: ['mdi:weather-sunny', 'sunshade_open', 'lit'],
    off: ['mdi:weather-sunny-off', 'sunshade_closed', ''],
  },
};

/** The entity and state that prove an action took effect, when the car reports it. */
function confirmation(id: QuickActionId, ents: VehicleEntities): [string, string] | null {
  if ((id === 'lock' || id === 'unlock') && ents.door_lock)
    return [ents.door_lock, id === 'lock' ? 'locked' : 'unlocked'];
  if ((id === 'open_trunk' || id === 'close_trunk') && ents.trunk)
    return [ents.trunk, id === 'open_trunk' ? 'on' : 'off'];
  if ((id === 'open_windows' || id === 'close_windows') && ents.any_window)
    return [ents.any_window, id === 'open_windows' ? 'on' : 'off'];
  if ((id === 'open_sunshade' || id === 'close_sunshade') && ents.sunshade)
    return [ents.sunshade, id === 'open_sunshade' ? 'on' : 'off'];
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
  protected readonly lockWatch = new LockWatch(this);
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
    if (this._busy.has(id) || locked()) return;
    this._busy.add(id);
    try {
      // A toggle button does the opposite of the car's state.
      const action = actionOf(id, hass, ents);
      if (NEEDS_CONFIRM.has(action) && !(await confirm(this, t(hass, `confirm.${action}`)))) return;
      const c = quickActionCall(action, ents);
      if (!c) return;
      const wait = confirmation(action, ents);
      this._show(id, 'waiting');
      lock();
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
      (id) =>
        KNOWN.has(id) &&
        (TOGGLES[id]
          ? TOGGLES[id].some((a) => quickActionCall(a, ents))
          : quickActionCall(id, ents)),
    );
    if (!ids.length) return nothing;
    const last = this._lastId && this._feedback[this._lastId];
    return html`<div class="block">
      <div class="actions">
        ${ids.map((id) => {
          // Toggle buttons show the car's state: green locked, orange not locked or open.
          const s = LOOK[id] ? stateOf(id, hass, ents) : null;
          const look = s === null ? undefined : LOOK[id]![s ? 'on' : 'off'];
          const label = look ? t(hass, `qa.${look[1]}`) : t(hass, `qa.${id}`);
          const hint = look ? t(hass, `qa.tap_${actionOf(id, hass, ents).split('_')[0]}`) : '';
          const full = look ? `${label}. ${hint}` : label;
          const fb = this._feedback[id];
          return html`<button
            class="action ${id} ${fb ?? ''} ${look?.[2] ?? ''}"
            aria-label=${fb ? `${full}: ${t(hass, `qa.${fb}`)}` : full}
            title=${full}
            ?disabled=${locked()}
            @click=${() => void this._tap(id)}
          >
            <span class="well"><ha-icon .icon=${look?.[0] ?? ICONS[id]}></ha-icon></span>
            <span class="name">${label}</span>
          </button>`;
        })}
      </div>
      ${
        this.compact
          ? nothing
          : html`<p class="line ${last || (locked() ? 'waiting' : 'ready')}" role="status">
              ${t(hass, last ? `qa.${last}` : locked() ? 'lock.wait' : 'qa.ready')}
            </p>`
      }
    </div>`;
  }

  static styles = [
    css`
      button:disabled {
        opacity: 0.5;
        cursor: default;
      }
    `,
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
      .ok .well {
        border-color: var(--lmc-c-ok);
        background: color-mix(in srgb, var(--lmc-c-ok) 22%, transparent);
        color: var(--lmc-c-ok);
      }
      .warn .well {
        border-color: var(--lmc-c-warning);
        background: color-mix(in srgb, var(--lmc-c-warning) 22%, transparent);
        color: var(--lmc-c-warning);
      }
      .ok .name {
        color: var(--lmc-c-ok);
      }
      .lit .well {
        border-color: var(--lmc-c-accent);
        background: color-mix(in srgb, var(--lmc-c-accent) 22%, transparent);
        color: var(--lmc-c-accent);
      }
      .warn .name {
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
