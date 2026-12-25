import { LitElement, css, html, nothing, svg } from 'lit';
import { LockWatch, lock, locked } from '../../core/lock';
import { styleMap } from 'lit/directives/style-map.js';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, str, type VehicleEntities } from '../../core/resolve';
import { NEEDS_CONFIRM, quickActionCall, waitForState } from '../../core/commands';
import type { LogicalKey } from '../../core/keys';
import { carColorHex } from '../../core/colors';
import { carPhoto } from '../../core/photos';
import { t } from '../../core/i18n';
import { toBar } from '../../core/units';
import { DASH, blockStyles, carName, confirm, fmt, moreInfo, reading, statusKey } from './format';

const DOORS = ['front_left', 'front_right', 'rear_left', 'rear_right'] as const;
type Corner = 'fl' | 'fr' | 'rl' | 'rr';
const CORNERS: Corner[] = ['fl', 'fr', 'rl', 'rr'];
const DOOR_OF: Record<Corner, (typeof DOORS)[number]> = {
  fl: 'front_left',
  fr: 'front_right',
  rl: 'rear_left',
  rr: 'rear_right',
};

interface Chip {
  cls: string;
  text: string;
  id: string;
  warn: boolean;
}

const okGlyph = svg`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"
  fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
const warnGlyph = svg`<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 1.5 15 14H1zM8 6v3.5M8 11.5v.5"
  fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>`;
// Top-down car, front up, in a 100 × 220 box. Door x = body edge, y = hinge → door end.
const DOOR_GEOMETRY: Record<Corner, [number, number, number, number]> = {
  fl: [9, 94, 126, 35],
  rl: [8.5, 128, 160, 35],
  fr: [91, 94, 126, -35],
  rr: [91.5, 128, 160, -35],
};
const WINDOW_X: Record<Corner, [number, number]> = {
  fl: [13, 92],
  rl: [13, 128],
  fr: [81, 92],
  rr: [81, 128],
};

const lockGlyph = (locked: boolean) => svg`<svg viewBox="0 0 20 20" aria-hidden="true">
  <rect x="4" y="9" width="12" height="9" rx="2" fill="currentColor" />
  <path d=${locked ? 'M6.5 9V6.5a3.5 3.5 0 0 1 7 0V9' : 'M6.5 9V6.5a3.5 3.5 0 0 1 6.8-1.2'}
    fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
