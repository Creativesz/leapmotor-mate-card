import type { LmcConfig } from '../types';
import { familyOf } from './capacity';

/**
 * Side views on Leapmotor's own website, per model family and paint. Nothing is copied into the
 * card: the browser loads them from there, so a moved file just leaves the drawn car.
 */
const SITE = 'https://www.leapmotor.net';

const B10 = {
  'starry-night-blue':
    'b10/starry_night_blue-127d1a453182643d693c66c40fc91bfb1.png?sfvrsn=53f7e734_40',
  'sage-green': 'b10-eu-prod/sage-greenf895e46ac30543f8912998ac9d6c94e4.png?sfvrsn=a390a776_22',
  'light-white': 'b10/pearly_white-1dd158f9dced84bf7b3cc0a4c44bf4cd7.png?sfvrsn=19cdc4bd_37',
  'metallic-black': 'b10/metallic_black-15177d08df52f48dd85073a3c1332d23e.png?sfvrsn=9e58986e_37',
  'tundra-grey': 'b10/tundra_grey-160004b43ff9c45b2b7b8e468a4497d22.png?sfvrsn=7b9c0ed3_39',
  'galaxy-silver': 'b10/galaxy_silver-12540eb0a20a84769be907948d113ddea.png?sfvrsn=7ce8ac89_41',
  'dawn-purple': 'b10/purple-112d7aea0af8443029fb07d59d854234f.png?sfvrsn=c053eded_37',
};
const C10 = {
  'glazed-green': 'c10/glazed-greena78334a4dd2b401c986402375b06e497.png?sfvrsn=78a8742f_37',
};

const PHOTOS: Record<string, Record<string, string>> = {
  b05: {
    'lightning-yellow':
      'b05/b05_life_yellow_enhanced_-_side-1f055456262da4d6898127a51037f7853.png?sfvrsn=e88f0859_37',
    'starry-night-blue':
      'b05/starry_night__blue__left_side_view_-_life-117b4e78806fb45bfafc4f305b44029ab.png?sfvrsn=e24fa29c_39',
    'windy-grey':
      'b05/windy_grey_left_side_view_-_life-1739cb24f7a1f488a8e75eab8ad7bf450.png?sfvrsn=e383fa95_37',
    'metallic-black':
      'b05/metallic_black_left_side_view_-_life-16ff1e6482b6c4959957f1b469f9d8957.png?sfvrsn=5f9daf46_37',
    'galaxy-silver':
      'b05/galaxy_silver_left_side_view_-_life-19e816e28be8e43ff94c3f5a6ebf6f5aa.png?sfvrsn=d50f2d7d_37',
  },
  b03x: {
    'acorn-brown': 'b03x/acorn_brown-1db46614fd566410cae8e410dcd8d3621.png?sfvrsn=4f202062_39',
    'tundra-grey': 'b03x/tundra_grey-142488f6f6cb94316bab90043d00938e9.png?sfvrsn=2ef1cc90_37',
    'berry-blue': 'b03x/berry_blue-13d7a5fb2e029463bb85eac1a8fc26ec3.png?sfvrsn=7153194a_37',
    'seaweed-green': 'b03x/seaweed_green-1bda2eb8d966f4f27935e7c67c6cd68df.png?sfvrsn=57cda475_37',
    'galaxy-silver': 'b03x/galaxy_silver-1.png?sfvrsn=bfa21d88_38',
    'rime-beige': 'b03x/rime_beige-1345e4270d64d4b34a05757e6934af8c6.png?sfvrsn=b5130982_40',
  },
  b10: B10,
  'b10-reev': B10,
  c10: C10,
  'c10-reev': C10,
  t03: {
    'caribbean-blue':
      't03/carribean_blue_left_side_view-11d4da4ae1a6d47888341127cd8b56a4b.png?sfvrsn=1520e36d_51',
    'light-white': 't03/light_white_left_side_view-1.png?sfvrsn=86a6b7a8_41',
    'canopy-grey': 't03/canopy_grey_left_side_view-1.png?sfvrsn=9040bd30_43',
  },
};

/** Leapmotor's photo of this model in this paint, scaled by their own site; undefined if none. */
export function carPhoto(
  config: Pick<LmcConfig, 'vehicle_model' | 'car_color'>,
): string | undefined {
  const { vehicle_model: model, car_color: color } = config;
  const path = model && color ? PHOTOS[familyOf(model)]?.[color] : undefined;
  if (!path) return undefined;
  const file = encodeURIComponent(`${SITE}/images/default-source/${path}`);
  return `${SITE}/_next/image?url=${file}&w=750&q=90`;
}
