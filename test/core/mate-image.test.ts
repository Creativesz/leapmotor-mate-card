import { afterEach, describe, expect, it, vi } from 'vitest';
import '../../src/leapmotor-mate-card';
import { mateIngressBase, resetMateImage } from '../../src/core/mate-image';
import { resolveVehicle } from '../../src/core/resolve';
import type { HomeAssistant, LmcConfig } from '../../src/types';
import { fakeHass } from '../fixtures/hass';

function supervisor(addons: { slug: string }[], state = 'started') {
  return vi.fn(async (msg: { endpoint: string }) => {
    if (msg.endpoint === '/addons') return { addons };
    if (msg.endpoint.endsWith('/info')) return { ingress_url: '/api/hassio_ingress/tok', state };
    if (msg.endpoint === '/ingress/session') return { session: 'sess1' };
    return {};
  });
}

afterEach(() => {
  resetMateImage();
  document.body.innerHTML = '';
});

describe('mateIngressBase', () => {
  it('finds the Mate add-on, opens an ingress session and returns its base URL', async () => {
    const hass = fakeHass();
    hass.callWS = supervisor([{ slug: 'core_ssh' }, { slug: 'a1b2c3_leapmotor_mate' }]) as never;
    // The cookie is scoped to the ingress path, so document.cookie here never shows it.
    const cookies: string[] = [];
    vi.spyOn(document, 'cookie', 'set').mockImplementation((v) => void cookies.push(v));
    expect(await mateIngressBase(hass)).toBe('/api/hassio_ingress/tok/');
    expect(hass.callWS).toHaveBeenCalledWith(
      expect.objectContaining({ endpoint: '/addons/a1b2c3_leapmotor_mate/info' }),
    );
    expect(cookies).toContainEqual(
      expect.stringMatching(/^ingress_session=sess1;path=\/api\/hassio_ingress\//),
    );
  });

  it('is null without the add-on, when it is stopped, or when supervisor calls fail', async () => {
    const hass = fakeHass();
    hass.callWS = supervisor([{ slug: 'core_ssh' }]) as never;
    expect(await mateIngressBase(hass)).toBeNull();
    resetMateImage();
    hass.callWS = supervisor([{ slug: 'leapmotor_mate' }], 'stopped') as never;
    expect(await mateIngressBase(hass)).toBeNull();
    resetMateImage();
    hass.callWS = vi.fn().mockRejectedValue(new Error('Unauthorized')) as never;
    expect(await mateIngressBase(hass)).toBeNull();
  });

  it('the car block shows the Mate picture, and the drawing when told to', async () => {
    const hass: HomeAssistant = fakeHass();
    hass.callWS = supervisor([{ slug: 'leapmotor_mate' }]) as never;
    const base: LmcConfig = { type: 'custom:leapmotor-mate-card' };
    const res = resolveVehicle(hass, base);
    if (!res.ok) throw new Error('no vehicle');
    const mount = async (config: LmcConfig) => {
      const el = document.createElement('lmc-car') as HTMLElement & Record<string, unknown>;
      Object.assign(el, { hass, ents: res.entities, config });
      document.body.appendChild(el);
      return el as unknown as HTMLElement & { updateComplete: Promise<boolean> };
    };
    const el = await mount(base);
    await vi.waitFor(() =>
      expect(el.shadowRoot!.querySelector('img')?.getAttribute('src')).toMatch(
        /^\/api\/hassio_ingress\/tok\/api\/car-picture\?still=1&s=[01]{8}$/,
      ),
    );
    document.body.innerHTML = '';
    const drawn = await mount({ ...base, image: 'drawing' });
    await drawn.updateComplete;
    expect(drawn.shadowRoot!.querySelector('img')).toBeNull();
    expect(drawn.shadowRoot!.querySelector('svg')).not.toBeNull();
  });
});