</svg>`;

/** Panel 2 top: status pills, the car (picture or diagram), the status word. */
export class LmcCar extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _lockPending: { state: true },
    _photoFailed: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _lockPending = false;
  private _photoFailed?: string;
  protected readonly lockWatch = new LockWatch(this);
  /** `image`: unset = Leapmotor's photo, 'drawing' = the diagram, else a URL. */
  private _photoUrl(): { url: string; credit: boolean } | undefined {
    const img = this.config?.image;
    if (img === 'drawing') return undefined;
    // 'mate' is what cards from before v0.12 have; it means the default now.
    if (img && img !== 'mate') return { url: img, credit: false };
    const url = this.config && carPhoto(this.config);
    return url ? { url, credit: true } : undefined;
  }

  private async _tapLock(id: string) {
    const hass = this.hass!;
    const state = str(hass, id);
    if (state !== 'locked' && state !== 'unlocked') return moreInfo(this, id);
    if (this._lockPending || locked()) return;
    const action = state === 'locked' ? 'unlock' : 'lock';
    if (NEEDS_CONFIRM.has(action) && !(await confirm(this, t(hass, 'confirm.unlock')))) return;
    const c = quickActionCall(action, this.ents!);
    if (!c) return;
    this._lockPending = true;
    lock();
    try {
      await hass.callService(c.domain, c.service, c.data, c.target);
      await waitForState(() => this.hass!, id, action === 'lock' ? 'locked' : 'unlocked');
    } catch {
      // The glyph keeps showing the real lock state; HA logs the failed call.
    } finally {
      this._lockPending = false;
    }
  }

  private _open(key: LogicalKey): boolean {
    return str(this.hass!, this.ents![key]) === 'on';
  }

  /** Status pills: windows and doors always, trunk and sunshade only when open. */
  private _chips(hass: HomeAssistant, ents: VehicleEntities): Chip[] {
    const chips: Chip[] = [];
    const winOpen = this._open('any_window') || DOORS.some((d) => this._open(`window_${d}`));
    const winId = ents.any_window ?? DOORS.map((d) => ents[`window_${d}`]).find(Boolean);
    if (winId)
      chips.push({
        cls: 'windows',
        text: t(hass, winOpen ? 'chip.window_open' : 'chip.windows_closed'),
        id: winId,
        warn: winOpen,
      });
    const openDoors = DOORS.filter((d) => this._open(`door_${d}`));
    const lock = str(hass, ents.door_lock);
    const doorId = ents.any_door ?? ents.door_lock;
    if (openDoors.length === 1) {
      const d = openDoors[0];
      chips.push({
        cls: `doors ${d}`,
        text: t(hass, 'chip.door_open', { door: t(hass, `door.${d}`) }),
        id: ents[`door_${d}`]!,
        warn: true,
      });
    } else if (doorId) {
      const open = openDoors.length > 0 || this._open('any_door');
      const key = open
        ? 'chip.doors_open'
        : lock === 'unlocked'
          ? 'chip.doors_unlocked'
          : lock === 'locked'
            ? 'chip.doors_locked'
            : 'chip.doors_closed';
      chips.push({
        cls: 'doors',
        text: t(hass, key),
        id: open ? doorId : (ents.door_lock ?? doorId),
        warn: open || lock === 'unlocked',
      });
    }
    if (ents.trunk && this._open('trunk'))
      chips.push({ cls: 'trunk', text: t(hass, 'chip.trunk_open'), id: ents.trunk, warn: true });
    const shade = ents.sunshade ?? ents.sunshade_position;
    if (shade && (this._open('sunshade') || (num(hass, ents.sunshade_position) ?? 0) > 0))
      chips.push({ cls: 'sunshade', text: t(hass, 'chip.sunshade_open'), id: shade, warn: false });
    return chips;
  }

  private _car(hass: HomeAssistant, ents: VehicleEntities) {
    const [lo, hi] = this.config?.tyre_range ?? [2.2, 2.9];
    const anyWindow = this._open('any_window');
    // Per-window sensors when present, otherwise any_window lights every window.
    const windowOpen = (c: Corner) =>
      ents[`window_${DOOR_OF[c]}`] ? this._open(`window_${DOOR_OF[c]}`) : anyWindow;
    const roofOpen = this._open('sunshade') || (num(hass, ents.sunshade_position) ?? 0) > 0;
    const lockId = ents.door_lock;
    const lockState = lockId ? str(hass, lockId) : null;
    const color = this.config ? carColorHex(this.config) : undefined;
    return html`<div class="car" style=${styleMap(color ? { '--lmc-car': color } : {})}>
      <svg viewBox="0 0 100 220" aria-hidden="true">
        <g class="wheels">
          <rect x="3" y="37" width="10" height="30" rx="3" />
          <rect x="87" y="37" width="10" height="30" rx="3" />
          <rect x="3" y="157" width="10" height="30" rx="3" />
          <rect x="87" y="157" width="10" height="30" rx="3" />
        </g>
        <ellipse class="body" cx="6" cy="76" rx="5" ry="3" />
        <ellipse class="body" cx="94" cy="76" rx="5" ry="3" />
        <path
          class="body"
          d="M50 6C76 6 88 12 89 34L92 120 91 190C90 207 80 214 50 214S10 207 9 190L8 120 11 34C12 12 24 6 50 6Z"
        />
        <path class="seam" d="M20 42Q50 33 80 42" />
        <path class="glass" d="M18 66Q50 56 82 66L78 90Q50 84 22 90Z" />
        <rect
          class="glass roof ${roofOpen ? 'open' : ''}"
          x="24"
          y="94"
          width="52"
          height="64"
          rx="8"
        />
        <path class="glass" d="M22 162Q50 167 78 162L80 175Q50 181 20 175Z" />
        ${CORNERS.map(
          (c) =>
            svg`<rect class="glass window ${c} ${windowOpen(c) ? 'open' : ''}" x=${WINDOW_X[c][0]} y=${WINDOW_X[c][1]} width="6" height="30" rx="2" />`,
        )}
        <path
          class="trunk ${this._open('trunk') ? 'open' : ''}"
          d="M18 184Q50 190 82 184L84 196C83 206 76 210 50 210S17 206 16 196Z"
        />
        ${CORNERS.map((c) => {
          const [x, y1, y2, swing] = DOOR_GEOMETRY[c];
          const open = this._open(`door_${DOOR_OF[c]}`);
          return svg`<line class="door ${c} ${open ? 'open' : ''}" x1=${x} y1=${y1} x2=${x} y2=${y2}
            transform=${open ? `rotate(${swing} ${x} ${y1})` : ''} />`;
        })}
      </svg>
      ${CORNERS.map((c) => {
        const id = ents[`tyre_${c}`];
        if (!id) return nothing;
        const n = num(hass, id);
        const bar = n === null ? null : toBar(n, hass.states[id].attributes.unit_of_measurement);
        const warn = bar !== null && (bar < lo || bar > hi);
        const label = `${t(hass, `tyre.${c}`)}: ${fmt(hass, id, 2)}${warn ? `, ${t(hass, 'tyre.out_of_range')}` : ''}`;
        return html`<button
          class="tyre ${c} ${warn ? 'warning' : ''}"
          aria-label=${label}
          title=${label}
          @click=${() => moreInfo(this, id)}
        >
          ${reading(hass, id, 2)?.text ?? DASH}
        </button>`;
      })}
      ${
        lockId
          ? html`<button
              class="lock ${lockState ?? ''} ${this._lockPending ? 'pending' : ''}"
              aria-label="${t(hass, 'tile.lock')}: ${
                this._lockPending
                  ? t(hass, 'state.pending')
                  : lockState === 'locked' || lockState === 'unlocked'
                    ? t(hass, `state.${lockState}`)
                    : DASH
              }"
              ?disabled=${(lockState === 'locked' || lockState === 'unlocked') && locked()}
              @click=${() => void this._tapLock(lockId)}
            >
              ${lockGlyph(lockState !== 'unlocked')}
            </button>`
          : nothing
      }
    </div>`;
  }

  render() {
    const { hass, ents, config } = this;
    if (!hass || !ents) return nothing;
    const status = statusKey(hass, ents);
    const name = carName(hass, ents, config);
    const photo = this._photoUrl();
    return html`<div class="block">
      <div class="chips">
        ${this._chips(hass, ents).map(
          (c) =>
            html`<button
              class="chip ${c.cls} ${c.warn ? 'warning' : ''}"
              @click=${() => moreInfo(this, c.id)}
            >
              ${c.warn ? warnGlyph : okGlyph}<span>${c.text}</span>
            </button>`,
        )}
      </div>
      ${
        photo && photo.url !== this._photoFailed
          ? html`<div class="photo ${photo.credit ? 'site' : ''}">
                <img
                  src=${photo.url}
                  alt=${name}
                  referrerpolicy="no-referrer"
                  @error=${() => (this._photoFailed = photo.url)}
                />
              </div>
              ${photo.credit ? html`<div class="credit">© Leapmotor</div>` : nothing}`
          : this._car(hass, ents)
      }
      <div class="state ${status}">${t(hass, `status.${status}`)}</div>
      <div class="name">${name}</div>
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .block {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 12px;
      }
      .chips {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
      }
      .chip {
        --tone: var(--lmc-c-ok);
        display: inline-flex;
        align-items: center;
        gap: 6px;
        min-height: 36px;
        padding: 0 14px 0 10px;
        border: 1px solid var(--tone);
        border-radius: 18px;
        background: color-mix(in srgb, var(--tone) 10%, transparent);
        color: var(--tone);
        font-size: 0.8125em;
        font-weight: 600;
      }
      .chip.warning {
        --tone: var(--lmc-c-warning);
      }
      .chip svg {
        width: 14px;
        height: 14px;
        flex: none;
      }
      .photo {
        position: relative;
        display: grid;
        place-items: center;
        width: 100%;
        padding-bottom: 8px;
      }
      /* The scene a style may put behind the car; it fades out towards the panel's edges. */
      .photo::before,
      .car::before {
        --lmc-fade:
          linear-gradient(90deg, transparent, #000 14%, #000 86%, transparent),
          linear-gradient(transparent, #000 16%, #000 80%, transparent);
        content: '';
        position: absolute;
        inset: -14px -12px 0;
        background: var(--lmc-car-scene-default, none) center / cover no-repeat;
        -webkit-mask: var(--lmc-fade);
        mask: var(--lmc-fade);
        -webkit-mask-composite: source-in;
        mask-composite: intersect;
        pointer-events: none;
      }
      /* Quieter behind the drawing: the tyre pressures are written over it. */
      .car::before {
        --lmc-fade:
          linear-gradient(90deg, transparent 12%, #000 30%, #000 70%, transparent 88%),
          linear-gradient(transparent, #000 16%, #000 80%, transparent);
        inset: 0 -64px;
        opacity: 0.4;
      }
      .photo img {
        position: relative;
        z-index: 1;
        display: block;
        max-width: 100%;
        max-height: 190px;
        object-fit: contain;
      }
      /* Their photos have wide margins above and below the car: cut those off. */
      .photo.site img {
        width: 100%;
        max-height: none;
        aspect-ratio: 5 / 2;
        object-fit: cover;
      }
      .credit {
        margin-top: -10px;
        align-self: flex-end;
        font-size: 0.625em;
        color: var(--lmc-c-muted);
      }
      /* Soft ground shadow under the picture; Leapmotor's photos bring their own. */
      .photo:not(.site)::after {
        content: '';
        position: absolute;
        bottom: 0;
        left: 15%;
        right: 15%;
        height: 22px;
        border-radius: 50%;
        background: var(
          --lmc-car-shadow-default,
          radial-gradient(closest-side, rgb(0 0 0 / 0.45), transparent)
        );
      }
      .car {
        --lmc-body: var(--lmc-car, var(--lmc-c-surface));
        --lmc-outline: color-mix(in srgb, var(--lmc-c-text) 35%, transparent);
        position: relative;
        width: 192px;
        height: 240px;
      }
      svg {
        display: block;
        overflow: visible;
      }
      .car > svg {
        position: absolute;
        left: 40px;
        width: 112px;
        height: 240px;
      }
      .body,
      .trunk {
        fill: var(--lmc-body);
        stroke: var(--lmc-outline);
        stroke-width: 1;
      }
      .seam {
        fill: none;
        stroke: var(--lmc-outline);
        stroke-width: 0.75;
      }
      .wheels {
        fill: color-mix(in srgb, var(--lmc-c-text) 40%, transparent);
      }
      .glass {
        fill: color-mix(in srgb, #0e1218 72%, var(--lmc-body));
        stroke: var(--lmc-outline);
        stroke-width: 0.75;
      }
      .door {
        stroke: var(--lmc-outline);
        stroke-width: 2;
        stroke-linecap: round;
      }
      .open {
        fill: color-mix(in srgb, var(--lmc-c-warning) 50%, var(--lmc-body));
        stroke: var(--lmc-c-warning);
        stroke-width: 1.5;
      }
      .door.open {
        stroke-width: 3;
      }
      .tyre {
        position: absolute;
        width: 40px;
        height: 40px;
        margin-top: -20px;
        border-radius: 20px;
        font-size: 0.8125em;
      }
      .tyre.fl,
      .tyre.rl {
        left: 0;
        text-align: right;
        padding-right: 4px;
      }
      .tyre.fr,
      .tyre.rr {
        right: 0;
        text-align: left;
        padding-left: 4px;
      }
      .tyre.fl,
      .tyre.fr {
        top: 23.6%;
      }
      .tyre.rl,
      .tyre.rr {
        top: 78.2%;
      }
      .tyre.warning {
        color: var(--lmc-c-warning);
        font-weight: 600;
        text-decoration: underline wavy;
        text-underline-offset: 3px;
      }
      .car > .lock {
        position: absolute;
        left: 50%;
        top: 57.3%;
        display: grid;
        place-items: center;
        width: 40px;
        height: 40px;
        margin: -20px 0 0 -20px;
        border-radius: 50%;
        background: var(--lmc-c-bg);
        box-shadow: 0 0 0 1px var(--lmc-line);
        color: var(--lmc-c-ok);
      }
      .car > .unlocked {
        color: var(--lmc-c-warning);
      }
      .car > .lock svg {
        width: 20px;
        height: 20px;
      }
      .pending {
        opacity: 0.5;
        cursor: progress;
      }
      .state {
        font-size: 1.125em;
        font-weight: 700;
        color: var(--lmc-c-ok);
      }
      .state.driving {
        color: var(--lmc-c-accent);
      }
      .name {
        margin-top: -8px;
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 0.8125em;
        color: var(--lmc-c-muted);
      }
    `,
  ];
}

if (!customElements.get('lmc-car')) customElements.define('lmc-car', LmcCar);
