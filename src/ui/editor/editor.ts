import { LitElement, css, html, nothing } from 'lit';
import type {
  BlockName,
  HomeAssistant,
  LmcConfig,
  Preset,
  QuickActionId,
  StyleName,
} from '../../types';
import { FAMILIES, MODELS, familyOf } from '../../core/capacity';
import { CAR_COLORS, carColorHex, colorsFor, toHex, toRgb, type Rgb } from '../../core/colors';
import { resolveVehicle } from '../../core/resolve';
import { DEFAULT_STYLE, STYLES, STYLE_OPTIONS } from '../../core/styles';
import { LANGUAGES, t, withLanguage } from '../../core/i18n';
import { withOptions } from '../../core/units';
import {
  ALL_QUICK_ACTIONS,
  DEFAULT_QUICK_ACTIONS,
  ICONS,
  normalizeActions,
} from '../blocks/quick-actions';
import { configBlocks, panelOf, type Panel } from '../card';
import { carName } from '../blocks/format';
import './toggle-list';
import './blocks-editor';
import './presets-editor';
import './style-picker';
import { presetsOf } from '../../core/presets';
import { SCRIPT_CONFIG, SCRIPT_ENTITY, needsScript } from '../../core/ha-script';
import { applySync, planSync, type Change } from '../../core/schedule';

/** Shown in the number fields when unset, matching the blocks' own defaults. */
const DEFAULTS = { trips_count: 5, charges_count: 3, history_days: 7 } as const;

// Offered behind "Own colours"; ok/warning/alert, radius and glow still work from YAML.
const COLOR_KEYS = ['accent', 'background', 'surface', 'text'] as const;
const hasOwnColors = (c: LmcConfig) => COLOR_KEYS.some((k) => c.colors?.[k] !== undefined);
/** Start values for "Own colours" when the style's own value is a theme variable. */
const FALLBACK = {
  dark: { accent: '#03a9f4', background: '#1c1c1c', surface: '#2a2a2a', text: '#e1e1e1' },
  light: { accent: '#03a9f4', background: '#ffffff', surface: '#f2f4f7', text: '#212121' },
};
const STYLE_VAR = {
  accent: '--lmc-accent',
  background: '--lmc-bg',
  surface: '--lmc-surface',
  text: '--lmc-text',
};
/** Explanations under the fields that are not obvious. */
const HELP = [
  'colors_custom',
  'color_accent',
  'color_background',
  'color_surface',
  'animations',
  'history_days',
];
const DATE_LOCALES = ['nl-NL', 'de-DE', 'en-GB', 'en-US', 'sv-SE'];
const dateSample = (locale: string) =>
  new Intl.DateTimeFormat(locale, { dateStyle: 'short', timeStyle: 'short' }).format(
    new Date(2026, 11, 31, 14, 5),
  );

const PLAIN_KEYS = [
  'device',
  'name',
  'style',
  'vehicle_model',
  'capacity_kwh',
  'history_days',
  'trips_count',
  'charges_count',
  'animations',
  'language',
  'units',
  'date_format',
] as const;
type ImageMode = 'photo' | 'drawing' | 'url';
const imageMode = (img?: string): ImageMode =>
  !img || img === 'mate' ? 'photo' : img === 'drawing' ? 'drawing' : 'url';

type FormData = Record<string, unknown>;

const num = (extra: Record<string, unknown> = {}) => ({
  selector: { number: { mode: 'box', ...extra } },
});

type Section = 'general' | 'appearance' | 'history' | 'regional';

const SECTION_ICON: Record<string, string> = {
  general: 'mdi:car',
  appearance: 'mdi:palette',
  content: 'mdi:view-dashboard-outline',
  quick_actions: 'mdi:gesture-tap-button',
  presets: 'mdi:air-conditioner',
  regional: 'mdi:translate',
};

/** Fields side by side where the editor is wide enough. */
const grid = (...schema: object[]) => ({
  type: 'grid',
  name: '',
  column_min_width: '200px',
  schema,
});

