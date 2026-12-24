// The engine's extensions, in the order they are told and printed. The core assembles the table of entry points
// and the registry of abilities from what each of them declares.
import pictures from './pictures/index.js';
import facts from './facts/index.js';
import places from './places/index.js';
import pages from './pages/index.js';
import maps from './maps/index.js';
import transit from './transit/index.js';
import weather from './weather/index.js';
import data from './data/index.js';
import looks from './looks/index.js';
import builders from './builders/index.js';
import writers from './writers/index.js';
import live from './live/index.js';
// A function, not a list: the extensions may still be loading when this module is.
export const catalogue=()=>[pictures,facts,places,pages,maps,transit,weather,data,looks,builders,writers,live];
