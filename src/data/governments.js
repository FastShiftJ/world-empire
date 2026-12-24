/** Government systems, difficulty levels, AI personalities. All numbers are read by the simulation. */
export const GOVERNMENTS = {
  parliamentary: { name: 'Parliamentary democracy', elections: 16, approval: 2, stability: 4, conf: 4, taxTol: 2, warVote: true, secMult: 0.9, reform: 1, text: 'Stable and trusted by investors. Elections every four years; parliament must approve offensive war.' },
  presidential: { name: 'Presidential republic', elections: 16, approval: 0, stability: 2, conf: 2, taxTol: 0, warVote: true, secMult: 1, reform: 1, text: 'Balanced executive power. Elections every four years; congress votes on offensive war.' },
  constitutional: { name: 'Constitutional monarchy', elections: 16, approval: 3, stability: 6, conf: 3, taxTol: 1, warVote: true, secMult: 0.9, reform: 0.9, text: 'High institutional stability under an elected government. War requires a parliamentary vote.' },
  oneparty: { name: 'One-party state', elections: 0, approval: -3, stability: 4, conf: -4, taxTol: 3, warVote: false, secMult: 1.25, reform: 1.25, text: 'No elections and fast project delivery, but democracies are wary and discontent builds out of sight.' },
  absolute: { name: 'Absolute monarchy', elections: 0, approval: -1, stability: 5, conf: 0, taxTol: -3, warVote: false, secMult: 1.1, reform: 1.1, text: 'Decrees take effect quickly. Citizens expect low taxes and generous services in return.' },
  junta: { name: 'Military government', elections: 0, approval: -8, stability: -6, conf: -10, taxTol: 0, warVote: false, secMult: 1.35, reform: 1, text: 'Strong security forces and cheap mobilisation. Low legitimacy, poor credit and a standing risk of revolt.' },
};
export const DEMOCRACIES = new Set(['parliamentary', 'presidential', 'constitutional']);

export const DIFFICULTIES = {
  easy: { name: 'Statesman', approval: 5, growth: 0.35, yield: -0.4, ai: 0.5, events: 0.8, text: 'Forgiving voters and lenders. Rivals rarely escalate.' },
  normal: { name: 'Realist', approval: 2, growth: 0.15, yield: 0, ai: 1, events: 1, text: 'The intended balance. Mistakes cost years, not the game.' },
  hard: { name: 'Hardliner', approval: -4, growth: -0.25, yield: 0.6, ai: 1.5, events: 1.2, text: 'Impatient voters, expensive credit, opportunistic neighbours.' },
  brutal: { name: 'Crisis era', approval: -8, growth: -0.5, yield: 1.2, ai: 2.2, events: 1.5, text: 'A fragmenting world. More shocks and far more aggressive rivals.' },
};
export const START_YEARS = { 2000: 'Turn of the millennium', 2010: 'After the financial crisis', 2020: 'A new decade', 2025: 'Present-day baseline', 2035: 'Projected near future' };
export const SPEEDS = {
  manual: { name: 'Manual', ms: 0, text: 'Rounds advance only when you press Next round.' },
  slow: { name: 'Deliberate', ms: 14000, text: 'A new quarter every 14 seconds while auto-play runs.' },
  normal: { name: 'Standard', ms: 7000, text: 'A new quarter every 7 seconds while auto-play runs.' },
  fast: { name: 'Fast', ms: 3000, text: 'A new quarter every 3 seconds while auto-play runs.' },
};
/** Weights an AI government gives to each kind of deal, and how it spends. */
export const PERSONAS = {
  hegemon: { name: 'Hegemon', trade: 4, alliance: 2, military: 6, union: -14, loan: 6, aggress: 1.2, mil: 1.12, infra: 1, text: 'Seeks influence and expects others to follow.' },
  militarist: { name: 'Militarist', trade: 0, alliance: 6, military: 10, union: -8, loan: -4, aggress: 1.6, mil: 1.25, infra: 0.8, text: 'Security first. Respects strength and exploits weakness.' },
  trader: { name: 'Mercantile', trade: 12, alliance: -4, military: -4, union: 6, loan: 5, aggress: 0.15, mil: 0.9, infra: 1.15, text: 'Opens markets and avoids entanglements.' },
  diplomat: { name: 'Multilateralist', trade: 8, alliance: 6, military: 0, union: 8, loan: 4, aggress: 0.1, mil: 0.95, infra: 1.05, text: 'Values agreements and punishes those who break them.' },
  isolationist: { name: 'Isolationist', trade: -8, alliance: -14, military: -8, union: -20, loan: -8, aggress: 0.5, mil: 1.05, infra: 0.9, text: 'Distrusts foreign commitments of every kind.' },
  industrialist: { name: 'Industrialist', trade: 9, alliance: 0, military: 0, union: 2, loan: 2, aggress: 0.3, mil: 1, infra: 1.25, text: 'Builds capacity first and exports the surplus.' },
  survivor: { name: 'Pragmatist', trade: 7, alliance: 9, military: 6, union: 7, loan: -2, aggress: 0.25, mil: 1, infra: 1, text: 'Looks for protectors, credit and breathing space.' },
};
export const GOALS = {
  growth: 'Grow the economy', lead: 'Lead its region', contain: 'Contain a rival', energy: 'Reach energy independence',
  markets: 'Open new export markets', security: 'Find security partners', debt: 'Repair public finances', prestige: 'Raise global standing',
};
