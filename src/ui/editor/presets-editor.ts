import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, Preset, PresetStep } from '../../types';
import type { VehicleEntities } from '../../core/resolve';
import { MAX_WAIT_MINUTES, stepToCall } from '../../core/commands';
import { t } from '../../core/i18n';
import type { MoveDetail } from './sortable';
import './sortable';

type StepType = PresetStep['type'];
type AcMode = Extract<PresetStep, { type: 'ac_mode' }>['mode'];
type HeatTarget = Extract<PresetStep, { type: 'heat' }>['target'];
type Data = Record<string, unknown>;
type Rgb = [number, number, number];

const AC_MODES: AcMode[] = [
  'auto',
  'off',
  'quick_heat',
  'quick_cool',
  'quick_ventilation',
  'defrost',
];
const HEAT_TARGETS: HeatTarget[] = ['driver_seat', 'passenger_seat', 'steering', 'mirror'];

const DEFAULT_STEP: Record<StepType, PresetStep> = {
  target_temp: { type: 'target_temp', value: 21 },
  fan_level: { type: 'fan_level', value: 3 },
  recirculation: { type: 'recirculation', on: true },
  ac_mode: { type: 'ac_mode', mode: 'auto' },
  heat: { type: 'heat', target: 'driver_seat', on: true },
  preheat_battery: { type: 'preheat_battery' },
  windows: { type: 'windows', open: true },
  sunshade: { type: 'sunshade', open: true },
  wait: { type: 'wait', value: 2 },
};
const STEP_TYPES = Object.keys(DEFAULT_STEP) as StepType[];
/** New presets take the next colour, so each starts with its own dot. */
const PALETTE = ['#f59e0b', '#38bdf8', '#22c55e', '#f43f5e', '#a78bfa', '#14b8a6'];

/** One step per entity a type can use; the type is usable when any of them resolves. */
function samples(type: StepType): PresetStep[] {
  if (type === 'ac_mode') return AC_MODES.map((mode) => ({ type, mode }));
  if (type === 'heat') return HEAT_TARGETS.map((target) => ({ type, target, on: true }));
  return [DEFAULT_STEP[type]];
}

const toHex = (rgb: Rgb) => `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`;
function toRgb(hex?: string): Rgb | undefined {
  const m = hex?.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? ([1, 2, 3].map((i) => parseInt(m[i], 16)) as Rgb) : undefined;
}

let counter = 0;
const newId = () => `p${Date.now().toString(36)}${counter++}`;

/** Presets as expandable rows (drag to reorder); each has its details and its steps. */
export class LmcPresetsEditor extends LitElement {
  static properties = {
    hass: { attribute: false },
    presets: { attribute: false },
    ents: { attribute: false },
    _open: { state: true },
  };

  hass?: HomeAssistant;
  presets: Preset[] = [];
  /** Entities of the selected car; undefined when no car resolves (then every type is allowed). */
  ents?: VehicleEntities;
  /** The preset whose panel is open (a new preset opens). */
  private _open?: string;

  private _ok = (step: PresetStep) =>
    !this.ents || step.type === 'wait' || stepToCall(step, this.ents) !== null;

  private _fire(presets: Preset[]) {
    this.dispatchEvent(new CustomEvent('lmc-change', { detail: presets }));
  }

  private _set(i: number, patch: Partial<Preset>) {
    const merged = (p: Preset) =>
      Object.fromEntries(Object.entries({ ...p, ...patch }).filter(([, v]) => v !== undefined));
    this._fire(this.presets.map((p, j) => (j === i ? (merged(p) as unknown as Preset) : p)));
  }

  private _setStep(i: number, s: number, step: PresetStep) {
    this._set(i, { steps: this.presets[i].steps.map((x, k) => (k === s ? step : x)) });
  }

  private _label = (f: { name: string }) => {
    const hass = this.hass!;
    const key: Record<string, string> = {
      name: 'editor.preset_name',
      icon: 'editor.preset_icon',
      color: 'editor.preset_color',
      confirm: 'editor.preset_confirm',
      type: 'editor.step_type',
      on: 'editor.step_on',
      open: 'editor.step_open',
      mode: 'editor.step.ac_mode',
      target: 'editor.step.heat',
    };
    return t(hass, key[f.name] ?? `editor.step.${f.name}`);
  };

