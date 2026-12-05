import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant } from '../../types';
import { t } from '../../core/i18n';
import type { MoveDetail } from './sortable';
import './sortable';

export interface ToggleItem {
  id: string;
  label: string;
  icon?: string;
}

/**
 * Switch per item, rows reordered by dragging. `items` holds every option; `on` the enabled ids
 * in their order. Enabled rows come first, so the visible order is the stored order.
 * Fires `lmc-change` with the new enabled ids in order.
 */
export class LmcToggleList extends LitElement {
  static properties = {
    hass: { attribute: false },
    items: { attribute: false },
    on: { attribute: false },
    _order: { state: true },
  };

  hass?: HomeAssistant;
  items: ToggleItem[] = [];
  on: string[] = [];
  /** Display order, kept across toggles so a switched-off row stays where it was. */
  private _order?: string[];

  willUpdate(changed: Map<string, unknown>) {
    const ids = (items?: ToggleItem[]) => items?.map((i) => i.id).join() ?? '';
    if (changed.has('items') && ids(changed.get('items') as ToggleItem[]) !== ids(this.items))
      this._order = undefined;
  }

  private get _rows(): ToggleItem[] {
    const byId = new Map(this.items.map((i) => [i.id, i]));
    const all = this.items.map((i) => i.id);
    const base = this._order ?? [...this.on, ...all.filter((id) => !this.on.includes(id))];
    const ids = [...base, ...all.filter((id) => !base.includes(id))];
    return ids.filter((id) => byId.has(id)).map((id) => byId.get(id)!);
  }

  private _emit(order: string[], on: Set<string>) {
    this._order = order;
    this.dispatchEvent(new CustomEvent('lmc-change', { detail: order.filter((id) => on.has(id)) }));
  }

  private _toggle(id: string, value: boolean) {
    const on = new Set(this.on);
    if (value) on.add(id);
    else on.delete(id);
    this._emit(
      this._rows.map((r) => r.id),
      on,
    );
  }

  private _move(e: CustomEvent<MoveDetail>) {
    const order = this._rows.map((r) => r.id);
    const [id] = order.splice(e.detail.from, 1);
    order.splice(e.detail.to, 0, id);
    this._emit(order, new Set(this.on));
  }

  render() {
    const hass = this.hass;
    if (!hass) return html``;
    return html`<lmc-sortable
      .itemStyles=${LmcToggleList.styles}
      .items=${this._rows}
      .handleLabel=${t(hass, 'editor.drag')}
      .renderItem=${(item: ToggleItem) =>
        html`<label class="item" data-id=${item.id}>
          ${item.icon ? html`<ha-icon icon=${item.icon}></ha-icon>` : nothing}
          <span class="label">${item.label}</span>
          <ha-switch
            .checked=${this.on.includes(item.id)}
            @change=${(e: Event) => this._toggle(item.id, (e.target as HTMLInputElement).checked)}
          ></ha-switch>
        </label>`}
      @lmc-move=${this._move}
    ></lmc-sortable>`;
  }

  static styles = css`
    .item {
      display: flex;
      align-items: center;
      gap: 12px;
      min-height: 48px;
      padding-right: 4px;
      cursor: pointer;
    }
    .item ha-icon {
      color: var(--secondary-text-color);
    }
    .label {
      flex: 1;
    }
  `;
}

if (!customElements.get('lmc-toggle-list')) customElements.define('lmc-toggle-list', LmcToggleList);
