/**
 * Everything that can be built. `cost` is % of annual GDP for a standard-size project unless `gw` is set
 * (energy: cost per GW). `q` = construction quarters, `jobs` = permanent jobs as % of workforce,
 * `build` = construction jobs as % of workforce. `fx` uses the same effect language as events and is
 * applied only on completion.
 */
export const INFRA = {
  road: { name: 'Roads', w: 0.18, text: 'Moves goods and commuters. Lifts productivity and trade.' },
  rail: { name: 'Railways', w: 0.14, text: 'Bulk freight and regional mobility.' },
  airport: { name: 'Airports', w: 0.09, text: 'Business links, tourism and air lift.' },
  port: { name: 'Ports', w: 0.13, text: 'Export capacity and naval logistics.' },
  hospital: { name: 'Hospitals', w: 0.1, text: 'Raises health, lowers mortality and crisis losses.' },
  school: { name: 'Schools', w: 0.12, text: 'Raises education and later productivity.' },
  power: { name: 'Power grid', w: 0.13, text: 'Transmission capacity. Limits outages and imports.' },
  industry: { name: 'Industrial zones', w: 0.11, text: 'Serviced land that attracts private factories.' },
};

export const SIZES = { s: { name: 'Pilot', m: 0.45, t: 0.75 }, m: { name: 'Standard', m: 1, t: 1 }, l: { name: 'National', m: 2.1, t: 1.45 } };
export const FUNDING = {
  public: { name: 'Public budget', state: 1, text: 'The treasury pays the full cost in quarterly instalments.' },
  ppp: { name: 'Public–private', state: 0.45, text: 'Private partners fund 55%. The state pays them an availability fee for ten years after opening.' },
  private: { name: 'Private capital', state: 0.08, text: 'Investors fund 92% and keep the returns. The state pays only permits and grid links. Needs investor confidence.' },
};

