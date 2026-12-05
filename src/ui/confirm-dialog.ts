import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant } from '../types';
import { t } from '../core/i18n';

/** Detail of the bubbling, composed `lmc-confirm` event blocks dispatch to ask the card. */
export interface ConfirmDetail {
  text: string;
  resolve: (ok: boolean) => void;
}

export class LmcConfirmDialog extends LitElement {
  static properties = {
    hass: { attribute: false },
    _text: { state: true },
  };

  hass?: HomeAssistant;
  private _text?: string;
  private _resolve?: (ok: boolean) => void;

  async ask(text: string): Promise<boolean> {
    this._resolve?.(false);
    this._text = text;
    const result = new Promise<boolean>((resolve) => (this._resolve = resolve));
    await this.updateComplete;
    this.renderRoot.querySelector<HTMLButtonElement>('button.cancel')?.focus();
    return result;
  }

  // Arrow so Lit binds `this`; stop Escape so a surrounding HA dialog stays open.
  private _onKeydown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    e.preventDefault();
    this._close(false);
  };

  private _close(ok: boolean) {
    const resolve = this._resolve;
    this._resolve = undefined;
    this._text = undefined;
    resolve?.(ok);
  }

  private _label(key: string, fallback: string) {
    return this.hass ? t(this.hass, key) : fallback;
  }

  render() {
    if (this._text === undefined) return nothing;
    return html`<div class="backdrop">
      <div role="alertdialog" aria-modal="true" aria-labelledby="text" @keydown=${this._onKeydown}>
        <p id="text">${this._text}</p>
        <div class="actions">
          <button class="cancel" @click=${() => this._close(false)}>
            ${this._label('confirm.cancel', 'Cancel')}
          </button>
          <button class="confirm" @click=${() => this._close(true)}>
            ${this._label('confirm.ok', 'Confirm')}
          </button>
        </div>
      </div>
    </div>`;
  }

  static styles = css`
    .backdrop {
      position: absolute;
      inset: 0;
      z-index: 10;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
      background: rgb(0 0 0 / 0.5);
    }
    [role='alertdialog'] {
      width: 100%;
      max-width: 320px;
      padding: 20px 16px 16px;
      background: var(--lmc-c-bg);
      color: var(--lmc-c-text);
      border-radius: var(--lmc-c-radius);
      box-shadow: 0 0 0 1px var(--lmc-line);
    }
    p {
      margin: 0 0 16px;
    }
    .actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
    }
    button {
      min-height: 40px;
      padding: 0 16px;
      font: inherit;
      font-weight: 500;
      cursor: pointer;
      border: 0;
      border-radius: 20px;
      background: var(--lmc-surface-2);
      color: var(--lmc-c-text);
    }
    button.confirm {
      background: var(--lmc-c-accent);
      color: var(--lmc-c-bg);
    }
    button:focus-visible {
      outline: 2px solid var(--lmc-c-accent);
      outline-offset: 2px;
    }
  `;
}
