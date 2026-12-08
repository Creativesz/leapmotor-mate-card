import { LitElement, css, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';
import type { HomeAssistant, LmcConfig, Preset, PresetStep, StepState } from '../../types';
import type { VehicleEntities } from '../../core/resolve';
import { burstMs, runSteps, timeline, undoOf } from '../../core/commands';
import { LockWatch, lock, locked } from '../../core/lock';
import { ensureScript, needsScript, scriptRunner } from '../../core/ha-script';
import { t } from '../../core/i18n';
import { convert } from '../../core/units';
import { presetsOf } from '../../core/presets';
import { requestSync, scheduleText } from '../../core/schedule';
import { blockStyles, confirm, numText } from './format';

const ICON: Record<StepState, string> = {
  pending: '○',
  running: '…',
  done: '✓',
  failed: '✗',
  skipped: '–',
  handed: '⏱',
};

/** A step as one line, with how long it stays on when it has a duration. */
export function stepName(hass: HomeAssistant, step: PresetStep): string {
  const name = baseName(hass, step);
  return 'minutes' in step && step.minutes && undoOf(step)
    ? t(hass, 'step.for', { step: name, minutes: numText(hass, step.minutes, 0) })
    : name;
}

function baseName(hass: HomeAssistant, step: PresetStep): string {
  const onOff = (on: boolean) => t(hass, on ? 'step.on' : 'step.off');
  switch (step.type) {
    case 'target_temp': {
      // Stored and sent in °C; shown in the card's unit.
      const [value, unit] = convert(hass, step.value, '°C');
      return t(hass, 'step.target_temp', {
        value: `${numText(hass, value, Number.isInteger(value) ? 0 : 1)} ${unit}`,
      });
    }
    case 'fan_level':
      return t(hass, `step.${step.type}`, {
        value: numText(hass, step.value, Number.isInteger(step.value) ? 0 : 1),
      });
    case 'recirculation':
      return t(hass, 'step.recirculation', { state: onOff(step.on) });
    case 'ac_mode':
      return t(hass, `step.ac_mode.${step.mode}`);
    case 'heat':
      return t(hass, `step.heat.${step.target}`, { state: onOff(step.on) });
    case 'preheat_battery':
      return t(hass, 'step.preheat_battery');
    case 'windows':
    case 'sunshade':
      return t(hass, `step.${step.type}_${step.open ? 'open' : 'close'}`);
    case 'wait':
      return t(hass, 'step.wait', {
        value: numText(hass, step.value, Number.isInteger(step.value) ? 0 : 1),
      });
  }
}

interface Run {
  preset: Preset;
  states: StepState[];
  error?: { index: number; message: string };
  unavailable?: boolean;
  /** Home Assistant took over the later steps. */
  ok?: boolean;
}

export class LmcPresets extends LitElement {
  static properties = {
    hass: { attribute: false },
    ents: { attribute: false },
    config: { attribute: false },
    _run: { state: true },
  };

  hass?: HomeAssistant;
  ents?: VehicleEntities;
  config?: LmcConfig;
  private _run?: Run;
  private _busy = false;
  protected readonly lockWatch = new LockWatch(this);
  private _closeTimer?: ReturnType<typeof setTimeout>;

  disconnectedCallback() {
    super.disconnectedCallback();
    clearTimeout(this._closeTimer);
  }

  // When an admin opens the dashboard, set up the helper script so other users can run waits too.
  updated() {
    if (!this.hass) return;
    const presets = presetsOf(this.hass, this.config);
    if (needsScript(presets)) void ensureScript(this.hass);
    if (this.ents) requestSync(this.hass, presets, this.ents);
  }

  private async _tap(preset: Preset) {
    const hass = this.hass!;
    // Busy before asking, so a double tap cannot open two dialogs or start two runs.
    if (this._busy || locked()) return;
    this._busy = true;
    try {
      if (
        preset.confirm &&
        !(await confirm(this, t(hass, 'confirm.preset', { name: preset.name })))
      )
        return;
      clearTimeout(this._closeTimer);
      lock(burstMs(preset.steps, this.ents!));
      // An older helper script cannot check the new steps, so update it first.
      await ensureScript(hass);
      let last: StepState[] = [];
      const run = scriptRunner(hass);
      const ok = await runSteps(
        hass,
        preset.steps,
        this.ents!,
        (states, error) => {
          last = states;
          this._run = { preset, states, error };
        },
        {
          getHass: () => this.hass!,
          handOff: run
            ? {
                run,
                name: preset.name,
                failed: (step) => t(hass, 'script.not_confirmed', { step: stepName(hass, step) }),
              }
            : undefined,
        },
      );
      // runSteps reports success even when every step was skipped: nothing was done.
      if (ok && last.every((s) => s === 'skipped')) {
        this._run = { preset, states: last, unavailable: true };
      } else if (ok) {
        this._run = { preset, states: last, ok };
        this._closeTimer = setTimeout(() => (this._run = undefined), 5000);
      }
    } finally {
      this._busy = false;
    }
  }

  /** The ends of timed steps, which Home Assistant sends later: "After 2 min: Close windows". */
  private _ends(hass: HomeAssistant, run: Run) {
    const state: StepState = run.ok ? 'handed' : run.error ? 'skipped' : 'pending';
    return timeline(run.preset.steps, this.ents!)
      .later.filter((l) => l.step !== run.preset.steps[l.index])
      .map(
        (l) =>
          html`<li class="step ${state}">
            <span class="icon" role="img" aria-label=${t(hass, `step.state.${state}`)}
              >${ICON[state]}</span
            >
            <span
              >${t(hass, 'presets.later', {
                minutes: numText(hass, l.at, Number.isInteger(l.at) ? 0 : 1),
                step: stepName(hass, l.step),
              })}</span
            >
          </li>`,
      );
  }

  render() {
    const { hass } = this;
    const presets = hass ? presetsOf(hass, this.config) : [];
    if (!hass || !this.ents || !presets.length) return nothing;
    const run = this._run;
    return html`<div class="block">
      <div class="presets">
        ${presets.map(
          (p) =>
            html`<button
              class="preset"
              ?disabled=${locked()}
              style=${styleMap(p.color ? { '--lmc-preset-color': p.color } : {})}
              aria-label=${p.schedule?.time ? `${p.name}, ${scheduleText(hass, p)}` : p.name}
              title=${p.schedule?.time ? scheduleText(hass, p) : nothing}
              @click=${() => void this._tap(p)}
            >
              ${p.icon ? html`<ha-icon .icon=${p.icon}></ha-icon>` : html`<span class="dot"></span>`}
              <span>${p.name}</span>
              ${
                p.schedule?.time
                  ? html`<span class="when"
                      ><ha-icon icon="mdi:clock-outline"></ha-icon
                      >${p.schedule.time.slice(0, 5)}</span
                    >`
                  : nothing
              }
            </button>`,
        )}
      </div>
      ${
        run
          ? html`<ul class="progress" role="status" aria-label=${run.preset.name}>
              ${run.preset.steps.map((step, i) => {
                const state = run.states[i] ?? 'pending';
                return html`<li class="step ${state}">
                  <span class="icon" role="img" aria-label=${t(hass, `step.state.${state}`)}
                    >${ICON[state]}</span
                  >
                  <span>${stepName(hass, step)}</span>
                  ${
                    run.error?.index === i
                      ? html`<span class="message">${run.error.message}</span>`
                      : nothing
                  }
                </li>`;
              })}
              ${this._ends(hass, run)}
              ${
                run.unavailable
                  ? html`<li class="message">${t(hass, 'presets.unavailable')}</li>`
                  : nothing
              }
            </ul>`
          : nothing
      }
    </div>`;
  }

  static styles = [
    blockStyles,
    css`
      .presets {
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 8px;
      }
      .preset {
        --mark: var(--lmc-preset-color, var(--lmc-c-accent));
        display: inline-flex;
        align-items: center;
        gap: 8px;
        min-height: 40px;
        padding: 0 16px 0 12px;
        border-radius: 20px;
        border: 1px solid var(--lmc-line);
        background: var(--lmc-surface-2);
        font-size: 0.875em;
        font-weight: 500;
      }
      .preset:disabled {
        opacity: 0.5;
        cursor: default;
      }
      .when {
        display: inline-flex;
        align-items: center;
        gap: 2px;
        font-size: 0.8em;
        font-weight: 400;
        color: var(--lmc-c-muted);
        --mdc-icon-size: 14px;
      }
      .when ha-icon {
        color: inherit;
      }
      .dot {
        width: 8px;
        height: 8px;
        margin: 0 2px;
        border-radius: 50%;
        background: var(--mark);
      }
      ha-icon {
        --mdc-icon-size: 18px;
        color: var(--mark);
      }
      .progress {
        margin: 12px 0 0;
        padding: 0;
        list-style: none;
        font-size: 0.875em;
      }
      .step {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        padding: 2px 0;
      }
      .icon {
        width: 1em;
        text-align: center;
      }
      .done .icon {
        color: var(--lmc-c-ok);
      }
      .failed,
      .message {
        color: var(--lmc-c-alert);
      }
      .skipped,
      .pending {
        color: var(--lmc-c-muted);
      }
    `,
  ];
}

if (!customElements.get('lmc-presets')) customElements.define('lmc-presets', LmcPresets);
