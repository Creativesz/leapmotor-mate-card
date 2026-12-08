import { LockWatch, lock, locked } from '../../core/lock';
import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import type { VehicleEntities } from '../../core/resolve';
import { activeItems, type ActiveItem } from '../../core/active';
import { t } from '../../core/i18n';
import { convert } from '../../core/units';
import { blockStyles, moreInfo, numText } from './format';

/** The car's heating needs a minute to confirm, so a tapped chip stays dimmed for at most this long. */
const PENDING_MS = 60000;

/** What is switched on right now, as chips; a tap switches one off where the car has a button for it. */
export class LmcActive extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _pending: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _pending = new Set<string>();
  protected readonly lockWatch = new LockWatch(this);
  private _timers = new Set<ReturnType<typeof setTimeout>>();

  disconnectedCallback() {
    super.disconnectedCallback();
    this._timers.forEach(clearTimeout);
    this._timers.clear();
  }

  private _setPending(id: string, on: boolean) {
    const next = new Set(this._pending);
    if (on) next.add(id);
    else next.delete(id);
    this._pending = next;
  }

  private async _tap(item: ActiveItem) {
    const { hass, ents } = this;
    const button = item.off && ents?.[item.off];
    if (!hass || !button) {
      if (item.entity) moreInfo(this, item.entity);
      return;
    }
    if (this._pending.has(item.id) || locked()) return;
    lock();
    this._setPending(item.id, true);
    const timer = setTimeout(() => {
      this._timers.delete(timer);
      this._setPending(item.id, false);
    }, PENDING_MS);
    this._timers.add(timer);
    try {
      await hass.callService('button', 'press', undefined, { entity_id: button });
    } catch {
      this._setPending(item.id, false);
    }
  }

  private _text(hass: HomeAssistant, item: ActiveItem): string {
    let shown = item.value ?? t(hass, 'step.on');
    const n = Number(item.value);
    if (item.value !== undefined && Number.isFinite(n)) {
      const [value, unit] = item.unit ? convert(hass, n, item.unit) : [n, ''];
      shown = `${numText(hass, value, value % 1 && unit !== '°F' ? 1 : 0)} ${unit}`.trim();
    }
    return t(hass, item.label, { state: shown, value: shown });
  }

  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const items = activeItems(hass, ents);
    return html`<div class="block">
      <h3 class="title">${t(hass, 'active.title')}</h3>
      ${
        items.length
          ? html`<div class="chips">
              ${items.map((item) => {
                const off = !!(item.off && ents[item.off]);
                const waiting = this._pending.has(item.id);
                const text = this._text(hass, item);
                const hint = off ? `${text}. ${t(hass, 'active.tap_off')}` : text;
                return html`<button
                  class="chip ${waiting ? 'waiting' : ''}"
                  title=${hint}
                  ?disabled=${off && locked()}
                  aria-label=${hint}
                  @click=${() => void this._tap(item)}
                >
                  <ha-icon .icon=${item.icon}></ha-icon>
                  <span>${text}</span>
                  ${off ? html`<ha-icon class="x" icon="mdi:close"></ha-icon>` : nothing}
                </button>`;
              })}
            </div>`
          : html`<p class="none">${t(hass, 'active.none')}</p>`
      }
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .title,
      .none {
        text-align: center;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
      }
      .chip:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .chip {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 32px;
        padding: 4px 12px;
        border: 1px solid var(--lmc-c-accent);
        border-radius: 999px;
        background: color-mix(in srgb, var(--lmc-c-accent) 18%, transparent);
        font-size: 0.8125em;
        font-weight: 600;
        --mdc-icon-size: 16px;
      }
      .chip .x {
        margin-right: -4px;
        opacity: 0.6;
      }
      .waiting {
        opacity: 0.5;
        cursor: progress;
      }
      .none {
        margin: 0;
        font-size: 0.8125em;
        color: var(--lmc-c-muted);
      }
    `,
  ];
}

if (!customElements.get('lmc-active')) customElements.define('lmc-active', LmcActive);
