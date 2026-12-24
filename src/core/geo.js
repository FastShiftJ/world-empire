/** Static geography: distances, adjacency and coast access. */
import { MAP } from '../data/mapdata.js';
import { COUNTRIES } from '../data/countries.js';
export const IDS = COUNTRIES.map((c) => c.id);
export const DEF = Object.fromEntries(COUNTRIES.map((c) => [c.id, c]));
export const INDEX = Object.fromEntries(IDS.map((id, i) => [id, i]));
export const LANDLOCKED = new Set('BOL PRY LUX CHE AUT CZE SVK HUN SRB XKX MKD MDA BLR ARM KAZ UZB TKM KGZ TJK AFG NPL BTN MNG LAO MLI NER TCD BFA CAF ETH UGA RWA BDI SSD ZMB MWI ZWE BWA LSO SWZ'.split(' '));
const N = IDS.length;
const KM = new Float32Array(N * N);
const rad = Math.PI / 180;
for (let i = 0; i < N; i++) for (let j = 0; j < i; j++) {
  const a = MAP.shapes[IDS[i]], b = MAP.shapes[IDS[j]];
  const h = Math.sin(((a.lat - b.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((a.lon - b.lon) * rad) / 2) ** 2;
  KM[i * N + j] = KM[j * N + i] = 12742 * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const dist = (a, b) => KM[INDEX[a] * N + INDEX[b]];
export const borders = (a, b) => (MAP.neighbours[a] || []).includes(b);
export const neighboursOf = (a) => MAP.neighbours[a] || [];