const modelFamily = (c: LmcConfig): string | undefined =>
  c.vehicle_model === 'custom' ? 'custom' : c.vehicle_model && familyOf(c.vehicle_model);

function schema(config: LmcConfig, hass: HomeAssistant): Record<Section, object[]> {
  const mode = imageMode(config.image);
  const family = modelFamily(config);
  const blocks = configBlocks(config.blocks);
  const trips = blocks.includes('trips');
  const charges = blocks.includes('charges');
  return {
    // Everything about the car itself. The paint colours and the photo depend on the model.
    general: [
      {
        name: 'device',
        selector: { device: { filter: { manufacturer: 'Leapmotor', model: 'Vehicle' } } },
      },
      { name: 'name', selector: { text: {} } },
      grid(
        {
          name: 'model_family',
          selector: {
            select: {
              mode: 'dropdown',
              options: [
                ...FAMILIES.map((f) => ({ value: f.id, label: f.label })),
                { value: 'custom', label: t(hass, 'editor.custom_model') },
              ],
            },
          },
        },
        ...(family && family !== 'custom'
          ? [
              {
                name: 'vehicle_model',
                selector: {
                  select: {
                    mode: 'dropdown',
                    options: (FAMILIES.find((f) => f.id === family)?.variants ?? []).map((m) => ({
                      value: m.id,
                      label: m.label.split(' — ').slice(1).join(' — '),
                    })),
                  },
                },
              },
            ]
          : []),
        ...(config.vehicle_model === 'custom'
          ? [
              {
                name: 'capacity_kwh',
                ...num({ min: 1, max: 200, step: 0.1, unit_of_measurement: 'kWh' }),
              },
            ]
          : []),
      ),
      grid(
        {
          name: 'image_mode',
          selector: {
            select: {
              mode: 'dropdown',
              options: (['photo', 'drawing', 'url'] as const).map((m) => ({
                value: m,
                label: t(hass, `editor.image.${m}`),
              })),
            },
          },
        },
        ...(mode === 'url' ? [{ name: 'image_url', selector: { text: {} } }] : []),
        {
          name: 'car_color',
          selector: {
            select: {
              mode: 'dropdown',
              options: [
                ...colorsFor(config.vehicle_model).map((c) => ({ value: c.id, label: c.name })),
                { value: 'custom', label: t(hass, 'editor.car_color_option_custom') },
              ],
            },
          },
        },
        ...(toRgb(config.car_color)
          ? [{ name: 'car_color_custom', selector: { color_rgb: {} } }]
          : []),
      ),
      grid(
        { name: 'tyre_min', ...num({ min: 1, max: 4, step: 0.05, unit_of_measurement: 'bar' }) },
        { name: 'tyre_max', ...num({ min: 1, max: 4, step: 0.05, unit_of_measurement: 'bar' }) },
      ),
    ],
    appearance: [
      { name: 'colors_custom', selector: { boolean: {} } },
      ...(hasOwnColors(config)
        ? [
            {
              type: 'grid',
              name: '',
              schema: COLOR_KEYS.map((k) => ({ name: `color_${k}`, selector: { color_rgb: {} } })),
            },
          ]
        : []),
      { name: 'animations', selector: { boolean: {} } },
    ],
    // Shown inside the history panel, and only for the lists that are on.
    history: [
      ...(trips || charges
        ? [
            grid(
              ...(trips ? [{ name: 'trips_count', ...num({ min: 1, max: 50 }) }] : []),
              ...(charges ? [{ name: 'charges_count', ...num({ min: 1, max: 50 }) }] : []),
            ),
            { name: 'history_days', ...num({ min: 1, max: 90 }) },
          ]
        : []),
    ],
    regional: [
      {
        name: 'language',
        selector: {
          select: {
            mode: 'dropdown',
            options: [
              { value: 'auto', label: t(hass, 'editor.language_auto') },
              ...Object.entries(LANGUAGES).map(([value, l]) => ({ value, label: l.name })),
            ],
          },
        },
      },
      {
        name: 'units',
        selector: {
          select: {
            mode: 'dropdown',
            options: ['auto', 'metric', 'imperial'].map((value) => ({
              value,
              label: t(hass, `editor.units_${value}`),
            })),
          },
        },
      },
      {
        name: 'date_format',
        selector: {
          select: {
            mode: 'dropdown',
            custom_value: true,
            // Each choice shows what it looks like, so it needs no name.
            options: [
              { value: 'auto', label: t(hass, 'editor.date_auto') },
              ...DATE_LOCALES.map((value) => ({ value, label: dateSample(value) })),
            ],
          },
        },
      },
    ],
  };
}

