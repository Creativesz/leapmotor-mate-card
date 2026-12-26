/**
 * The pictures behind the Biscayne Ocean Drive style: a sun over the bay, with a skyline and a palm,
 * placed behind the car. Drawn here, so nothing is loaded from the internet.
 */
interface Scene {
  sun: [string, string, string];
  sunOpacity: number;
  city: string;
  sea: [string, string];
  glitter: string;
  palm: string;
}

const HORIZON = 142;

/** Low art deco blocks on the far shore: x, width, height. */
const TOWERS = [
  [20, 22, 13],
  [44, 14, 24],
  [60, 26, 11],
  [92, 16, 18],
  [112, 24, 9],
  [142, 14, 14],
  [330, 16, 13],
  [350, 26, 9],
  [380, 14, 20],
  [398, 24, 12],
  [428, 16, 27],
  [448, 28, 15],
];

/** Sun glitter on the water: x, y, half width. */
const GLINTS = [
  [250, 147, 46],
  [214, 152, 18],
  [282, 153, 24],
  [246, 159, 34],
  [306, 162, 16],
  [196, 165, 22],
  [262, 169, 42],
  [228, 178, 26],
  [300, 180, 28],
];

const PALM =
  'M424 52L415 50L407 58L407 50L398 62L399 51L392 65L391 53L387 67L383 57L381 68L376 63L375 69L368 70L370 63L375 62L375 57L383 56L380 51L390 52L388 46L399 50L398 43L407 49L410 44L415 49zM424 52L416 47L406 52L408 43L396 52L400 41L390 54L393 42L387 55L386 44L383 55L379 49L379 55L372 56L374 49L378 48L377 43L386 43L383 37L393 41L392 33L401 40L403 33L408 42L414 38L416 46zM424 52L419 44L411 44L415 38L404 41L411 35L400 41L408 34L400 43L404 34L402 44L401 37L401 43L397 42L396 38L400 36L396 33L404 33L401 27L408 32L409 25L412 34L417 29L416 38L422 37L420 44zM424 52L423 44L418 41L423 38L416 34L423 34L415 30L422 32L415 30L423 32L427 40L423 34L426 39L422 39L419 38L422 34L417 38L422 32L428 27L424 32L431 29L424 34L431 33L424 38L429 40L424 44zM424 52L427 44L425 38L431 38L429 30L434 34L436 26L438 32L444 27L441 33L448 33L445 36L449 38L447 41L443 42L444 37L443 43L441 34L446 42L438 34L446 39L435 35L442 40L432 38L436 44L428 44zM424 52L431 45L433 38L439 41L444 32L446 39L454 32L453 39L463 35L460 41L468 41L467 46L472 47L473 53L467 53L466 47L462 53L460 42L460 53L453 40L457 52L446 40L451 50L439 42L442 50L432 46zM424 52L433 49L438 43L441 48L450 42L450 49L461 45L458 51L469 50L466 55L474 56L474 61L478 62L481 69L473 68L473 62L467 67L465 56L462 66L458 52L457 64L450 50L451 62L441 49L441 58L433 50zM424 52L431 53L438 51L438 55L447 53L444 58L454 57L451 61L460 62L457 66L464 68L463 72L467 74L468 79L462 78L462 73L457 76L456 67L452 74L450 62L447 71L444 59L442 68L437 56L435 62L431 54zM424 52L417 54L413 62L411 56L407 67L405 58L402 71L399 62L397 73L393 67L392 75L387 72L387 77L381 78L382 73L386 72L385 67L392 66L389 62L398 61L394 57L404 57L401 53L411 54L411 51L417 52z';

function picture(s: Scene): string {
  const towers = TOWERS.map(([x, w, h]) => `M${x} ${HORIZON}v-${h}h${w}v${h}z`).join('');
  const glints = GLINTS.map(
    ([x, y, w]) => `M${x - w} ${y}q${w}-3 ${2 * w} 0q-${w} 3-${2 * w} 0`,
  ).join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 200" preserveAspectRatio="xMidYMid slice">` +
    `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${s.sun[0]}"/>` +
    `<stop offset=".5" stop-color="${s.sun[1]}"/><stop offset="1" stop-color="${s.sun[2]}"/></linearGradient>` +
    `<linearGradient id="w" x1="0" y1="0" x2="0" y2="1"><stop stop-color="${s.sea[0]}"/>` +
    `<stop offset="1" stop-color="${s.sea[1]}" stop-opacity="0"/></linearGradient>` +
    `<radialGradient id="h"><stop offset=".45" stop-color="${s.sun[1]}" stop-opacity=".26"/>` +
    `<stop offset="1" stop-color="${s.sun[2]}" stop-opacity="0"/></radialGradient>` +
    `<clipPath id="c"><path d="M0 0h500v${HORIZON}H0z"/></clipPath></defs>` +
    `<g clip-path="url(#c)"><ellipse cx="250" cy="104" rx="215" ry="104" fill="url(#h)"/>` +
    `<circle cx="250" cy="88" r="80" fill="url(#s)" opacity="${s.sunOpacity}"/></g>` +
    `<path d="${towers}" fill="${s.city}"/>` +
    `<path d="M0 ${HORIZON}h500v58H0z" fill="url(#w)"/>` +
    `<path d="${glints}" fill="${s.glitter}"/>` +
    `<path d="M421 200C423 150 416 95 422 52h4C421 95 429 150 428 200z${PALM}" fill="${s.palm}"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

export const OCEAN_NIGHT = picture({
  sun: ['#ffd166', '#ff8a5c', '#ff4f9a'],
  sunOpacity: 0.62,
  city: '#2b1747',
  sea: ['#17607a', '#0c3450'],
  glitter: 'rgba(255, 178, 160, 0.38)',
  palm: '#0a1b2d',
});

export const OCEAN_DAY = picture({
  sun: ['#fff0b8', '#ffc59a', '#ff9a80'],
  sunOpacity: 0.75,
  city: 'rgba(214, 120, 136, 0.34)',
  sea: ['#6fd3d6', '#c8efe9'],
  glitter: 'rgba(255, 255, 255, 0.9)',
  palm: 'rgba(11, 107, 120, 0.42)',
});
