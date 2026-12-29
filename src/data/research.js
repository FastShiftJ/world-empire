/**
 * Research tree. Six fields with four levels; on level 3 a country commits to one of two directions.
 * `perk` = lasting modifiers, read by the simulation through sim/perks.js. `fx` = one-time effects in the event language.
 * `opens` = projects that can be built afterwards (see `tech` in data/projects.js).
 */
export const LEVEL_COST = [0, 40, 60, 90, 130];
export const FIELDS = {
  industry: { name: 'Industry and economy', icon: 'industry' },
  energy: { name: 'Energy and climate', icon: 'energy' },
  digital: { name: 'Digital technology', icon: 'chip' },
  people: { name: 'Health and education', icon: 'population' },
  security: { name: 'Security', icon: 'military' },
  state: { name: 'State and diplomacy', icon: 'diplomacy' },
};
export const TECHS = {
  automation: { f: 'industry', l: 1, name: 'Factory automation', text: 'Robots take over dull and dangerous work.', perk: { growth: 0.12, unemp: 0.15 } },
  modular: { f: 'industry', l: 2, name: 'Modular construction', text: 'Bridges, schools and flats arrive in finished parts.', perk: { buildTime: -15, buildCost: -5 } },
  materials: { f: 'industry', l: 3, alt: 'circular', name: 'Advanced materials', text: 'Lighter, stronger and made for export.', perk: { growth: 0.2, trade: 3 } },
  circular: { f: 'industry', l: 3, alt: 'materials', name: 'Circular economy', text: 'Waste becomes raw material and upkeep gets cheaper.', perk: { maint: -14, approval: 1.5, infl: -0.2 } },
  autonomous: { f: 'industry', l: 4, name: 'Autonomous industry', text: 'Factories that plan, build and repair themselves.', perk: { growth: 0.35, conf: 5 }, opens: ['megafactory'] },

  smartgrid: { f: 'energy', l: 1, name: 'Smart power grid', text: 'Demand follows the wind and the sun.', perk: { grid: 8 }, fx: { infra: { power: 3 } } },
  renewables: { f: 'energy', l: 2, name: 'High-yield wind and solar', text: 'Taller turbines and tandem solar cells.', perk: { green: 14 } },
  hydrogen: { f: 'energy', l: 3, alt: 'reactors', name: 'Green hydrogen', text: 'Summer sun stored for the winter.', perk: { grid: 22, fuel: -12 } },
  reactors: { f: 'energy', l: 3, alt: 'hydrogen', name: 'Small modular reactors', text: 'Nuclear plants from the production line.', perk: { nuclearCost: -30, approval: -1 } },
  fusion: { f: 'energy', l: 4, name: 'Fusion power', text: 'The power of the stars, connected to the grid.', perk: { conf: 4 }, opens: ['fusion'] },

  egov: { f: 'digital', l: 1, name: 'Digital administration', text: 'Forms fill themselves in and tax gaps close.', perk: { tax: 2 } },
  networks: { f: 'digital', l: 2, name: 'Fibre and satellite network', text: 'Fast connections in every village.', perk: { growth: 0.12, conf: 3 }, fx: { tech: 2 } },
  ai: { f: 'digital', l: 3, alt: 'privacy', name: 'Artificial intelligence', text: 'Productivity jumps. Some jobs will not come back.', perk: { growth: 0.35, unemp: 0.5, science: 10 } },
  privacy: { f: 'digital', l: 3, alt: 'ai', name: 'Trusted digital services', text: 'Strict data rules that citizens and firms rely on.', perk: { approval: 2, stability: 3, conf: 4 } },
  quantum: { f: 'digital', l: 4, name: 'Quantum computing', text: 'Codes break, molecules are designed on screen.', perk: { science: 20, growth: 0.15, agents: 1 }, fx: { intel: 8 } },

  prevention: { f: 'people', l: 1, name: 'Preventive medicine', text: 'Treat people before they fall ill.', perk: { death: -0.3 }, fx: { health: 3 } },
  elearning: { f: 'people', l: 2, name: 'Learning for life', text: 'Retraining at any age, in any town.', perk: { unemp: -0.4 }, fx: { edu: 3 } },
  biotech: { f: 'people', l: 3, alt: 'care', name: 'Biotechnology', text: 'Tailor-made drugs and a new export industry.', perk: { growth: 0.18, death: -0.3 }, fx: { health: 3, tech: 2 } },
  care: { f: 'people', l: 3, alt: 'biotech', name: 'Modern welfare state', text: 'Childcare and nursing without waiting lists.', perk: { approval: 2.5, unemp: -0.4 }, fx: { housing: 2 } },
  longevity: { f: 'people', l: 4, name: 'Healthy ageing', text: 'Ten more good years for everyone.', perk: { death: -0.8, growth: 0.15, approval: 2 } },

  cyberdef: { f: 'security', l: 1, name: 'Cyber defence', text: 'Ministries and power plants stop being easy targets.', perk: { stability: 2 }, fx: { intel: 6 } },
  drones: { f: 'security', l: 2, name: 'Drone systems', text: 'Cheap eyes and wings for every unit.', perk: { attack: 6, defend: 6 } },
  shield: { f: 'security', l: 3, alt: 'precision', name: 'Missile shield', text: 'Protection for cities and troops at home.', perk: { defend: 16 }, fx: { def: 10 } },
  precision: { f: 'security', l: 3, alt: 'shield', name: 'Precision weapons', text: 'Fewer shots, greater reach.', perk: { attack: 14, milCost: -4 } },
  space: { f: 'security', l: 4, name: 'Space programme', text: 'Satellites, rockets and a flag in orbit.', perk: { science: 10, attack: 4, defend: 4 }, fx: { intel: 8, approval: 3 }, opens: ['spaceport'] },

  training: { f: 'state', l: 1, name: 'Diplomatic academy', text: 'Better prepared envoys get better answers.', perk: { treaty: 3 } },
  standards: { f: 'state', l: 2, name: 'Common trade standards', text: 'One label, accepted everywhere.', perk: { trade: 5 } },
  soft: { f: 'state', l: 3, alt: 'finance', name: 'Cultural diplomacy', text: 'Films, scholarships and football open doors.', perk: { envoys: 1, treaty: 3 }, fx: { rel: { all: 2 } } },
  finance: { f: 'state', l: 3, alt: 'soft', name: 'Global financial centre', text: 'Capital from the whole world, at better rates.', perk: { yield: -0.4, conf: 6 } },
  summit: { f: 'state', l: 4, name: 'World forum', text: 'The big questions are now discussed at your table.', perk: { envoys: 1, treaty: 5 }, fx: { rel: { all: 3 } } },
};
/** What each lasting modifier does, for the interface. good: 1 = higher is better, -1 = lower is better. */
export const PERKS = {
  growth: { name: 'Growth', unit: 'pt', d: 2, good: 1, cat: 'eco' },
  unemp: { name: 'Structural unemployment', unit: 'pt', d: 1, good: -1, cat: 'emp' },
  infl: { name: 'Inflation', unit: 'pt', d: 1, good: -1, cat: 'eco' },
  trade: { name: 'Trade volume', unit: '%', d: 0, good: 1, cat: 'eco' },
  conf: { name: 'Investor confidence', unit: '', d: 0, good: 1, cat: 'eco' },
  tax: { name: 'Tax collection', unit: '%', d: 0, good: 1, cat: 'fin' },
  maint: { name: 'Maintenance costs', unit: '%', d: 0, good: -1, cat: 'fin' },
  milCost: { name: 'Cost of the armed forces', unit: '%', d: 0, good: -1, cat: 'fin' },
  yield: { name: 'Interest on new bonds', unit: 'pt', d: 1, good: -1, cat: 'fin' },
  buildTime: { name: 'Construction time', unit: '%', d: 0, good: -1, cat: 'dev' },
  buildCost: { name: 'Construction costs', unit: '%', d: 0, good: -1, cat: 'dev' },
  approval: { name: 'Approval', unit: '', d: 1, good: 1, cat: 'pop' },
  stability: { name: 'Stability', unit: '', d: 0, good: 1, cat: 'sec' },
  death: { name: 'Mortality', unit: ' per 1,000', d: 1, good: -1, cat: 'pop' },
  green: { name: 'Output of wind and solar', unit: '%', d: 0, good: 1, cat: 'dev' },
  grid: { name: 'Wind and solar the grid can take', unit: '%', d: 0, good: 1, cat: 'dev' },
  fuel: { name: 'Fuel use of power stations', unit: '%', d: 0, good: -1, cat: 'dev' },
  nuclearCost: { name: 'Cost of nuclear plants', unit: '%', d: 0, good: -1, cat: 'dev' },
  science: { name: 'Research points', unit: '%', d: 0, good: 1, cat: 'dev' },
  attack: { name: 'Strength abroad', unit: '%', d: 0, good: 1, cat: 'sec' },
  defend: { name: 'Strength at home', unit: '%', d: 0, good: 1, cat: 'sec' },
  treaty: { name: 'Readiness of others to sign', unit: '', d: 0, good: 1, cat: 'dip' },
  envoys: { name: 'Envoys per quarter', unit: '', d: 0, good: 1, cat: 'dip' },
  agents: { name: 'Covert teams per quarter', unit: '', d: 0, good: 1, cat: 'sec' },
};
/** A style of government chosen before the campaign: one strength, one weakness. Unlocked through achievements. */
export const DOCTRINES = {
  none: { name: 'No doctrine', need: 0, text: 'The standard game without advantages or drawbacks.', perk: {} },
  science: { name: 'Research nation', need: 3, text: 'Universities first, the army last.', perk: { science: 25, attack: -10, defend: -5 } },
  trade: { name: 'Trading house', need: 7, text: 'Open markets bring wealth and some unrest.', perk: { trade: 8, treaty: 2, stability: -4 } },
  builder: { name: 'Master builders', need: 12, text: 'Cranes everywhere, bureaucrats nowhere.', perk: { buildTime: -20, buildCost: -8, tax: -3 } },
  fortress: { name: 'Fortress state', need: 17, text: 'Nobody attacks lightly. Investors prefer to look elsewhere.', perk: { defend: 25, stability: 5, conf: -7, treaty: -3 } },
};
