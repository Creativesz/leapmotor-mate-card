import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, str, type VehicleEntities } from '../../core/resolve';
import { t } from '../../core/i18n';
import { DASH, blockStyles, moreInfo, numText } from './format';

/** Value with its unit, or the given unit when the sensor reports none. */
function withUnit(hass: HomeAssistant, id: string, fallback: string): string {
  const n = num(hass, id);
  if (n === null) return DASH;
  const unit = hass.states[id]?.attributes.unit_of_measurement;
  return `${numText(hass, n, 0)} ${typeof unit === 'string' && unit ? unit : fallback}`;
}

/** V2L in one quiet line: state, and power and energy only while it is in use. Opt-in block. */
export class LmcV2l extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;

  render() {
    const { hass, ents } = this;
    if (!hass || !ents) return nothing;
    const { v2l_active: activeId, v2l_power: powerId, v2l_session_energy: energyId } = ents;
    const id = activeId ?? powerId ?? energyId;
    if (!id) return nothing;
    const active = str(hass, activeId) === 'on';
    return html`<button class="v2l ${active ? 'on' : ''}" @click=${() => moreInfo(this, id)}>
      <span class="dot"></span><span class="name">V2L</span>
      ${
        active
          ? html`<span class="val">
              ${powerId ? withUnit(hass, powerId, 'W') : nothing}
              ${energyId ? html`<span class="muted">${withUnit(hass, energyId, 'Wh')}</span>` : nothing}
            </span>`
          : html`<span class="val muted">${t(hass, 'v2l.inactive')}</span>`
      }
    </button>`;
  }

  static styles = [
    blockStyles,
    css`
      .v2l {
        display: flex;
        align-items: center;
        gap: 8px;
        width: 100%;
        min-height: 32px;
        font-size: 0.875em;
        text-align: left;
      }
      .name {
        font-weight: 600;
      }
      .val {
        margin-left: auto;
        display: flex;
        gap: 10px;
        font-weight: 600;
      }
      .muted {
        color: var(--lmc-c-muted);
        font-weight: 400;
      }
      .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--lmc-c-muted);
      }
      .on .dot {
        background: var(--lmc-c-ok);
      }
    `,
  ];
}

if (!customElements.get('lmc-v2l')) customElements.define('lmc-v2l', LmcV2l);
