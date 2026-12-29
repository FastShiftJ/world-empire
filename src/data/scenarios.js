/**
 * Short campaigns with their own goals, and the rules of the weekly challenge.
 * goals: [kind, target, options]. Kinds are defined in sim/score.js. `rel: true` = the target is relative to the starting value.
 * show: the resulting targets, for the menu (test/content.mjs checks that they match).
 * start: effects applied before the first quarter, in the event language (sim/effects.js). limit = number of quarters.
 */
export const SCENARIOS = {
  mediator: { name: 'The mediator', country: 'CHE', year: 2025, difficulty: 'easy', limit: 16, level: 1, icon: 'diplomacy',
    text: 'The great powers barely talk to each other. A small, rich country offers its table.', tip: 'Envoys are your most valuable resource. Spend all of them every quarter and open with countries that already like you.',
    show: [15, 45, 66], goals: [['partners', 15, { rel: true }], ['friends', 45, { who: ['USA', 'CHN'] }], ['approval', 66]] },
  transition: { name: 'Energy transition', country: 'DEU', year: 2025, difficulty: 'normal', limit: 24, level: 1, icon: 'energy',
    text: 'Parliament has set a deadline: clean power within six years, without rationing and without a revolt over the bills.', tip: 'Wind and solar need batteries and a strong grid, or part of the power is wasted. Research helps.',
    show: [90, 90, 58], goals: [['clean', 90], ['price', 90], ['approval', 58]] },
  rise: { name: 'Rise of a nation', country: 'KEN', year: 2025, difficulty: 'normal', limit: 32, level: 2, icon: 'infrastructure',
    text: 'Half of your citizens are under twenty. They need schools, power and above all work.', tip: 'Private investors build what your budget cannot. Confidence decides whether they come.',
    show: [60, 55, 24], goals: [['realgdp', 60], ['infra', 16, { rel: true }], ['jobs', 24]] },
  debt: { name: 'The debt trap', country: 'GRC', year: 2010, difficulty: 'normal', limit: 28, level: 2, icon: 'economy',
    text: 'Lenders are losing patience and unemployment is climbing. Seven years to bring the country back from the brink.', tip: 'Cutting everything at once shrinks the economy and makes the debt heavier. Growth pays debt as well.',
    start: { growth: [-2.5, 5], unemp: [2.5, 10], conf: [-9, 10], approval: -4, jobs: -2 },
    show: [94.4, 0, 9.4], goals: [['debt', 0.84, { mul: true }], ['balance', 0], ['unemp', 0.8, { mul: true }]] },
  race: { name: 'Race for knowledge', country: 'KOR', year: 2025, difficulty: 'normal', limit: 28, level: 2, icon: 'research',
    text: 'Whoever leads in research writes the rules of the next century. Your country is small but its laboratories are not.', tip: 'Money for research, good schools and partners abroad all add points. Discoveries made elsewhere become cheaper.',
    show: [9, 5, 6], goals: [['techs', 9], ['firsts', 5], ['debtcap', 6]] },
  storm: { name: 'Storm warning', country: 'SWE', year: 2025, difficulty: 'brutal', limit: 24, level: 3, icon: 'war',
    text: 'The world is arming and one crisis follows the next. Make your country so well protected that nobody tries.', tip: 'Allies deter more cheaply than tanks. Keep an eye on the budget: a bankrupt state defends nothing.',
    show: [90, 0, 4], goals: [['strength', 90], ['peace', 0], ['debtcap', 4]] },
};

/** Special rules of the week: one that helps and one or two that hurt. */
export const RULES = {
  talent: { good: true, name: 'Bright minds', text: 'Laboratories work faster.', perk: { science: 40 } },
  tailwind: { good: true, name: 'Tailwind', text: 'Companies are optimistic.', perk: { growth: 0.4, conf: 4 } },
  goodwill: { good: true, name: 'Open doors', text: 'Other governments are ready to talk.', perk: { treaty: 5, envoys: 1 } },
  cranes: { good: true, name: 'Busy cranes', text: 'Building sites finish early.', perk: { buildTime: -25 } },
  squeeze: { name: 'Credit squeeze', text: 'Lenders demand more interest.', perk: { yield: 2.5 } },
  redtape: { name: 'Red tape', text: 'Every permit takes longer and costs more.', perk: { buildTime: 25, buildCost: 10 } },
  impatient: { name: 'Impatient voters', text: 'Citizens want results at once.', perk: { approval: -4 } },
  tension: { name: 'Restless provinces', text: 'Tensions simmer at home.', perk: { stability: -7 } },
  tariffs: { name: 'Trade walls', text: 'Exports run into new barriers.', perk: { trade: -7 } },
  oilshock: { name: 'Oil shock', text: 'Fuel has nearly doubled in price.', fuel: 1.85 },
  quiet: { name: 'Shrunken embassies', text: 'You have one envoy less.', perk: { envoys: -1 } },
};
/** Countries and goals the weekly challenge draws from. */
export const WEEKLY = {
  limit: 12,
  countries: 'DEU FRA ESP ITA POL NLD SWE GRC PRT ROU TUR EGY MAR KEN NGA GHA ETH ZAF IND IDN VNM THA PHL MYS JPN KOR AUS NZL CAN MEX BRA ARG CHL COL PER KAZ UZB SAU ARE BGD'.split(' '),
  goals: [['realgdp', 0], ['approval', 7, { rel: true, max: 62 }], ['infra', 4, { rel: true }], ['techs', 4], ['partners', 8, { rel: true }], ['strength', 40], ['clean', 12, { rel: true, max: 95 }], ['unemp', 0.88, { mul: true }], ['stability', 4, { rel: true, max: 88 }], ['balance', 2.8, { rel: true, max: 0 }]],
};
