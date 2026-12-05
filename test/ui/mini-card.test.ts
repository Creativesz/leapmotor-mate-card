import { afterEach, describe, expect, it } from 'vitest';
import '../../src/leapmotor-mate-card';
import type { HomeAssistant } from '../../src/types';
import { fakeHass } from '../fixtures/hass';

type Mini = HTMLElement & {
  setConfig(c: object): void;
  hass: HomeAssistant;
  updateComplete: Promise<boolean>;
};

async function mount(hass: HomeAssistant, config: object = {}) {
  const el = document.createElement('leapmotor-mate-mini-card') as Mini;
  el.setConfig({ type: 'custom:leapmotor-mate-mini-card', ...config });
  el.hass = hass;
  document.body.appendChild(el);
  await el.updateComplete;
  return el;
}

afterEach(() => {
  document.body.innerHTML = '';
});

describe('leapmotor-mate-mini-card', () => {
  it('shows battery, range and one lock button without the status line', async () => {
    const el = await mount(fakeHass());
    const root = el.shadowRoot!;
    expect(root.querySelector('.battery')!.textContent).toMatch(/\d+%/);
    expect(root.querySelector('.range')).not.toBeNull();
    const qa = root.querySelector('lmc-quick-actions')!;
    await (qa as unknown as Mini).updateComplete;
    expect(qa.shadowRoot!.querySelectorAll('button.action')).toHaveLength(1);
    expect(qa.shadowRoot!.querySelector('button.action.lock')).not.toBeNull();
    expect(qa.shadowRoot!.querySelector('.line')).toBeNull();
  });

  it('says so when no car is found, and rejects another card type', async () => {
    const el = await mount(fakeHass({ mates: [] }));
    expect(el.shadowRoot!.querySelector('.message')).not.toBeNull();
    expect(() => el.setConfig({ type: 'custom:other' })).toThrow();
  });

  it('is offered in the card picker', () => {
    expect(window.customCards!.some((c) => c.type === 'leapmotor-mate-mini-card')).toBe(true);
  });
});
