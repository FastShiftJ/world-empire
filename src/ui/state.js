/** Interface state shared by all screens. Game state lives in S.W and is changed only by the simulation modules. */
import { loadSettings } from '../core/save.js';
export const S = {
  W: null, screen: 'menu', view: 'map', sel: null, map: null, mode: 'political', layers: { trade: true, alliances: false, conflicts: true, names: true },
  settings: loadSettings(), auto: false, tab: {}, q: '', drawer: false, dirty: false,
  build: { infra: {}, industry: {}, energy: {}, military: {} }, reportAt: null, chartSpan: 40, tools: false,
};
export const me = () => S.W.c[S.W.player];
