import { LitElement, css, html } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import type { HomeAssistant, StyleName } from '../../types';
import { t } from '../../core/i18n';
import { DEFAULT_STYLE, STYLES, STYLE_OPTIONS } from '../../core/styles';

/**
 * The styles below each other, each with a small sample of its colours and one line about it.
 * Fires `lmc-change` with the chosen style.
 */
export class LmcStylePicker extends LitElement {
  static properties = {
    hass: { attribute: false },
    value: { attribute: false },
  };

  hass?: HomeAssistant;
  value: StyleName = DEFAULT_STYLE;

  render() {
    const hass = this.hass;
    if (!hass) return html``;
    const mode = (hass.themes?.darkMode ?? true) ? 'dark' : 'light';
    return html`<div role="radiogroup" aria-label=${t(hass, 'editor.style')}>
      ${STYLE_OPTIONS.map(({ value, label }) => {
        const p = STYLES[value][mode];
        return html`<label class="option" data-style=${value}>
          <input
            type="radio"
            name="style"
            .checked=${this.value === value}
            @change=${() => this.dispatchEvent(new CustomEvent('lmc-change', { detail: value }))}
          />
          <span
            class="sample"
            aria-hidden="true"
            style=${styleMap({ background: p['--lmc-sky'] ?? p['--lmc-bg'] })}
          >
            <span style=${styleMap({ background: p['--lmc-surface'] })}></span>
            <span
              style=${styleMap({ background: p['--lmc-accent'], 'box-shadow': p['--lmc-glow'] })}
            ></span>
          </span>
          <span class="text">
            <span class="name">${label}</span>
            <span class="desc">${t(hass, `editor.style_desc.${value}`)}</span>
          </span>
        </label>`;
      })}
    </div>`;
  }

  static styles = css`
    [role='radiogroup'] {
      display: grid;
      gap: 8px;
    }
    .option {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      padding: 8px 12px;
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      cursor: pointer;
    }
    .option:has(input:checked) {
      border-color: var(--primary-color);
      box-shadow: inset 0 0 0 1px var(--primary-color);
    }
    .option:has(input:focus-visible) {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    input {
      flex: none;
      width: 18px;
      height: 18px;
      margin: 0;
      accent-color: var(--primary-color);
    }
    .sample {
      display: flex;
      flex: none;
      align-items: center;
      gap: 4px;
      box-sizing: border-box;
      width: 52px;
      height: 32px;
      padding: 6px;
      border: 1px solid var(--divider-color);
      border-radius: 8px;
    }
    .sample > span {
      flex: 1;
      height: 100%;
      border-radius: 4px;
    }
    .sample > span + span {
      flex: none;
      width: 12px;
      height: 12px;
      border-radius: 50%;
    }
    .text {
      display: grid;
      gap: 2px;
      min-width: 0;
    }
    .name {
      font-weight: 500;
    }
    .desc {
      color: var(--secondary-text-color);
      font-size: 0.875em;
    }
  `;
}

if (!customElements.get('lmc-style-picker'))
  customElements.define('lmc-style-picker', LmcStylePicker);