  private _details(p: Preset, i: number) {
    const schema = [
      {
        type: 'grid',
        name: '',
        schema: [
          { name: 'name', required: true, selector: { text: {} } },
          { name: 'icon', selector: { icon: {} } },
        ],
      },
      { name: 'color', selector: { color_rgb: {} } },
      { name: 'confirm', selector: { boolean: {} } },
    ];
    const data = { name: p.name, icon: p.icon, color: toRgb(p.color), confirm: p.confirm ?? false };
    return html`<ha-form
      class="details"
      .hass=${this.hass}
      .data=${data}
      .schema=${schema}
      .computeLabel=${this._label}
      @value-changed=${(e: CustomEvent<{ value: Data }>) => {
        e.stopPropagation();
        const v = e.detail.value;
        this._set(i, {
          name: (v.name as string) ?? '',
          icon: (v.icon as string) || undefined,
          color: v.color ? toHex(v.color as Rgb) : undefined,
          confirm: v.confirm ? true : undefined,
        });
      }}
    ></ha-form>`;
  }

  /** The form fields a step type shows, with the options the car supports. */
  private _stepSchema(step: PresetStep) {
    const hass = this.hass!;
    const option = (value: string, label: string) => ({ value, label });
    const fields: object[] = [
      {
        name: 'type',
        selector: {
          select: {
            mode: 'dropdown',
            options: STEP_TYPES.filter((type) => samples(type).some(this._ok)).map((type) =>
              option(type, t(hass, `editor.step.${type}`)),
            ),
          },
        },
      },
    ];
    switch (step.type) {
      case 'target_temp':
        fields.push({
          name: 'target_temp',
          selector: {
            number: { min: 16, max: 30, step: 0.5, mode: 'slider', unit_of_measurement: '°C' },
          },
        });
        break;
      case 'fan_level':
        fields.push({
          name: 'fan_level',
          selector: { number: { min: 1, max: 7, step: 1, mode: 'slider' } },
        });
        break;
      case 'ac_mode':
        fields.push({
          name: 'mode',
          selector: {
            select: {
              mode: 'dropdown',
              options: AC_MODES.filter((mode) => this._ok({ type: 'ac_mode', mode })).map((m) =>
                option(m, t(hass, `step.ac_mode.${m}`)),
              ),
            },
          },
        });
        break;
      case 'wait':
        fields.push({
          name: 'wait',
          selector: {
            number: {
              min: 0.5,
              max: MAX_WAIT_MINUTES,
              step: 0.5,
              mode: 'slider',
              unit_of_measurement: 'min',
            },
          },
        });
        break;
      case 'heat':
        fields.push({
          name: 'target',
          selector: {
            select: {
              mode: 'dropdown',
              options: HEAT_TARGETS.filter((target) =>
                this._ok({ type: 'heat', target, on: true }),
              ).map((x) => option(x, t(hass, `editor.heat.${x}`))),
            },
          },
        });
        break;
    }
    if (step.type === 'heat' || step.type === 'recirculation')
      fields.push({ name: 'on', selector: { boolean: {} } });
    if (step.type === 'windows' || step.type === 'sunshade')
      fields.push({ name: 'open', selector: { boolean: {} } });
    return fields;
  }

  private _step(i: number, s: number, step: PresetStep) {
    const hass = this.hass!;
    const data: Data = { ...step };
    if ('value' in step) data[step.type] = step.value;
    return html`<div class="step">
      <ha-form
        .hass=${hass}
        .data=${data}
        .schema=${this._stepSchema(step)}
        .computeLabel=${this._label}
        @value-changed=${(e: CustomEvent<{ value: Data }>) => {
          e.stopPropagation();
          const v = e.detail.value;
          const type = v.type as StepType;
          if (type !== step.type) return this._setStep(i, s, DEFAULT_STEP[type]);
          const next: Data = { ...step, ...v };
          delete next[type];
          if ('value' in step) next.value = v[type];
          this._setStep(i, s, next as unknown as PresetStep);
        }}
      ></ha-form>
      <ha-icon-button
        class="remove-step"
        .label=${t(hass, 'editor.remove')}
        @click=${() => this._set(i, { steps: this.presets[i].steps.filter((_, k) => k !== s) })}
      >
        <ha-icon icon="mdi:close"></ha-icon>
      </ha-icon-button>
    </div>`;
  }

