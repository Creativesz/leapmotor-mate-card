import { css } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { num, str, type VehicleEntities } from '../../core/resolve';
import { t } from '../../core/i18n';
import { convert } from '../../core/units';
import type { ConfirmDetail } from '../confirm-dialog';

export const DASH = '–';

/** Number in the user's locale with a fixed number of decimals. */
export function numText(hass: HomeAssistant, n: number, digits: number): string {
  return new Intl.NumberFormat(hass.locale?.language ?? hass.language, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

/** Numeric state in the card's units, or null when missing/unknown/unavailable. */
export function reading(hass: HomeAssistant, id: string | undefined, digits: number) {
  const n = num(hass, id);
  if (n === null) return null;
  const raw = hass.states[id!]?.attributes.unit_of_measurement;
  const [value, unit] = convert(hass, n, typeof raw === 'string' ? raw : '');
  // Whole numbers read better in psi and °F.
  return { text: numText(hass, value, unit === 'psi' || unit === '°F' ? 0 : digits), unit };
}

/** The reading with its unit, or an en dash. */
export function fmt(hass: HomeAssistant, id: string | undefined, digits: number): string {
  const r = reading(hass, id, digits);
  if (!r) return DASH;
  return r.unit ? `${r.text} ${r.unit}` : r.text;
}

/** An amount in Home Assistant's currency. */
export function money(hass: HomeAssistant, n: number): string {
  return new Intl.NumberFormat(hass.locale?.language ?? hass.language, {
    style: 'currency',
    currency: hass.config?.currency || 'EUR',
  }).format(n);
}

export function moreInfo(el: HTMLElement, entityId: string): void {
  el.dispatchEvent(
    new CustomEvent('hass-more-info', { bubbles: true, composed: true, detail: { entityId } }),
  );
}

/** Asks the card's confirm dialog through a bubbling, composed `lmc-confirm` event. */
export function confirm(el: HTMLElement, text: string): Promise<boolean> {
  return new Promise((resolve) =>
    el.dispatchEvent(
      new CustomEvent<ConfirmDetail>('lmc-confirm', {
        bubbles: true,
        composed: true,
        detail: { text, resolve },
      }),
    ),
  );
}

/** Short date and time in the user's locale and HA's time zone setting. */
export function dateTimeText(hass: HomeAssistant, ms: number): string {
  const timeZone = hass.locale?.time_zone === 'server' ? hass.config?.time_zone : undefined;
  return new Intl.DateTimeFormat(hass.lmc?.dateLocale ?? hass.locale?.language ?? hass.language, {
    dateStyle: 'short',
    timeStyle: 'short',
    hour12: hass.lmc?.hour12,
    timeZone,
  }).format(ms);
}

/** Tracker state as a place: Home, a zone's name, or Away for not_home/null. */
export function placeText(hass: HomeAssistant, state: string | null): string {
  if (state === 'home') return t(hass, 'location.home');
  if (state === null || state === 'not_home') return t(hass, 'location.away_plain');
  const name = hass.states[`zone.${state}`]?.attributes.friendly_name;
  return typeof name === 'string' ? name : state;
}

/** 95 → "1 hr 35 min" (locale units). */
export function hoursMinutes(hass: HomeAssistant, min: number): string {
  const unit = (n: number, u: string) =>
    new Intl.NumberFormat(hass.locale?.language ?? hass.language, {
      style: 'unit',
      unit: u,
      unitDisplay: 'short',
    }).format(n);
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return [h ? unit(h, 'hour') : '', m || !h ? unit(m, 'minute') : ''].filter(Boolean).join(' ');
}

/** Parked / ready / driving / charging, as one key for the status word. */
export function statusKey(hass: HomeAssistant, ents: VehicleEntities): string {
  if (str(hass, ents.charging) === 'on') return 'charging';
  const gear = str(hass, ents.gear);
  if ((num(hass, ents.speed) ?? 0) > 0 || gear === 'D' || gear === 'R') return 'driving';
  if (str(hass, ents.ready) === 'on') return 'ready';
  return 'parked';
}

/** The configured name, else the device's own name. */
export function carName(
  hass: HomeAssistant,
  ents: VehicleEntities,
  config: LmcConfig | undefined,
): string {
  if (config?.name) return config.name;
  const deviceId = Object.values(ents)
    .map((id) => hass.entities[id]?.device_id)
    .find(Boolean);
  const device = deviceId ? hass.devices[deviceId] : undefined;
  return device?.name_by_user ?? device?.name ?? 'Leapmotor';
}
/** Shared by every block. Colour tokens (--lmc-c-*) are resolved once on the card's ha-card. */
export const blockStyles = css`
  :host {
    display: block;
  }
  /* The card's panels own the padding; blocks only stack inside them. */
  .block {
    padding: 0;
  }
  button {
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    font: inherit;
    color: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }
  button:focus-visible {
    outline: 2px solid var(--lmc-c-accent);
    outline-offset: 2px;
  }
  .title {
    margin: 0 0 8px;
    font-size: 1em;
    font-weight: 600;
  }
  /* Small uppercase label, as on the car's own dashboard. */
  .label {
    font-size: 0.6875em;
    font-weight: 600;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--lmc-c-muted);
  }
  @media (prefers-reduced-motion: no-preference) {
    button {
      transition:
        transform 0.12s ease,
        opacity 0.12s ease;
    }
    button:active {
      transform: scale(0.96);
    }
  }
`;
