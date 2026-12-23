import { LeapmotorMateCard } from './ui/card';
import { LeapmotorMateMiniCard } from './ui/mini-card';
import { LmcConfirmDialog } from './ui/confirm-dialog';
import './ui/blocks/header';
import './ui/blocks/status-list';
import './ui/blocks/car';
import './ui/blocks/location';
import './ui/blocks/presets';
import './ui/blocks/quick-actions';
import './ui/blocks/active';
import './ui/blocks/charge-limit';
import './ui/blocks/charge-window';
import './ui/blocks/climate';
import './ui/blocks/trips';
import './ui/blocks/charges';
import './ui/blocks/v2l';
import './ui/blocks/heating';
import './ui/editor/editor';

if (!customElements.get('leapmotor-mate-card')) {
  customElements.define('leapmotor-mate-card', LeapmotorMateCard);
}
if (!customElements.get('leapmotor-mate-mini-card')) {
  customElements.define('leapmotor-mate-mini-card', LeapmotorMateMiniCard);
}
if (!customElements.get('lmc-confirm-dialog')) {
  customElements.define('lmc-confirm-dialog', LmcConfirmDialog);
}

window.customCards ??= [];
if (!window.customCards.some((c) => c.type === 'leapmotor-mate-card')) {
  window.customCards.push({
    type: 'leapmotor-mate-card',
    name: 'Leapmotor Mate Card',
    description:
      'Status, climate presets and history for Leapmotor cars. Needs the Leapmotor Mate add-on.',
    preview: true,
  });
}
if (!window.customCards.some((c) => c.type === 'leapmotor-mate-mini-card')) {
  window.customCards.push({
    type: 'leapmotor-mate-mini-card',
    name: 'Leapmotor Mate Mini Card',
    description: 'Battery, range and the lock button in one row, for a phone home screen.',
    preview: true,
  });
}
