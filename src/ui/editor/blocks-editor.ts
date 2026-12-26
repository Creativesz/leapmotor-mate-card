import { LitElement, css, html, nothing } from 'lit';
import type { BlockName, HomeAssistant } from '../../types';
import { t } from '../../core/i18n';
import { ALL_BLOCKS, DEFAULT_BLOCKS, PANELS, panelOf, type Panel } from '../card';
import type { MoveDetail } from './sortable';
import './sortable';
import './toggle-list';

/**
 * The blocks grouped as the card draws them: one draggable group per panel. Closed, a group names
 * the blocks that are on; open, it shows a switch per block and the settings of that panel.
 * Fires `lmc-change` with the enabled blocks, panel by panel, in order.
 */
export class LmcBlocksEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    blocks: { attribute: false },
    settings: { attribute: false },
    _order: { state: true },
    _open: { state: true },
  };

  hass?: HomeAssistant;
  blocks: BlockName[] = [];
  /** Fields that belong to a panel, drawn below its blocks. */
  settings: (panel: Panel) => unknown = () => nothing;
  private _open: Panel[] = [];
  /** Panel order, kept so a panel whose blocks are all off stays where it was. */
  private _order?: Panel[];

  private get _panels(): Panel[] {
    const base = this._order ?? [...new Set(this.blocks.map(panelOf))];
    return [...base, ...PANELS.filter((p) => !base.includes(p))];
  }

  private _emit(order: Panel[], on: (p: Panel) => BlockName[]) {
    this._order = order;
    this.dispatchEvent(new CustomEvent('lmc-change', { detail: order.flatMap(on) }));
  }

  private _on = (p: Panel) => this.blocks.filter((b) => panelOf(b) === p);

  private _group(hass: HomeAssistant, p: Panel) {
    const all = ALL_BLOCKS.filter((b) => panelOf(b) === p);
    const on = this._on(p);
    const open = this._open.includes(p);
    const name = (b: BlockName) => t(hass, `editor.block.${b}`);
    const title = t(hass, `editor.panel.${p}`);
    return html`<div class="group" data-panel=${p}>
      <div class="title">
        ${
          // A panel with a single block has nothing to choose inside: its own switch is enough.
          all.length > 1
            ? html`<button
                class="toggle"
                aria-expanded=${String(open)}
                @click=${() =>
                  (this._open = open ? this._open.filter((q) => q !== p) : [...this._open, p])}
              >
                <span class="text">
                  <span>${title}</span>
                  ${on.length && !open ? html`<span class="summary">${on.map(name).join(', ')}</span>` : nothing}
                </span>
                <ha-icon icon=${open ? 'mdi:chevron-up' : 'mdi:chevron-down'}></ha-icon>
              </button>`
            : html`<span class="text">${title}</span>`
        }
        <ha-switch
          aria-label=${title}
          .checked=${on.length > 0}
          @change=${(e: Event) => {
            const checked = (e.target as HTMLInputElement).checked;
            // Switching a panel on brings back its usual blocks.
            const blocks = checked ? DEFAULT_BLOCKS.filter((b) => panelOf(b) === p) : [];
            this._emit(this._panels, (q) => (q === p ? blocks : this._on(q)));
          }}
        ></ha-switch>
      </div>
      ${
        all.length > 1
          ? html`<div class="inside" ?hidden=${!open}>
              <lmc-toggle-list
                .hass=${hass}
                .items=${all.map((b) => ({ id: b, label: name(b) }))}
                .on=${on}
                @lmc-change=${(e: CustomEvent<BlockName[]>) =>
                  this._emit(this._panels, (q) => (q === p ? e.detail : this._on(q)))}
              ></lmc-toggle-list>
              ${this.settings(p)}
            </div>`
          : nothing
      }
    </div>`;
  }

  render() {
    const hass = this.hass;
    if (!hass) return html``;
    return html`<lmc-sortable
      .itemStyles=${LmcBlocksEditor.styles}
      .items=${this._panels}
      .handleLabel=${t(hass, 'editor.drag')}
      .renderItem=${(p: Panel) => this._group(hass, p)}
      @lmc-move=${(e: CustomEvent<MoveDetail>) => {
        const order = [...this._panels];
        const [p] = order.splice(e.detail.from, 1);
        order.splice(e.detail.to, 0, p);
        this._emit(order, this._on);
      }}
    ></lmc-sortable>`;
  }

  static styles = css`
    .group {
      margin: 0 0 8px;
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      padding: 0 4px 0 12px;
    }
    .title {
      display: flex;
      align-items: center;
      gap: 8px;
      min-height: 48px;
      padding-right: 4px;
      font-weight: 500;
    }
    .toggle {
      display: flex;
      flex: 1;
      align-items: center;
      gap: 8px;
      min-width: 0;
      min-height: 48px;
      padding: 6px 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }
    .toggle:focus-visible {
      outline: 2px solid var(--primary-color);
      border-radius: 8px;
    }
    .toggle ha-icon {
      flex: none;
      color: var(--secondary-text-color);
    }
    .text {
      display: grid;
      flex: 1;
      gap: 2px;
      min-width: 0;
    }
    .summary {
      color: var(--secondary-text-color);
      font-size: 0.875em;
      font-weight: 400;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .inside {
      padding-bottom: 8px;
    }
    .inside[hidden] {
      display: none;
    }
    .inside ha-form {
      display: block;
      padding: 8px 8px 4px 0;
    }
  `;
}

if (!customElements.get('lmc-blocks-editor'))
  customElements.define('lmc-blocks-editor', LmcBlocksEditor);
