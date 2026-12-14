import type { HomeAssistant, Preset } from '../types';

/**
 * A preset's steps from its first wait onward run in Home Assistant, so they finish (windows
 * close) even when the dashboard is closed. An admin's browser runs them directly with
 * execute_script; everyone else needs this stored script, which an admin adds with a button in
 * the card editor (see schedule.ts). Nothing is written without that.
 */
export const SCRIPT_ID = 'leapmotor_mate_card_steps';
export const SCRIPT_ENTITY = `script.${SCRIPT_ID}`;

/** A step as the script gets it: a wait in minutes, or an action with an optional check. */
export type ScriptStep =
  | { wait: number }
  | {
      action: string;
      target: { entity_id: string };
      data: Record<string, unknown>;
      check?: { entity_id: string; state: string; states: string[]; stop: boolean; failed: string };
      /** Already sent: only check it, and send it again if it did not take. */
      verify?: boolean;
    };

const press = {
  action: '{{ repeat.item.action }}',
  target: '{{ repeat.item.target }}',
  data: '{{ repeat.item.data | default({}) }}',
};
const check = {
  wait_template: '{{ states(repeat.item.check.entity_id) in repeat.item.check.states }}',
  timeout: 90,
};

export const SCRIPT_CONFIG = {
  // The script editor makes the id from the alias, so a pasted copy gets the same id.
  alias: 'Leapmotor Mate card steps',
  description:
    'Made by the Leapmotor Mate card. Runs the steps of a climate preset after a wait, so they ' +
    'also finish when the dashboard is closed. A step the car does not confirm is sent once more ' +
    'and then reported in a notification; for windows and sunshade it also stops there.',
  mode: 'parallel',
  icon: 'mdi:car-clock',
  fields: {
    name: { description: 'The preset name, used in a notification.' },
    steps: { description: 'The steps, sent by the card.' },
  },
  sequence: [
    {
      repeat: {
        for_each: '{{ steps }}',
        sequence: [
          {
            if: '{{ repeat.item.wait is defined }}',
            // Never longer than 10 minutes, whatever is sent.
            then: [{ delay: '{{ (([repeat.item.wait | float(0), 10] | min) * 60) | int }}' }],
            else: [
              { if: '{{ not repeat.item.verify | default(false) }}', then: [press] },
              {
                if: '{{ repeat.item.check is defined }}',
                then: [
                  check,
                  {
                    if: '{{ not wait.completed }}',
                    then: [
                      press,
                      check,
                      {
                        if: '{{ not wait.completed }}',
                        then: [
                          {
                            action: 'persistent_notification.create',
                            data: {
                              title: '{{ name }}',
                              message: '{{ repeat.item.check.failed }}',
                              notification_id: SCRIPT_ID,
                            },
                          },
                          {
                            if: '{{ repeat.item.check.stop }}',
                            then: [{ stop: 'The car did not confirm the step', error: true }],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
  ],
};

export const needsScript = (presets: Preset[]) =>
  presets.some(
    (p) =>
      !!p.schedule?.time ||
      // More than one command: the later ones are spaced out by the script.
      p.steps.length > 1 ||
      p.steps.some((s) => 'minutes' in s && !!s.minutes),
  );

/**
 * Starts the steps in Home Assistant and resolves once they are under way: through the stored
 * script, or for an admin straight from the browser (Home Assistant keeps running it when the
 * browser goes away). Null when neither is possible.
 */
export function scriptRunner(
  hass: HomeAssistant,
): ((variables: Record<string, unknown>) => Promise<unknown>) | null {
  if (hass.states[SCRIPT_ENTITY])
    return (variables) =>
      hass.callService('script', 'turn_on', { variables }, { entity_id: SCRIPT_ENTITY });
  if (!hass.user?.is_admin) return null;
  return (variables) => {
    const run = hass.callWS({
      type: 'execute_script',
      sequence: SCRIPT_CONFIG.sequence,
      variables,
    });
    // Errors after the start (car did not confirm) end up in the script's own notification.
    run.catch(() => {});
    // A sequence Home Assistant rejects fails at once; one that runs never resolves in time.
    return Promise.race([run, new Promise((r) => setTimeout(r, 3000))]);
  };
}
