import { LitElement, css, html, nothing } from 'lit';
import type { HomeAssistant, Preset, PresetStep, Weekday } from '../../types';
import type { VehicleEntities } from '../../core/resolve';
import {
  MAX_STEP_MINUTES,
  MAX_WAIT_MINUTES,
  stepToCall,
  timeline,
  undoOf,
} from '../../core/commands';
import { t } from '../../core/i18n';
import { defaultPresets } from '../../core/presets';
import { WEEKDAYS, dayName, scheduleText } from '../../core/schedule';
import { stepName } from '../blocks/presets';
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
  ac_mode: { type: 'ac_mode', mode: 'auto' },
  heat: { type: 'heat', target: 'driver_seat', on: true },
  windows: { type: 'windows', open: true },
  sunshade: { type: 'sunshade', open: true },
  recirculation: { type: 'recirculation', on: true },
  preheat_battery: { type: 'preheat_battery' },
  wait: { type: 'wait', value: 2 },
};
/** What the "add" buttons offer; a wait is only kept for older configs (durations replace it). */
const ADDABLE = (Object.keys(DEFAULT_STEP) as StepType[]).filter((type) => type !== 'wait');
const ICON: Record<StepType, string> = {
  target_temp: 'mdi:thermometer',
  fan_level: 'mdi:fan',
  ac_mode: 'mdi:air-conditioner',
  heat: 'mdi:car-seat-heater',
  windows: 'mdi:window-open-variant',
  sunshade: 'mdi:window-shutter',
  recirculation: 'mdi:autorenew',
  preheat_battery: 'mdi:battery-arrow-up',
  wait: 'mdi:timer-sand',
};
const HEAT_ICON: Record<HeatTarget, string> = {
  driver_seat: 'mdi:car-seat-heater',
  passenger_seat: 'mdi:car-seat-heater',
  steering: 'mdi:steering',
  mirror: 'mdi:mirror-rectangle',
};
const DURATIONS = [1, 2, 3, 5, 10, 15, 20, 30];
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

/** Every entity "exists" when no car resolves, so the editor then offers and lists everything. */
const ANY_CAR = new Proxy({}, { get: (_, key) => `x.${String(key)}` }) as VehicleEntities;

