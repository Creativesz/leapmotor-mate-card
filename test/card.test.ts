import { describe, expect, it, vi } from 'vitest';
import '../src/leapmotor-mate-card';
import type { LeapmotorMateCard } from '../src/ui/card';
import type { LmcConfig } from '../src/types';

describe('leapmotor-mate-card', () => {
  it('registers the custom element', () => {
    expect(customElements.get('leapmotor-mate-card')).toBeDefined();
  });

  it('registers itself in window.customCards', () => {
    expect(window.customCards).toContainEqual(
      expect.objectContaining({
        type: 'leapmotor-mate-card',
        name: 'Leapmotor Mate Card',
        preview: true,
      }),
    );
  });

  it('registers in window.customCards only once when loaded twice', async () => {
    vi.resetModules();
    await import('../src/leapmotor-mate-card');
    expect(window.customCards!.filter((c) => c.type === 'leapmotor-mate-card')).toHaveLength(1);
  });

  it('accepts a valid config and rejects an invalid one', () => {
    const card = document.createElement('leapmotor-mate-card') as LeapmotorMateCard;
    expect(() => card.setConfig({ type: 'custom:leapmotor-mate-card' })).not.toThrow();
    expect(() => card.setConfig({} as LmcConfig)).toThrow('Invalid configuration');
  });

  it('renders an ha-card with the configured name', async () => {
    const card = document.createElement('leapmotor-mate-card') as LeapmotorMateCard;
    card.setConfig({ type: 'custom:leapmotor-mate-card', name: 'My C10' });
    document.body.appendChild(card);
    await card.updateComplete;
    expect(card.shadowRoot?.querySelector('ha-card')?.textContent).toContain('My C10');
    card.remove();
  });
});
