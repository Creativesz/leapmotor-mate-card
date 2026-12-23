import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/leapmotor-mate-card';
import type { LeapmotorMateCard } from '../../src/ui/card';
import type { ConfirmDetail, LmcConfirmDialog } from '../../src/ui/confirm-dialog';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { fakeHass } from '../fixtures/hass';

const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };

async function mount(config: Partial<LmcConfig> = {}, hass: HomeAssistant = fakeHass()) {
  const card = document.createElement('leapmotor-mate-card') as LeapmotorMateCard;
  card.setConfig({ ...base, ...config });
  card.hass = hass;
  document.body.appendChild(card);
  await card.updateComplete;
  return card;
}

const blockTags = (card: LeapmotorMateCard) =>
  [...card.shadowRoot!.querySelectorAll('.panel > *')].map((el) => el.localName);
const panels = (card: LeapmotorMateCard) =>
  [...card.shadowRoot!.querySelectorAll('.panel')].map((el) => el.classList[1]);

afterEach(() => {
  document.body.innerHTML = '';
});

describe('card shell', () => {
  it('renders the default blocks on their panels', async () => {
    const card = await mount();
    expect(panels(card)).toEqual(['battery', 'car', 'history', 'location']);
    expect(blockTags(card)).toEqual([
      'lmc-header',
      'lmc-status',
      'lmc-car',
      'lmc-active',
      'lmc-climate',
      'lmc-heating',
      'lmc-quick-actions',
      'lmc-presets',
      'lmc-charges',
      'lmc-trips',
      'lmc-location',
    ]);
  });

  it('a chosen language reaches every block, whatever the profile language', async () => {
    const card = await mount({ language: 'fr' });
    const blocks = [...card.shadowRoot!.querySelectorAll('.panel > *')] as unknown as {
      hass: { locale: { language: string } };
    }[];
    expect(blocks.length).toBeGreaterThan(0);
    for (const b of blocks) expect(b.hass.locale.language).toBe('fr');
  });

  it('hides the presets block once every preset is removed', async () => {
    const card = await mount({ presets: [] });
    expect(blockTags(card)).not.toContain('lmc-presets');
  });

  it('renders only configured blocks; panels follow their first block, unknown ones ignored', async () => {
    const card = await mount({ blocks: ['trips', 'charges', 'bogus' as never, 'header'] });
    expect(panels(card)).toEqual(['history', 'battery']);
    expect(blockTags(card)).toEqual(['lmc-trips', 'lmc-charges', 'lmc-header']);
  });

  it('V2L is off by default and shows when its block is on', async () => {
    expect(blockTags(await mount({}))).not.toContain('lmc-v2l');
    document.body.innerHTML = '';
    expect(blockTags(await mount({ blocks: ['charges', 'v2l'] }))).toEqual([
      'lmc-charges',
      'lmc-v2l',
    ]);
  });

  it('a panel whose blocks are all hidden disappears', async () => {
    let card = await mount({ blocks: ['header', 'charges'] });
    expect(panels(card)).toEqual(['battery', 'history']);
    document.body.innerHTML = '';
    card = await mount({ blocks: ['quick_actions'] });
    expect(panels(card)).toEqual(['car']);
    expect(card.shadowRoot!.querySelector('.side')).toBeNull();
    document.body.innerHTML = '';
    // Location hides with its tracker missing.
    const hass = fakeHass({ states: { 'device_tracker.leapmotor_mate_123456_location': null } });
    card = await mount({ blocks: ['location', 'header'] }, hass);
    expect(panels(card)).toEqual(['battery']);
  });

  it('status draws in two panels: the list and the car', async () => {
    const card = await mount({ blocks: ['status'] });
    expect(panels(card)).toEqual(['battery', 'car']);
    expect(blockTags(card)).toEqual(['lmc-status', 'lmc-car']);
  });

  it('passes hass, resolved entities and config to blocks', async () => {
    const hass = fakeHass();
    const card = await mount({ blocks: ['status'] }, hass);
    const el = card.shadowRoot!.querySelector('lmc-status') as unknown as Record<string, unknown>;
    // The card's own copy, with its units and date notation added.
    expect((el.hass as typeof hass).states).toBe(hass.states);
    expect((el.hass as typeof hass).lmc?.units).toBe('metric');
    expect(el.config).toMatchObject({ blocks: ['status'] });
    expect((el.ents as Record<string, string>).battery).toBe(
      'sensor.leapmotor_mate_123456_battery',
    );
  });

  it('applies style defaults and config colours on ha-card', async () => {
    const card = await mount({ style: 'neon', colors: { accent: '#ff0000' } });
    const style = (card.shadowRoot!.querySelector('ha-card') as HTMLElement).style;
    expect(style.getPropertyValue('--lmc-accent-default')).toBe('#0090b8');
    expect(style.getPropertyValue('--lmc-accent')).toBe('#ff0000');
  });

  it('uses dark palette when HA is in dark mode', async () => {
    const hass = fakeHass();
    hass.themes = { darkMode: true };
    const card = await mount({ style: 'neon' }, hass);
    const style = (card.shadowRoot!.querySelector('ha-card') as HTMLElement).style;
    expect(style.getPropertyValue('--lmc-accent-default')).toBe('#00e5ff');
  });

  it('shows the pick-device message with two Mate devices', async () => {
    const hass = fakeHass({
      mates: [
        { id: 'a', name: 'Car A', slug: 'car_a' },
        { id: 'b', name: 'Car B', slug: 'car_b' },
      ],
    });
    const card = await mount({}, hass);
    const haCard = card.shadowRoot!.querySelector('ha-card') as HTMLElement;
    expect(haCard.textContent).toContain('Several Leapmotor vehicles found');
    expect(blockTags(card)).toEqual([]);
  });

  it('shows the no-device message without a Mate device', async () => {
    const card = await mount({}, fakeHass({ mates: [] }));
    expect(card.shadowRoot!.querySelector('ha-card')!.textContent).toContain(
      'No Leapmotor vehicle found',
    );
  });

  it('estimates its size from the blocks it shows', async () => {
    expect((await mount()).getCardSize()).toBeGreaterThan(20);
    document.body.innerHTML = '';
    expect((await mount({ blocks: ['header'] })).getCardSize()).toBeLessThan(10);
  });

  it('sections view: full width, at least half', async () => {
    expect((await mount()).getGridOptions()).toEqual({ columns: 12, min_columns: 6, rows: 'auto' });
  });

  it('new cards start in the mate style', () => {
    const Card = customElements.get('leapmotor-mate-card') as unknown as typeof LeapmotorMateCard;
    expect(Card.getStubConfig().style).toBe('mate');
  });
});

