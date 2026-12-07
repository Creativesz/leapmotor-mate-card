import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, LmcConfig } from '../../types';
import { str, type VehicleEntities } from '../../core/resolve';
import { t } from '../../core/i18n';
import { convert } from '../../core/units';
import { carColorHex } from '../../core/colors';
import { DEFAULT_STYLE, STYLES } from '../../core/styles';
import { DASH, blockStyles, moreInfo, numText, placeText } from './format';

type MapCard = HTMLElement & { hass?: HomeAssistant };

function coords(attrs: Record<string, unknown> | undefined): [number, number] | null {
  const lat = attrs?.latitude;
  const lon = attrs?.longitude;
  return typeof lat === 'number' && typeof lon === 'number' ? [lat, lon] : null;
}

function haversineKm([lat1, lon1]: [number, number], [lat2, lon2]: [number, number]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(a));
}

function locationText(hass: HomeAssistant, trackerId: string): string {
  const state = str(hass, trackerId);
  if (state === null) return DASH;
  if (state !== 'not_home') return placeText(hass, state);
  const car = coords(hass.states[trackerId]?.attributes);
  const home = coords(hass.states['zone.home']?.attributes);
  if (!car || !home) return t(hass, 'location.away_plain');
  const [distance, unit] = convert(hass, haversineKm(home, car), 'km');
  return t(hass, 'location.away', { distance: `${numText(hass, distance, 1)} ${unit}` });
}

/** Marker colour for the map card: the car's paint, else the card's accent as the map understands it. */
function markerColor(config: LmcConfig | undefined, dark: boolean): string {
  const accent = (STYLES[config?.style ?? DEFAULT_STYLE] ?? STYLES.clean)[dark ? 'dark' : 'light'][
    '--lmc-accent'
  ];
  return (
    (config && carColorHex(config)) ??
    config?.colors?.accent ??
    (accent.startsWith('#') ? accent : 'primary')
  );
}

export class LmcLocation extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _map: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _map?: MapCard;
  private _mapKey?: string;

  updated() {
    const tracker = this.ents?.location;
    if (!tracker || !this.hass) return;
    const config = {
      type: 'map',
      // label_mode icon: the marker shows the tracker's icon instead of initials like "LM0".
      entities: [
        {
          entity: tracker,
          label_mode: 'icon',
          color: markerColor(this.config, this.hass.themes?.darkMode ?? false),
        },
      ],
      aspect_ratio: '16:7',
      theme_mode: 'auto',
      hours_to_show: 0,
      default_zoom: 14,
    };
    const key = JSON.stringify(config);
    // Created once per map config (or still on its way); hass updates are only passed on.
    if (key === this._mapKey) {
      if (this._map) this._map.hass = this.hass;
      return;
    }
    // Absent outside HA (tests, preview).
    if (!window.loadCardHelpers) return;
    this._mapKey = key;
    void window
      .loadCardHelpers()
      .then((helpers) => {
        if (key !== this._mapKey) return;
        const map = helpers.createCardElement(config);
        map.hass = this.hass;
        this._map = map;
      })
      .catch(() => (this._mapKey = undefined));
  }

  render() {
    const { hass } = this;
    const tracker = this.ents?.location;
    if (!hass || !tracker || !hass.states[tracker]) return nothing;
    const text = locationText(hass, tracker);
    const color = markerColor(this.config, hass.themes?.darkMode ?? false);
    // The map card's per-entity `color` only tints the selected outline (HA 2026.12); the marker
    // border and tail read --ha-marker-color, which inherits into the map's shadow DOM.
    const markerVar = `--ha-marker-color: ${color === 'primary' ? 'var(--primary-color)' : color}`;
    return html`<div class="block">
      <button class="zone" aria-label="${text}" @click=${() => moreInfo(this, tracker)}>
        <span class="label">${t(hass, 'location.title')}</span><span class="place">${text}</span>
      </button>
      ${this._map ? html`<div class="map" style=${markerVar}>${this._map}</div>` : nothing}
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .map {
        overflow: hidden;
        border-radius: var(--lmc-c-radius-inner);
        /* The map card brings its own card chrome; the wrapper owns the shape. */
        --ha-card-border-radius: 0;
        --ha-card-box-shadow: none;
        --ha-card-border-width: 0;
      }
      .zone {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        width: 100%;
        min-height: 40px;
        text-align: left;
      }
      .place {
        font-weight: 700;
      }
      .map {
        margin-top: 8px;
      }
    `,
  ];
}

if (!customElements.get('lmc-location')) customElements.define('lmc-location', LmcLocation);
