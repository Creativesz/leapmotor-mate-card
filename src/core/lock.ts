import type { ReactiveController, ReactiveControllerHost } from 'lit';

/**
 * One lockout for every control that sends the car a command: it handles one at a time.
 * Kept across a reload; shortcut: per browser, so another phone is not held back.
 */
export const LOCK_MS = 30000;
const KEY = 'lmc-lock';

const hosts = new Set<ReactiveControllerHost>();
let until = Number(globalThis.localStorage?.getItem(KEY)) || 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export const locked = () => until > Date.now();

const redraw = () => hosts.forEach((h) => h.requestUpdate());

function wake() {
  clearTimeout(timer);
  if (locked()) timer = setTimeout(redraw, until - Date.now() + 50);
  redraw();
}

export function lock(ms = LOCK_MS) {
  until = Math.max(until, Date.now() + ms);
  globalThis.localStorage?.setItem(KEY, String(until));
  wake();
}

/** For tests. */
export function resetLock() {
  until = 0;
  globalThis.localStorage?.removeItem(KEY);
  wake();
}

/** Redraws a block when the lockout starts or ends. */
export class LockWatch implements ReactiveController {
  constructor(private host: ReactiveControllerHost) {
    host.addController(this);
  }
  hostConnected() {
    hosts.add(this.host);
    wake();
  }
  hostDisconnected() {
    hosts.delete(this.host);
  }
}