describe('confirmation flow', () => {
  async function request(card: LeapmotorMateCard, text: string) {
    const resolve = vi.fn();
    const block = card.shadowRoot!.querySelector('lmc-quick-actions')!;
    block.dispatchEvent(
      new CustomEvent<ConfirmDetail>('lmc-confirm', {
        detail: { text, resolve },
        bubbles: true,
        composed: true,
      }),
    );
    const dialog = card.shadowRoot!.querySelector('lmc-confirm-dialog') as LmcConfirmDialog;
    await dialog.updateComplete;
    return { resolve, dialog, root: dialog.shadowRoot! };
  }

  it('confirm resolves true', async () => {
    const card = await mount();
    const { resolve, root } = await request(card, 'Open the trunk?');
    expect(root.querySelector('[role="alertdialog"]')?.getAttribute('aria-modal')).toBe('true');
    expect(root.textContent).toContain('Open the trunk?');
    (root.querySelector('button.confirm') as HTMLButtonElement).click();
    await vi.waitFor(() => expect(resolve).toHaveBeenCalledWith(true));
  });

  it('cancel resolves false and moves focus to cancel on open', async () => {
    const card = await mount();
    const { resolve, dialog, root } = await request(card, 'Unlock?');
    const cancel = root.querySelector('button.cancel') as HTMLButtonElement;
    await vi.waitFor(() => expect(root.activeElement).toBe(cancel));
    cancel.click();
    await vi.waitFor(() => expect(resolve).toHaveBeenCalledWith(false));
    await dialog.updateComplete;
    expect(root.querySelector('[role="alertdialog"]')).toBeNull();
  });

  it('Escape cancels', async () => {
    const card = await mount();
    const { resolve, root } = await request(card, 'Unlock?');
    root
      .querySelector('[role="alertdialog"]')!
      .dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await vi.waitFor(() => expect(resolve).toHaveBeenCalledWith(false));
  });

  it('Escape does not bubble past the dialog', async () => {
    const card = await mount();
    const { root } = await request(card, 'Unlock?');
    const outer = vi.fn();
    document.body.addEventListener('keydown', outer);
    const ev = new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    root.querySelector('[role="alertdialog"]')!.dispatchEvent(ev);
    document.body.removeEventListener('keydown', outer);
    expect(outer).not.toHaveBeenCalled();
    expect(ev.defaultPrevented).toBe(true);
  });

  it('a second ask resolves the first one false', async () => {
    const card = await mount();
    const first = await request(card, 'One?');
    const second = await request(card, 'Two?');
    await vi.waitFor(() => expect(first.resolve).toHaveBeenCalledWith(false));
    expect(second.root.textContent).toContain('Two?');
    expect(second.resolve).not.toHaveBeenCalled();
  });
});
