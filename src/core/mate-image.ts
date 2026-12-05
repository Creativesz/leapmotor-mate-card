import type { HomeAssistant } from '../types';

/**
 * The LeapMotor Mate add-on serves the owner's own car picture (model and paint from the Leapmotor
 * cloud, with open doors, trunk and charge cable drawn in) at `api/car-picture` behind HA ingress.
 * Ingress needs a session cookie, created the same way the HA frontend does for add-on panels.
 * Supervisor calls are admin-only and absent without HA OS/Supervised: then this resolves to null.
 */
type Supervisor = <T>(endpoint: string, method: 'get' | 'post', data?: object) => Promise<T>;

let base: Promise<string | null> | undefined;
let session: string | undefined;
let keepAlive: ReturnType<typeof setInterval> | undefined;

function setCookie(s: string) {
  session = s;
  const secure = location.protocol === 'https:' ? ';Secure' : '';
  document.cookie = `ingress_session=${s};path=/api/hassio_ingress/;SameSite=Strict${secure}`;
}

async function openSession(call: Supervisor) {
  setCookie((await call<{ session: string }>('/ingress/session', 'post')).session);
  // Ingress sessions expire after 15 min without validation; HA's own add-on panel validates every minute.
  keepAlive ??= setInterval(() => {
    call('/ingress/validate_session', 'post', { session }).catch(() =>
      openSession(call).catch(() => undefined),
    );
  }, 60_000);
}

/** The Mate add-on's ingress base URL (ends in `/`), or null when it cannot be reached. */
export function mateIngressBase(hass: HomeAssistant): Promise<string | null> {
  const call: Supervisor = (endpoint, method, data) =>
    hass.callWS({ type: 'supervisor/api', endpoint, method, ...(data ? { data } : {}) });
  base ??= (async () => {
    try {
      const { addons } = await call<{ addons: { slug: string; state?: string }[] }>(
        '/addons',
        'get',
      );
      const addon = addons.find((a) => /(^|_)leapmotor_mate$/.test(a.slug));
      if (!addon) return null;
      const info = await call<{ ingress_url?: string | null; state?: string }>(
        `/addons/${addon.slug}/info`,
        'get',
      );
      if (!info.ingress_url || info.state !== 'started') return null;
      await openSession(call);
      return info.ingress_url.endsWith('/') ? info.ingress_url : `${info.ingress_url}/`;
    } catch {
      return null;
    }
  })();
  return base;
}

/** Test hook: forget the cached lookup. */
export function resetMateImage() {
  base = undefined;
  session = undefined;
  if (keepAlive) clearInterval(keepAlive);
  keepAlive = undefined;
}