/**
 * Presets as expandable rows (drag to reorder). Inside: name, icon, colour; each step as a compact
 * block with its settings and, where it can be switched off again, how long it stays on; then a
 * short "what happens" timeline and buttons to add steps.
 */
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

  private get _ents() {
    return this.ents ?? ANY_CAR;
  }

  private _ok = (step: PresetStep) => step.type === 'wait' || stepToCall(step, this._ents) !== null;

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
    const key: Record<string, string> = {
      name: 'editor.preset_name',
      icon: 'editor.preset_icon',
      color: 'editor.preset_color',
      confirm: 'editor.preset_confirm',
      on: 'editor.on_off',
      open: 'editor.open_close',
      mode: 'editor.step.ac_mode',
      target: 'editor.heat_target',
      minutes: 'editor.duration',
      value: 'editor.value',
      scheduled: 'editor.scheduled',
      time: 'editor.time',
    };
    return t(this.hass!, key[f.name] ?? `editor.${f.name}`);
  };

  /** Run at a set time: a switch, then the time and the days as toggle buttons. */
  private _schedule(p: Preset, i: number) {
    const hass = this.hass!;
    const s = p.schedule;
    const lang = hass.locale?.language ?? hass.language ?? 'en';
    const days = s?.days ?? [];
    const toggle = (d: Weekday) => {
      const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
      this._set(i, { schedule: { ...s!, days: WEEKDAYS.filter((x) => next.includes(x)) } });
    };
    return html`<div class="schedule">
      <div class="section-title">${t(hass, 'editor.schedule')}</div>
      <ha-form
        class="schedule-form"
        .hass=${hass}
        .data=${{ scheduled: !!s, time: s?.time }}
        .schema=${[
          { name: 'scheduled', selector: { boolean: {} } },
          ...(s ? [{ name: 'time', required: true, selector: { time: {} } }] : []),
        ]}
        .computeLabel=${this._label}
        @value-changed=${(e: CustomEvent<{ value: Data }>) => {
          e.stopPropagation();
          const v = e.detail.value;
          this._set(i, {
            schedule: v.scheduled
              ? {
                  time: String(v.time || s?.time || '07:30').slice(0, 5),
                  days: s?.days ?? ['mon', 'tue', 'wed', 'thu', 'fri'],
                }
              : undefined,
          });
        }}
      ></ha-form>
      ${
        s
          ? html`<div class="chips days" role="group" aria-label=${t(hass, 'editor.days')}>
                ${WEEKDAYS.map(
                  (d) =>
                    html`<button
                      class="chip day ${days.includes(d) ? 'on' : ''}"
                      data-day=${d}
                      aria-pressed=${String(days.includes(d))}
                      @click=${() => toggle(d)}
                    >
                      ${dayName(lang, d)}
                    </button>`,
                )}
              </div>
              <p class="hint">${scheduleText(hass, p)}. ${t(hass, 'editor.schedule_help')}</p>`
          : nothing
      }
    </div>`;
  }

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
      {
        type: 'grid',
        name: '',
        schema: [
          { name: 'color', selector: { color_rgb: {} } },
          { name: 'confirm', selector: { boolean: {} } },
        ],
      },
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

  /** The settings of one step, side by side; booleans as two named choices. */
  private _fields(step: PresetStep): object[] {
    const hass = this.hass!;
    const select = (name: string, options: [string, string][]) => ({
      name,
      selector: {
        select: { mode: 'dropdown', options: options.map(([value, label]) => ({ value, label })) },
      },
    });
    const number = (min: number, max: number, stepSize: number, unit?: string) => ({
      name: 'value',
      selector: {
        number: { min, max, step: stepSize, mode: 'box', unit_of_measurement: unit },
      },
    });
    const onOff = select('on', [
      ['on', t(hass, 'editor.step_on')],
      ['off', t(hass, 'editor.step_off')],
    ]);
    const fields: object[] = [];
    switch (step.type) {
      case 'target_temp':
        fields.push(number(16, 30, 0.5, '°C'));
        break;
      case 'fan_level':
        fields.push(number(1, 7, 1));
        break;
      case 'wait':
        fields.push(number(0.5, MAX_WAIT_MINUTES, 0.5, 'min'));
        break;
      case 'ac_mode':
        fields.push(
          select(
            'mode',
            AC_MODES.filter((mode) => this._ok({ type: 'ac_mode', mode })).map((m) => [
              m,
              t(hass, `step.ac_mode.${m}`),
            ]),
          ),
        );
        break;
      case 'heat':
        fields.push(
          select(
            'target',
            HEAT_TARGETS.filter((target) => this._ok({ type: 'heat', target, on: true })).map(
              (x) => [x, t(hass, `editor.heat.${x}`)],
            ),
          ),
          onOff,
        );
        break;
      case 'recirculation':
        fields.push(onOff);
        break;
      case 'windows':
      case 'sunshade':
        fields.push(
          select('open', [
            ['open', t(hass, 'editor.step_open')],
            ['close', t(hass, 'editor.step_close')],
          ]),
        );
        break;
    }
    const undo = undoOf(step);
    if (undo && stepToCall(undo, this._ents)) {
      const now = 'minutes' in step ? step.minutes : undefined;
      const list = [...new Set([...DURATIONS, ...(now ? [now] : [])])].sort((a, b) => a - b);
      fields.push(
        select('minutes', [
          ['', t(hass, 'editor.duration_none')],
          ...list.map((n): [string, string] => [String(n), t(hass, 'editor.minutes', { n })]),
        ]),
      );
    }
    return fields;
  }

  /** The step as form data: booleans as 'on'/'open' strings, minutes as a string ('' = none). */
  private _data(step: PresetStep): Data {
    const d: Data = { ...step };
    if ('on' in step) d.on = step.on ? 'on' : 'off';
    if ('open' in step) d.open = step.open ? 'open' : 'close';
    d.minutes = 'minutes' in step && step.minutes ? String(step.minutes) : '';
    return d;
  }

  private _fromData(step: PresetStep, v: Data): PresetStep {
    const next: Data = { ...step, ...v };
    if ('on' in step) next.on = v.on === 'on';
    if ('open' in step) next.open = v.open === 'open';
    const minutes = Number(v.minutes);
    if (minutes > 0) next.minutes = Math.min(minutes, MAX_STEP_MINUTES);
    else delete next.minutes;
    // Off or closed has nothing to switch off later.
    if (!undoOf(next as unknown as PresetStep)) delete next.minutes;
    return next as unknown as PresetStep;
  }

  private _step(i: number, s: number, step: PresetStep) {
    const hass = this.hass!;
    const fields = this._fields(step);
    const icon = step.type === 'heat' ? HEAT_ICON[step.target] : ICON[step.type];
    return html`<div class="step ${this._ok(step) ? '' : 'missing'}">
      <div class="step-head">
        <ha-icon icon=${icon}></ha-icon>
        <span class="step-name">${t(hass, `editor.step.${step.type}`)}</span>
        ${
          this._ok(step)
            ? nothing
            : html`<span class="note">${t(hass, 'presets.unavailable')}</span>`
        }
        <ha-icon-button
          class="remove-step"
          .label=${t(hass, 'editor.remove')}
          @click=${() => this._set(i, { steps: this.presets[i].steps.filter((_, k) => k !== s) })}
        >
          <ha-icon icon="mdi:close"></ha-icon>
        </ha-icon-button>
      </div>
      ${
        fields.length
          ? html`<ha-form
              .hass=${hass}
              .data=${this._data(step)}
              .schema=${[{ type: 'grid', name: '', column_min_width: '100px', schema: fields }]}
              .computeLabel=${this._label}
              @value-changed=${(e: CustomEvent<{ value: Data }>) => {
                e.stopPropagation();
                this._setStep(i, s, this._fromData(step, e.detail.value));
              }}
            ></ha-form>`
          : nothing
      }
    </div>`;
  }

  /** "Now: …" and "After 2 min: …", so the order in time is plain to see. */
  private _plan(p: Preset) {
    const hass = this.hass!;
    const { now, later } = timeline(p.steps, this._ents);
    const first = p.steps.filter((_, i) => now[i]).map((step) => stepName(hass, step));
    const groups = new Map<number, string[]>();
    for (const l of later) groups.set(l.at, [...(groups.get(l.at) ?? []), stepName(hass, l.step)]);
    if (!first.length && !groups.size) return nothing;
    const row = (when: string, names: string[]) =>
      html`<li><span class="when">${when}</span><span>${names.join(', ')}</span></li>`;
    return html`<div class="plan">
      <div class="plan-title">${t(hass, 'editor.timeline_title')}</div>
      <ul>
        ${first.length ? row(t(hass, 'editor.timeline_now'), first) : nothing}
        ${[...groups].map(([at, names]) =>
          row(t(hass, 'editor.timeline_after', { minutes: String(at) }), names),
        )}
      </ul>
    </div>`;
  }

  private _preset(p: Preset, i: number) {
    const hass = this.hass!;
    const addable = ADDABLE.filter((type) => samples(type).some(this._ok));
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
        <div class="section-title">${t(hass, 'editor.steps')}</div>
        ${
          p.steps.length
            ? p.steps.map((step, s) => this._step(i, s, step))
            : html`<p class="empty">${t(hass, 'editor.no_steps')}</p>`
        }
        <div class="section-title add-step-title">${t(hass, 'editor.add_step')}</div>
        <div class="chips" role="group" aria-label=${t(hass, 'editor.add_step')}>
          ${addable.map(
            (type) =>
              html`<button
                class="chip add-step"
                data-type=${type}
                @click=${() => {
                  const first = samples(type).find(this._ok) ?? DEFAULT_STEP[type];
                  this._set(i, { steps: [...p.steps, first] });
                }}
              >
                <ha-icon icon=${ICON[type]}></ha-icon>${t(hass, `editor.step.${type}`)}
              </button>`,
          )}
        </div>
        ${this._plan(p)} ${this._schedule(p, i)}
        <ha-button
          class="remove"
          variant="danger"
          appearance="plain"
          @click=${() => this._fire(this.presets.filter((_, j) => j !== i))}
        >
          <ha-icon slot="start" icon="mdi:delete-outline"></ha-icon>${t(
            hass,
            'editor.remove_preset',
          )}
        </ha-button>
      </div>
    </ha-expansion-panel>`;
  }

  private _add(preset: Preset) {
    this._open = preset.id;
    this._fire([...this.presets, preset]);
  }

  render() {
    const hass = this.hass;
    if (!hass) return html``;
    const missing = defaultPresets(hass).filter((d) => !this.presets.some((p) => p.id === d.id));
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
      <div class="section-title add-title">${t(hass, 'editor.add_preset')}</div>
      <div class="chips">
        <button
          class="chip add-preset"
          @click=${() =>
            this._add({
              id: newId(),
              name: t(hass, 'editor.new_preset'),
              color: PALETTE[this.presets.length % PALETTE.length],
              steps: [],
            })}
        >
          <ha-icon icon="mdi:plus"></ha-icon>${t(hass, 'editor.empty_preset')}
        </button>
        ${missing.map(
          (d) =>
            html`<button class="chip add-default" data-id=${d.id} @click=${() => this._add(d)}>
              <ha-icon icon=${d.icon ?? 'mdi:plus'} style="color:${d.color ?? 'inherit'}"></ha-icon
              >${d.name}
            </button>`,
        )}
      </div>`;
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
      gap: 10px;
      padding: 8px 0 4px;
    }
    .section-title {
      font-weight: 500;
      margin-top: 4px;
    }
    .add-step-title {
      font-size: 0.9em;
      color: var(--secondary-text-color);
    }
    .add-title {
      margin-top: 16px;
    }
    .step {
      display: grid;
      gap: 4px;
      padding: 6px 8px 10px 12px;
      border-radius: 12px;
      background: var(--secondary-background-color, rgba(127, 127, 127, 0.08));
    }
    .step.missing {
      opacity: 0.6;
    }
    .step-head {
      display: flex;
      align-items: center;
      gap: 10px;
      min-height: 40px;
    }
    .step-head > ha-icon {
      color: var(--secondary-text-color);
      --mdc-icon-size: 20px;
    }
    .step-name {
      flex: 1;
      font-weight: 500;
    }
    .note {
      color: var(--secondary-text-color);
      font-size: 0.8125em;
    }
    .empty {
      margin: 0;
      color: var(--secondary-text-color);
    }
    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .chip {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 32px;
      padding: 0 12px 0 8px;
      border-radius: 16px;
      border: 1px solid var(--divider-color);
      background: none;
      color: var(--primary-text-color);
      font: inherit;
      font-size: 0.875em;
      cursor: pointer;
    }
    .day {
      min-width: 44px;
      justify-content: center;
      padding: 0 10px;
    }
    .day.on {
      border-color: var(--primary-color);
      background: color-mix(in srgb, var(--primary-color) 18%, transparent);
      font-weight: 500;
    }
    .schedule .hint {
      margin: 8px 0 0;
      font-size: 0.875em;
      color: var(--secondary-text-color);
    }
    .chip:hover {
      background: var(--secondary-background-color);
    }
    .chip:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: 2px;
    }
    .chip ha-icon {
      --mdc-icon-size: 18px;
    }
    .plan {
      padding: 10px 12px;
      border-radius: 12px;
      border: 1px dashed var(--divider-color);
    }
    .plan-title {
      font-weight: 500;
      margin-bottom: 4px;
    }
    .plan ul {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 4px;
      font-size: 0.875em;
    }
    .plan li {
      display: flex;
      gap: 12px;
    }
    .when {
      flex: none;
      min-width: 6.5em;
      color: var(--secondary-text-color);
    }
    .remove {
      justify-self: end;
    }
  `;
}

if (!customElements.get('lmc-presets-editor'))
  customElements.define('lmc-presets-editor', LmcPresetsEditor);