export const PROJECTS = {
  road: { group: 'infra', name: 'Motorway programme', cost: 0.7, q: 7, jobs: 0.02, build: 0.18, fund: ['public', 'ppp'], fx: { infra: { road: 6 } } },
  rail: { group: 'infra', name: 'Rail corridor', cost: 0.85, q: 10, jobs: 0.03, build: 0.18, fund: ['public', 'ppp'], fx: { infra: { rail: 6 } } },
  airport: { group: 'infra', name: 'Airport expansion', cost: 0.4, q: 7, jobs: 0.03, build: 0.09, fund: ['public', 'ppp', 'private'], fx: { infra: { airport: 7 } } },
  port: { group: 'infra', name: 'Deep-water port', cost: 0.5, q: 8, jobs: 0.03, build: 0.1, fund: ['public', 'ppp', 'private'], coast: true, fx: { infra: { port: 7 } } },
  hospital: { group: 'infra', name: 'Hospital network', cost: 0.45, q: 6, jobs: 0.06, build: 0.1, fund: ['public', 'ppp'], fx: { infra: { hospital: 6 }, health: 2, approval: 1 } },
  school: { group: 'infra', name: 'School building programme', cost: 0.4, q: 5, jobs: 0.06, build: 0.1, fund: ['public', 'ppp'], fx: { infra: { school: 6 }, edu: 1.5, approval: 1 } },
  power: { group: 'infra', name: 'Grid modernisation', cost: 0.5, q: 6, jobs: 0.02, build: 0.1, fund: ['public', 'ppp', 'private'], fx: { infra: { power: 7 } } },
  housing: { group: 'infra', name: 'Public housing programme', cost: 0.6, q: 6, jobs: 0.01, build: 0.2, fund: ['public', 'ppp'], fx: { housing: 5, approval: 1.5 } },

  zone: { group: 'industry', name: 'Industrial zone', cost: 0.45, q: 6, jobs: 0.12, build: 0.1, fund: ['public', 'ppp', 'private'], fx: { infra: { industry: 8 }, growth: [0.2, 6] }, text: 'Serviced land, substations and road access for manufacturers.' },
  factory: { group: 'industry', name: 'Factory complex', cost: 0.55, q: 6, jobs: 0.22, build: 0.1, fund: ['public', 'ppp', 'private'], fx: { growth: [0.35, 5], infra: { industry: 2 } }, text: 'Manufacturing capacity for export and domestic supply chains.' },
  logistics: { group: 'industry', name: 'Logistics centre', cost: 0.3, q: 4, jobs: 0.1, build: 0.07, fund: ['public', 'ppp', 'private'], fx: { growth: [0.18, 5], infra: { road: 1.5, rail: 1.5, port: 1.5 } }, text: 'Freight villages linking ports, railways and motorways.' },
  techpark: { group: 'industry', name: 'Technology park', cost: 0.4, q: 7, jobs: 0.07, build: 0.06, fund: ['public', 'ppp', 'private'], fx: { tech: 4, growth: [0.15, 8] }, text: 'Research campuses, chip design and start-up space.' },
  smbfund: { group: 'industry', name: 'Small-business credit fund', cost: 0.25, q: 2, jobs: 0.16, build: 0, fund: ['public'], fx: { growth: [0.15, 4], approval: 1, conf: [2, 8] }, text: 'Guaranteed loans for firms with fewer than 50 employees.' },
  megafactory: { group: 'industry', name: 'Autonomous factory park', cost: 0.9, q: 8, jobs: 0.1, build: 0.12, fund: ['public', 'ppp', 'private'], tech: 'autonomous', fx: { growth: [0.7, 8], infra: { industry: 6 }, tech: 2 }, text: 'Production around the clock, run by a small team.' },
  research: { group: 'industry', name: 'National research programme', cost: 0.35, q: 8, jobs: 0.03, build: 0.01, fund: ['public', 'ppp'], fx: { tech: 5 }, text: 'Multi-year grants in strategic technologies.' },

  solar: { group: 'energy', name: 'Solar farms', gw: 0.85, share: 5, q: 3, jobs: 0.02, build: 0.06, fund: ['public', 'ppp', 'private'] },
  wind: { group: 'energy', name: 'Wind farms', gw: 1.45, share: 5, q: 5, jobs: 0.02, build: 0.06, fund: ['public', 'ppp', 'private'] },
  hydro: { group: 'energy', name: 'Hydroelectric dam', gw: 2.6, share: 5, q: 14, jobs: 0.01, build: 0.08, fund: ['public', 'ppp'], fx: { approval: -1 } },
  nuclear: { group: 'energy', name: 'Nuclear plant', gw: 6.5, share: 8, q: 22, jobs: 0.03, build: 0.08, fund: ['public', 'ppp'], fx: { tech: 1 } },
  fossil: { group: 'energy', name: 'Gas power station', gw: 1.1, share: 6, q: 7, jobs: 0.02, build: 0.04, fund: ['public', 'ppp', 'private'] },
  fusion: { group: 'energy', name: 'Fusion power plant', gw: 7.5, share: 10, q: 14, jobs: 0.03, build: 0.09, fund: ['public', 'ppp'], tech: 'fusion', fx: { tech: 2, approval: 1 }, text: 'Clean power around the clock, without fuel imports.' },
  battery: { group: 'energy', name: 'Battery storage', gwh: 0.24, share: 4, q: 3, jobs: 0.01, build: 0.03, fund: ['public', 'ppp', 'private'] },

  armour: { group: 'military', name: 'Armoured brigade modernisation', cost: 0.3, q: 6, jobs: 0.02, build: 0.01, fund: ['public'], fx: { mil: { army: { e: 6 } } } },
  fighters: { group: 'military', name: 'Combat aircraft procurement', cost: 0.4, q: 8, jobs: 0.02, build: 0.01, fund: ['public'], fx: { mil: { air: { e: 7 } } } },
  frigates: { group: 'military', name: 'Frigate and submarine programme', cost: 0.45, q: 10, jobs: 0.02, build: 0.02, fund: ['public'], coast: true, fx: { mil: { navy: { e: 7 } } } },
  training: { group: 'military', name: 'Joint training centre', cost: 0.12, q: 4, jobs: 0.01, build: 0.02, fund: ['public'], fx: { mil: { army: { t: 5 }, navy: { t: 5 }, air: { t: 5 } } } },
  fortify: { group: 'military', name: 'Border defences and air defence', cost: 0.3, q: 6, jobs: 0.01, build: 0.05, fund: ['public'], fx: { def: 8 } },
  spaceport: { group: 'military', name: 'Spaceport', cost: 0.8, q: 10, jobs: 0.04, build: 0.08, fund: ['public', 'ppp'], tech: 'space', once: true, fx: { tech: 6, intel: 10, approval: 4, conf: [6, 12], rel: { all: 3 } }, text: 'Launches for science, communication and defence. A landmark that can be built only once.' },
  cyber: { group: 'military', name: 'Intelligence and cyber command', cost: 0.15, q: 5, jobs: 0.01, build: 0.01, fund: ['public'], fx: { intel: 7 } },
};
