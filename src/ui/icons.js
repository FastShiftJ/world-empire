/** Line icons drawn for this game (24 × 24, stroke inherits text colour). */
const P = {
  research: '<path d="M9.5 3h5M10.5 3v6L5 18.5A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.5L13.5 9V3"/><path d="M7.6 15h8.8"/>',
  chip: '<path d="M7 7h10v10H7z"/><path d="M10 3v4M14 3v4M10 17v4M14 17v4M3 10h4M3 14h4M17 10h4M17 14h4"/>',
  trophy: '<path d="M7 4h10v5a5 5 0 0 1-10 0zM12 14v4M8 20h8"/><path d="M7 6H4c0 3 1 4.5 3.4 4.8M17 6h3c0 3-1 4.5-3.4 4.8"/>',
  star: '<path d="m12 3.5 2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17.1 6.700 20l1.1-6L3.4 9.800l6-.8z"/>', lock: '<path d="M6 11h12v9H6z"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  sound: '<path d="M4 9.5v5h3.5L12 18V6L7.5 9.5z"/><path d="M15 9.5c1.3 1.500 1.3 3.5 0 5M17.5 7c2.8 3 2.8 7 0 10"/>', calendar: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
  map: '<path d="M3 6.5 9 4l6 2.5L21 4v13.5L15 20l-6-2.5L3 20z"/><path d="M9 4v13.5M15 6.5V20"/>',
  dashboard: '<path d="M4 13a8 8 0 1 1 16 0"/><path d="m12 13 4-4"/><path d="M4 17h16"/>',
  economy: '<path d="M4 20V10M10 20V4M16 20v-8M21 20H3"/>',
  industry: '<path d="M3 20V9l5 3V9l5 3V6l3-2v16z"/><path d="M16 11h5v9H3"/>',
  energy: '<path d="M13 3 5 14h6l-1 7 8-11h-6z"/>',
  population: '<circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.6 2.7-6 6-6s6 2.4 6 6"/><path d="M15.5 5.2a3.2 3.2 0 0 1 0 5.6M17.5 14.6c2.1.8 3.5 2.8 3.5 5.4"/>',
  infrastructure: '<path d="M3 17h18M5 17V9M19 17V9M3 9c4 0 6-4 9-4s5 4 9 4"/><path d="M9 17V8M15 17V8"/>',
  diplomacy: '<path d="m3 11 4-5 5 2 5-2 4 5-7 7-2-1-2 2z"/><path d="m12 8-3 4 2 1 3-2 4 4"/>',
  military: '<path d="M12 3 5 6v5c0 4.6 2.9 8 7 10 4.1-2 7-5.4 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
  statistics: '<path d="M3 18 9 11l4 4 8-9"/><path d="M16 6h5v5"/>',
  reports: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>',
  menu: '<path d="M4 7h16M4 12h16M4 17h16"/>', close: '<path d="m6 6 12 12M18 6 6 18"/>', next: '<path d="m6 5 7 7-7 7M13 5l7 7-7 7"/>', play: '<path d="M7 5v14l11-7z"/>', pause: '<path d="M8 5v14M16 5v14"/>',
  save: '<path d="M5 4h11l3 3v13H5z"/><path d="M8 4v5h7V4M8 20v-6h8v6"/>', search: '<circle cx="11" cy="11" r="6"/><path d="m16 16 4.5 4.5"/>', plus: '<path d="M12 5v14M5 12h14"/>', minus: '<path d="M5 12h14"/>', home: '<path d="m4 11 8-7 8 7v9h-5v-6H9v6H4z"/>',
  alert: '<path d="M12 4 2.8 20h18.4z"/><path d="M12 10v4M12 17v.5"/>', bell: '<path d="M6 16V11a6 6 0 1 1 12 0v5l2 2H4z"/><path d="M10 21h4"/>', crane: '<path d="M6 21V4h11l3 4H6M4 21h6M16 8v5M14 13h4v3h-4z"/>', globe: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/>',
  check: '<path d="m5 12 5 5 9-10"/>', clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>', envoy: '<path d="M4 6h16v12H4z"/><path d="m4 7 8 6 8-6"/>', target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4"/><path d="M12 12h.01"/>', up: '<path d="m6 15 6-6 6 6"/>', down: '<path d="m6 9 6 6 6-6"/>', layers: '<path d="m12 4 9 5-9 5-9-5z"/><path d="m3 14 9 5 9-5"/>', table: '<path d="M4 5h16v14H4zM4 10h16M10 5v14"/>', war: '<path d="m4 4 12 12M20 4 8 16M5 15l4 4M19 15l-4 4"/>', eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.8"/>',
};
export const icon = (n, s = 20) => `<svg class="ic" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[n] || P.globe}</svg>`;
