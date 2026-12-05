import { LitElement, css, html } from 'lit';
import type { BlockName, HomeAssistant } from '../../types';
import { t } from '../../core/i18n';
import { ALL_BLOCKS, DEFAULT_BLOCKS, PANELS, panelOf, type Panel } from '../card';
import type { MoveDetail } from './sortable';
import './sortable';
import './toggle-list';

/**
 * The blocks grouped as the card draws them: one draggable group per panel, its blocks inside.
 * Fires `lmc-change` with the enabled blocks, panel by panel, in order.
 */
export class LmcBlocksEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    blocks: { attribute: false },
    _order: { state: true },
  };

  hass?: HomeAssistant;
  blocks: BlockName[] = [];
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

  render() {
    const hass = this.hass;
    if (!hass) return html``;
    return html`<lmc-sortable
      .itemStyles=${LmcBlocksEditor.styles}
      .items=${this._panels}
      .handleLabel=${t(hass, 'editor.drag')}
      .renderItem=${(p: Panel) =>
        html`<div class="group" data-panel=${p}>
          <label class="title">
            <span>${t(hass, `editor.panel.${p}`)}</span>
            <ha-switch
              .checked=${this._on(p).length > 0}
              @change=${(e: Event) => {
                const on = (e.target as HTMLInputElement).checked;
                // Switching a panel on brings back its usual blocks.
                const blocks = on ? DEFAULT_BLOCKS.filter((b) => panelOf(b) === p) : [];
                this._emit(this._panels, (q) => (q === p ? blocks : this._on(q)));
              }}
            ></ha-switch>
          </label>
          <lmc-toggle-list
            .hass=${hass}
            .items=${ALL_BLOCKS.filter((b) => panelOf(b) === p).map((b) => ({
              id: b,
              label: t(hass, `editor.block.${b}`),
            }))}
            .on=${this._on(p)}
            @lmc-change=${(e: CustomEvent<BlockName[]>) =>
              this._emit(this._panels, (q) => (q === p ? e.detail : this._on(q)))}
          ></lmc-toggle-list>
        </div>`}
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
      margin: 4px 0 8px;
      border: 1px solid var(--divider-color);
      border-radius: 12px;
      padding: 0 4px 4px 12px;
    }
    .title {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 48px;
      padding-right: 4px;
      font-weight: 500;
      cursor: pointer;
    }
  `;
}

if (!customElements.get('lmc-blocks-editor'))
  customElements.define('lmc-blocks-editor', LmcBlocksEditor);