  private _preset(p: Preset, i: number) {
    const hass = this.hass!;
    const firstOk = STEP_TYPES.find((type) => samples(type).some(this._ok)) ?? 'target_temp';
    return html`<ha-expansion-panel
      outlined
      class="preset"
      .expanded=${this._open === p.id}
      @expanded-changed=${(e: CustomEvent<{ expanded: boolean }>) => {
        if (e.detail.expanded) this._open = p.id;
      }}
    >
      <div slot="header" class="header">
        <span class="dot" style="background:${p.color ?? 'var(--secondary-text-color)'}"></span>
        ${p.icon ? html`<ha-icon icon=${p.icon}></ha-icon>` : nothing}
        <span class="name">${p.name}</span>
        <span class="count">${t(hass, 'editor.steps_count', { n: String(p.steps.length) })}</span>
      </div>
      <div class="body">
        ${this._details(p, i)}
        <div class="steps-title">${t(hass, 'editor.steps')}</div>
        ${p.steps.map((step, s) => this._step(i, s, step))}
        <div class="actions">
          <ha-button
            class="add-step"
            @click=${() => this._set(i, { steps: [...p.steps, DEFAULT_STEP[firstOk]] })}
          >
            <ha-icon slot="start" icon="mdi:plus"></ha-icon>${t(hass, 'editor.add_step')}
          </ha-button>
          <ha-button
            class="remove"
            variant="danger"
            appearance="plain"
            @click=${() => this._fire(this.presets.filter((_, j) => j !== i))}
          >
            <ha-icon slot="start" icon="mdi:delete-outline"></ha-icon
            >${t(hass, 'editor.remove_preset')}
          </ha-button>
        </div>
      </div>
    </ha-expansion-panel>`;
  }

  render() {
    const hass = this.hass;
    if (!hass) return html``;
    return html`<lmc-sortable
        .itemStyles=${LmcPresetsEditor.styles}
        .items=${this.presets}
        .handleLabel=${t(hass, 'editor.drag')}
        .renderItem=${(p: Preset, i: number) => this._preset(p, i)}
        @lmc-move=${(e: CustomEvent<MoveDetail>) => {
          const next = [...this.presets];
          const [p] = next.splice(e.detail.from, 1);
          next.splice(e.detail.to, 0, p);
          this._fire(next);
        }}
      ></lmc-sortable>
      <ha-button
        class="add-preset"
        appearance="filled"
        @click=${() => {
          const id = newId();
          this._open = id;
          this._fire([
            ...this.presets,
            {
              id,
              name: t(hass, 'editor.new_preset'),
              color: PALETTE[this.presets.length % PALETTE.length],
              steps: [],
            },
          ]);
        }}
      >
        <ha-icon slot="start" icon="mdi:plus"></ha-icon>${t(hass, 'editor.add_preset')}
      </ha-button>`;
  }

  static styles = css`
    .preset {
      display: block;
      margin: 4px 0;
    }
    .header {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
    }
    .dot {
      flex: none;
      width: 10px;
      height: 10px;
      border-radius: 50%;
    }
    .name {
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .count {
      color: var(--secondary-text-color);
      font-size: 0.875em;
    }
    .body {
      display: grid;
      gap: 12px;
      padding: 8px 0 4px;
    }
    .steps-title {
      font-weight: 500;
    }
    .step {
      display: flex;
      align-items: flex-start;
      gap: 4px;
      padding: 8px 0 0 12px;
      border-left: 2px solid var(--divider-color);
    }
    .step ha-form {
      flex: 1;
      min-width: 0;
    }
    .actions {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 8px;
    }
    .add-preset {
      margin-top: 8px;
    }
  `;
}

if (!customElements.get('lmc-presets-editor'))
  customElements.define('lmc-presets-editor', LmcPresetsEditor);