/** One line per section with what is set now, so a closed section already answers the question. */
function summaries(config: LmcConfig, hass: HomeAssistant, car?: string): Record<string, string> {
  const model = MODELS.find((m) => m.id === config.vehicle_model);
  const paint = CAR_COLORS.find((c) => c.id === config.car_color)?.name;
  const panels = [...new Set(configBlocks(config.blocks).map(panelOf))];
  const actions = normalizeActions(config.quick_actions ?? DEFAULT_QUICK_ACTIONS);
  const lang = (hass.locale?.language ?? hass.language ?? 'en').toLowerCase().split('-')[0];
  const line = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(' · ');
  return {
    general: line(
      config.name ?? car,
      model?.label.split(' — ').slice(0, 2).join(' '),
      config.vehicle_model === 'custom' && !!config.capacity_kwh && `${config.capacity_kwh} kWh`,
      paint,
    ),
    appearance: line(
      STYLE_OPTIONS.find((s) => s.value === (config.style ?? DEFAULT_STYLE))?.label,
      hasOwnColors(config) && t(hass, 'editor.colors_custom'),
    ),
    content: panels.map((p) => t(hass, `editor.panel.${p}`)).join(', '),
    quick_actions: actions.map((id) => t(hass, `qa.${id}`)).join(', '),
    presets: presetsOf(hass, config)
      .map((p) => p.name)
      .join(', '),
    regional: line(
      (LANGUAGES[lang] ?? LANGUAGES.en).name,
      t(hass, `editor.units_${withOptions(hass, config).lmc!.units}`),
    ),
  };
}

function formData(c: LmcConfig): FormData {
  const d: FormData = {};
  for (const k of PLAIN_KEYS) d[k] = c[k];
  d.style = c.style ?? DEFAULT_STYLE;
  d.language = c.language ?? 'auto';
  d.units = c.units ?? 'auto';
  d.date_format = c.date_format ?? 'auto';
  for (const [k, v] of Object.entries(DEFAULTS)) d[k] ??= v;
  d.model_family = modelFamily(c);
  for (const k of COLOR_KEYS) d[`color_${k}`] = toRgb(c.colors?.[k]);
  d.colors_custom = hasOwnColors(c);
  d.image_mode = imageMode(c.image);
  d.image_url = d.image_mode === 'url' ? c.image : undefined;
  const custom = toRgb(c.car_color);
  d.car_color = custom
    ? 'custom'
    : CAR_COLORS.some((x) => x.id === c.car_color)
      ? c.car_color
      : undefined;
  d.car_color_custom = custom;
  d.tyre_min = c.tyre_range?.[0];
  d.tyre_max = c.tyre_range?.[1];
  return d;
}

/** Drops undefined values (and empty strings) so cleared fields leave the YAML. */
function clean<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '')) as T;
}

