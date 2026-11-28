// The five block kinds the player can mine and place. Everything in this game is
// original: no borrowed names, textures or assets.
export const AIR = 0;
export const TURF = 1;
export const SLATE = 2;
export const EMBER = 3;
export const PRISM = 4;
export const CLOUD = 5;

// `top`, `side` and `bottom` name tiles in the procedural atlas (textures.js).
export const BLOCKS = {
  [TURF]: { name: 'Turf', top: 0, side: 1, bottom: 1, swatch: '#79d95f' },
  [SLATE]: { name: 'Slate', top: 2, side: 2, bottom: 2, swatch: '#93a7ba' },
  [EMBER]: { name: 'Emberwood', top: 3, side: 3, bottom: 3, swatch: '#c98450' },
  [PRISM]: { name: 'Prism', top: 4, side: 4, bottom: 4, swatch: '#8aeaf6' },
  [CLOUD]: { name: 'Cloudstone', top: 5, side: 5, bottom: 5, swatch: '#f4ebdf' },
};

export const HOTBAR = [TURF, SLATE, EMBER, PRISM, CLOUD];

export function isSolid(id) {
  return id !== AIR;
}
