import { LitElement, css, html, type CSSResult, type TemplateResult } from 'lit';

export interface MoveDetail {
  from: number;
  to: number;
}

/**
 * A list whose rows are reordered by dragging the handle (mouse and touch, via pointer events)
 * or with the arrow keys on the focused handle. Fires `lmc-move` with {from, to}; the owner
 * reorders its data and passes the new items back.
 */
export class LmcSortable<T = unknown> extends LitElement {
  static properties = {
    items: { attribute: false },
    renderItem: { attribute: false },
    handleLabel: { attribute: false },
    itemStyles: { attribute: false },
    _drag: { state: true },
  };

  items: T[] = [];
  renderItem: (item: T, i: number) => TemplateResult = () => html``;
  handleLabel = 'Drag to reorder';
  /** The owner's styles for what renderItem draws: the rows live in this shadow root. */
  itemStyles?: CSSResult;

  firstUpdated() {
    if (!this.itemStyles) return;
    const root = this.shadowRoot!;
    const sheet = this.itemStyles.styleSheet;
    if (sheet) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    else
      root.append(
        Object.assign(document.createElement('style'), { textContent: this.itemStyles.cssText }),
      );
  }
  /** While dragging: the row being moved and where it would land. */
  private _drag?: { from: number; to: number };

  private _fire(from: number, to: number) {
    if (from !== to && to >= 0 && to < this.items.length)
      this.dispatchEvent(new CustomEvent<MoveDetail>('lmc-move', { detail: { from, to } }));
  }

  private _down(e: PointerEvent, i: number) {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this._drag = { from: i, to: i };
  }

  private _move(e: PointerEvent) {
    if (!this._drag) return;
    const rows = [...this.renderRoot.querySelectorAll<HTMLElement>('.row')];
    // Rows keep their original order in the DOM; the preview only changes their CSS order.
    let to = 0;
    rows.forEach((r, k) => {
      if (k === this._drag!.from) return;
      const box = r.getBoundingClientRect();
      if (e.clientY > box.top + box.height / 2) to++;
    });
    if (to !== this._drag.to) this._drag = { ...this._drag, to };
  }

  private _up() {
    if (!this._drag) return;
    const { from, to } = this._drag;
    this._drag = undefined;
    this._fire(from, to);
  }

  private _key(e: KeyboardEvent, i: number) {
    const by = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!by) return;
    e.preventDefault();
    this._fire(i, i + by);
  }

  /** CSS order of row i while dragging, so the list previews the drop without re-rendering it. */
  private _order(i: number): number {
    const d = this._drag;
    if (!d) return i;
    if (i === d.from) return d.to;
    const rest = i - (i > d.from ? 1 : 0);
    return rest >= d.to ? rest + 1 : rest;
  }

  render() {
    return html`${this.items.map(
      (item, i) =>
        html`<div
          class="row ${this._drag?.from === i ? 'dragging' : ''}"
          style="order:${this._order(i)}"
        >
          <button
            class="handle"
            aria-label=${this.handleLabel}
            title=${this.handleLabel}
            @pointerdown=${(e: PointerEvent) => this._down(e, i)}
            @pointermove=${this._move}
            @pointerup=${this._up}
            @pointercancel=${() => (this._drag = undefined)}
            @keydown=${(e: KeyboardEvent) => this._key(e, i)}
          >
            <ha-icon icon="mdi:drag"></ha-icon>
          </button>
          <div class="content">${this.renderItem(item, i)}</div>
        </div>`,
    )}`;
  }

  static styles = css`
    :host {
      display: flex;
      flex-direction: column;
    }
    /* Top-aligned: an expanded row (a preset) keeps its handle beside its header. */
    .row {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      min-height: 48px;
      border-radius: 8px;
    }
    .row.dragging {
      background: var(--secondary-background-color);
      box-shadow: 0 2px 8px rgb(0 0 0 / 0.25);
      position: relative;
      z-index: 1;
    }
    .handle {
      display: grid;
      place-items: center;
      flex: none;
      width: 40px;
      height: 48px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: var(--secondary-text-color);
      cursor: grab;
      touch-action: none;
    }
    .dragging .handle {
      cursor: grabbing;
    }
    .handle:focus-visible {
      outline: 2px solid var(--primary-color);
    }
    .content {
      flex: 1;
      min-width: 0;
    }
  `;
}

if (!customElements.get('lmc-sortable')) customElements.define('lmc-sortable', LmcSortable);