export class LeapmotorMateCardEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    _config: { state: true },
    _scriptError: { state: true },
    _syncError: { state: true },
    _changes: { state: true },
  };

  hass?: HomeAssistant;
  private _config?: LmcConfig;
  /** Why adding the helper script failed, if it did. */
  private _scriptError?: string;
  /** Why the last check or write failed, if it did. */
  private _syncError?: string;
  /** What the button would write, waiting for a yes; empty means everything is up to date. */
  private _changes?: Change[];
  /** Whether the car section starts open; fixed at the first render, so it never closes by itself. */
  private _startOpen?: boolean;
  private _timer?: ReturnType<typeof setTimeout>;

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._timer);
  }

  /** Compares once the settings rest, so a change that is not applied yet shows. Only reads. */
  updated(changed: Map<string, unknown>) {
    if (!changed.has('_config')) return;
    clearTimeout(this._timer);
    this._timer = setTimeout(() => {
      const { hass, _config: config } = this;
      if (hass?.user?.is_admin && config && this._relevant(hass, presetsOf(hass, config)))
        void this._check();
    }, 800);
  }

  /** Whether there is anything to compare: a preset needs the script, or automations exist. */
  private _relevant(hass: HomeAssistant, presets: Preset[]) {
    return (
      needsScript(presets) ||
      Object.values(hass.states).some((s) =>
        String(s.attributes.id ?? '').startsWith('leapmotor_mate_card_'),
      )
    );
  }

  private async _check() {
    const config = this._config!;
    // The card's language and units, so names and notification texts match what it shows.
    const hass = withOptions(this.hass!, config);
    const res = resolveVehicle(hass, config);
    if (!res.ok) return;
    this._syncError = undefined;
    try {
      const changes = await planSync(hass, presetsOf(hass, config), res.entities, res.deviceId);
      // A list made for other settings must not be confirmed.
      if (config === this._config) this._changes = changes;
    } catch (e) {
      this._syncError = String((e as { message?: string })?.message ?? e);
    }
  }

  private async _apply() {
    const changes = this._changes!;
    this._changes = undefined;
    try {
      await applySync(this.hass!, changes);
      this._changes = [];
    } catch (e) {
      const error = String((e as { message?: string })?.message ?? e);
      if (changes.some((c) => c.kind === 'script')) this._scriptError = error;
      else this._syncError = error;
    }
  }

  /** The only way the card writes scripts and automations: an admin asks, reads and confirms. */
  private _sync(hass: HomeAssistant, presets: Preset[]) {
    if (!this._relevant(hass, presets)) return nothing;
    if (!hass.user?.is_admin) return html`<p class="help">${t(hass, 'editor.sync_admin')}</p>`;
    const changes = this._changes;
    return html`<div class="sync">
      <p>${t(hass, changes?.length === 0 ? 'editor.sync_done' : 'editor.sync_help')}</p>
      ${changes?.length ? html`<p class="pending">${t(hass, 'editor.sync_pending')}</p>` : nothing}
      ${
        changes?.length
          ? html`<ul>
                ${changes.map(
                  (c) => html`<li>${t(hass, `editor.sync_${c.action}`, { name: c.name })}</li>`,
                )}
              </ul>
              <ha-button class="apply" @click=${() => void this._apply()}>
                ${t(hass, 'editor.sync_confirm')}
              </ha-button>
              <ha-button appearance="plain" @click=${() => (this._changes = undefined)}>
                ${t(hass, 'editor.sync_cancel')}
              </ha-button>`
          : html`<ha-button class="check" @click=${() => void this._check()}>
              ${t(hass, 'editor.sync_check')}
            </ha-button>`
      }
    </div>`;
  }

  /** Only when the card could not set up the helper script itself: what to do by hand. */
  private _scriptNotice(hass: HomeAssistant) {
    if (!this._scriptError || hass.states[SCRIPT_ENTITY]) return nothing;
    return html`<div class="script">
      <p>${t(hass, 'editor.script_failed', { error: this._scriptError })}</p>
      <ol>
        ${[1, 2, 3, 4].map((n) => html`<li>${t(hass, 'editor.script_step' + n)}</li>`)}
      </ol>
      <ha-button
        @click=${() => void navigator.clipboard.writeText(JSON.stringify(SCRIPT_CONFIG, null, 2))}
      >
        <ha-icon slot="start" icon="mdi:content-copy"></ha-icon>${t(hass, 'editor.script_copy')}
      </ha-button>
    </div>`;
  }

  setConfig(config: LmcConfig): void {
    this._config = config;
    // A list made for other settings must not be confirmed.
    this._changes = undefined;
  }

  private _emit(config: LmcConfig) {
    this._changes = undefined;
    this._config = config;
    this.dispatchEvent(
      new CustomEvent('config-changed', { detail: { config }, bubbles: true, composed: true }),
    );
  }

  private _patch(patch: Partial<LmcConfig>) {
    this._emit(clean({ ...this._config!, ...patch }));
  }

  private _formChanged(e: CustomEvent<{ value: FormData }>) {
    e.stopPropagation();
    const config = this._config!;
    const before = formData(config);
    const v = e.detail.value;
    // Only fields the user touched change, so values the form cannot show (e.g. "red") survive.
    const changed = (k: string) => JSON.stringify(v[k]) !== JSON.stringify(before[k]);
    const next: Record<string, unknown> = { ...config };
    for (const k of PLAIN_KEYS) if (changed(k)) next[k] = v[k];
    for (const k of ['language', 'units', 'date_format']) if (next[k] === 'auto') delete next[k];
    if (changed('model_family')) {
      const f = v.model_family as string | undefined;
      // A new model starts on its first battery; the second field then offers the others.
      next.vehicle_model =
        f === 'custom' ? 'custom' : FAMILIES.find((x) => x.id === f)?.variants[0].id;
    }
    if (next.vehicle_model !== 'custom') delete next.capacity_kwh;
    if (changed('car_color')) {
      // Custom starts from the current paint, so the picker opens on a sensible colour.
      next.car_color = v.car_color === 'custom' ? (carColorHex(config) ?? '#888888') : v.car_color;
    } else if (changed('car_color_custom')) {
      const rgb = v.car_color_custom as Rgb | undefined;
      next.car_color = rgb ? toHex(rgb) : undefined;
    }

    if (changed('image_mode')) {
      // Own picture starts empty; the URL field appears and stays until a URL is typed.
      next.image =
        v.image_mode === 'photo' ? undefined : v.image_mode === 'drawing' ? 'drawing' : 'https://';
    } else if (changed('image_url')) {
      next.image = (v.image_url as string | undefined) || 'https://';
    }

    if (changed('tyre_min') || changed('tyre_max')) {
      const min = v.tyre_min as number | undefined;
      const max = v.tyre_max as number | undefined;
      next.tyre_range =
        min === undefined && max === undefined ? undefined : [min ?? 2.2, max ?? 2.9];
    }

    const colors: Record<string, unknown> = { ...config.colors };
    for (const k of COLOR_KEYS) {
      if (changed(`color_${k}`)) {
        const rgb = v[`color_${k}`] as Rgb | undefined;
        colors[k] = rgb ? toHex(rgb) : undefined;
      }
    }
    if (changed('colors_custom')) {
      // Switching it on starts from the style's own colours, so nothing jumps to black.
      const mode = (this.hass?.themes?.darkMode ?? true) ? 'dark' : 'light';
      for (const k of COLOR_KEYS) {
        const own = STYLES[config.style ?? DEFAULT_STYLE][mode][STYLE_VAR[k]];
        colors[k] = v.colors_custom ? (own.startsWith('#') ? own : FALLBACK[mode][k]) : undefined;
      }
    }
    const c = clean(colors);
    next.colors = Object.keys(c).length ? c : undefined;
    this._emit(clean(next) as unknown as LmcConfig);
  }

  render() {
    const config = this._config;
    if (!config || !this.hass) return html``;
    const hass = withLanguage(this.hass, config.language);
    const sch = schema(config, hass);
    const res = resolveVehicle(hass, config);
    const form = (sec: Section) =>
      html`<ha-form
        .hass=${hass}
        .data=${formData(config)}
        .schema=${sch[sec]}
        .computeLabel=${(s: { name: string }) => t(hass, `editor.${s.name}`)}
        .computeHelper=${(s: { name: string }) =>
          HELP.includes(s.name) ? t(hass, `editor.help.${s.name}`) : undefined}
        @value-changed=${(e: CustomEvent<{ value: FormData }>) => this._formChanged(e)}
      ></ha-form>`;
    const info = summaries(config, hass, res.ok ? carName(hass, res.entities, config) : undefined);
    // A card that still has to be set up opens on the car; otherwise the overview comes first.
    this._startOpen ??= !res.ok || !config.vehicle_model;
    const panel = (key: string, body: unknown, expanded = false) =>
      html`<ha-expansion-panel
        outlined
        data-section=${key}
        .header=${t(hass, `editor.section.${key}`)}
        .secondary=${info[key]}
        .expanded=${expanded}
      >
        <ha-icon slot="leading-icon" icon=${SECTION_ICON[key]}></ha-icon>
        <div class="body">${body}</div>
      </ha-expansion-panel>`;
    return html`
      ${panel('general', form('general'), this._startOpen)}
      ${panel(
        'appearance',
        html`<lmc-style-picker
            .hass=${hass}
            .value=${config.style ?? DEFAULT_STYLE}
            @lmc-change=${(e: CustomEvent<StyleName>) => this._patch({ style: e.detail })}
          ></lmc-style-picker>
          ${form('appearance')}`,
      )}
      ${panel(
        'content',
        html`<p class="help">${t(hass, 'editor.content_help')}</p>
          <lmc-blocks-editor
            .hass=${hass}
            .blocks=${configBlocks(config.blocks)}
            .settings=${(p: Panel) =>
              p === 'history' && sch.history.length ? form('history') : nothing}
            @lmc-change=${(e: CustomEvent<BlockName[]>) => this._patch({ blocks: e.detail })}
          ></lmc-blocks-editor>`,
      )}
      ${panel(
        'quick_actions',
        html`<p class="help">${t(hass, 'editor.quick_actions_help')}</p>
          <lmc-toggle-list
            class="qa"
            .hass=${hass}
            .items=${ALL_QUICK_ACTIONS.map((id) => ({ id, label: t(hass, `qa.${id}`), icon: ICONS[id] }))}
            .on=${normalizeActions(config.quick_actions ?? DEFAULT_QUICK_ACTIONS)}
            @lmc-change=${(e: CustomEvent<QuickActionId[]>) =>
              this._patch({ quick_actions: e.detail })}
          ></lmc-toggle-list>`,
      )}
      ${panel(
        'presets',
        html`<p class="help">${t(hass, 'editor.presets_help')}</p>
          ${this._scriptNotice(hass)}
          ${
            this._syncError
              ? html`<p class="script">
                  ${t(hass, 'editor.schedule_failed', { error: this._syncError })}
                </p>`
              : nothing
          }
          <lmc-presets-editor
            .hass=${hass}
            .presets=${presetsOf(hass, config)}
            .ents=${res.ok ? res.entities : undefined}
            @lmc-change=${(e: CustomEvent<Preset[]>) => this._patch({ presets: e.detail })}
          ></lmc-presets-editor>
          ${this._sync(hass, presetsOf(hass, config))}`,
      )}
      ${panel('regional', form('regional'))}
    `;
  }

  static styles = css`
    ha-expansion-panel {
      display: block;
      margin-bottom: 8px;
    }
    ha-expansion-panel > ha-icon {
      color: var(--secondary-text-color);
    }
    .body {
      display: grid;
      gap: 12px;
      padding: 8px 0;
    }
    .help {
      margin: 0;
      color: var(--secondary-text-color);
      font-size: 0.875em;
    }
    .sync p,
    .sync ul {
      margin: 0 0 8px;
    }
    .sync ul {
      padding-left: 20px;
    }
    .sync .pending {
      color: var(--warning-color, #f59e0b);
      font-weight: 600;
    }
    .script {
      display: grid;
      gap: 8px;
      justify-items: start;
      margin: 12px 0;
      padding: 12px;
      border-radius: 8px;
      border: 1px solid var(--warning-color, #f59e0b);
    }
    .script p,
    .script ol {
      margin: 0;
    }
    .script ol {
      padding-left: 20px;
    }
  `;
}

if (!customElements.get('leapmotor-mate-card-editor'))
  customElements.define('leapmotor-mate-card-editor', LeapmotorMateCardEditor);
