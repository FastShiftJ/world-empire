/**
 * The only module allowed to change a treasury. Every movement of public money has a category and a label,
 * so opening balance + Σ entries = closing balance always holds (checked by tests and each round).
 * Private capital is tracked separately in recordPrivate() and never touches the treasury.
 */
export const CATS = {
  tax: 'Taxation', resource: 'Resource royalties', customs: 'Customs duties', energy: 'Energy trade', services: 'Public services',
  defence: 'Defence', maintenance: 'Infrastructure maintenance', interest: 'Interest', debt: 'Borrowing & repayment',
  projects: 'Public projects', events: 'Decisions & events', diplomacy: 'Foreign affairs', war: 'War costs', reserves: 'Reserve transfers',
};
/** Categories that finance the state but are neither revenue nor spending. */
export const FINANCING = new Set(['debt', 'reserves']);

export function post(W, c, cat, label, amount) {
  if (!Number.isFinite(amount) || amount === 0) return;
  c.treasury += amount;
  if (!FINANCING.has(cat)) { if (amount > 0) c.fl.rev += amount; else c.fl.exp -= amount; }
  if (c.id === W.player) {
    const same = W.ledger.find((e) => e.cat === cat && e.label === label && Math.sign(e.amt) === Math.sign(amount));
    if (same) same.amt += amount; else W.ledger.push({ cat, label, amt: amount });
  }
}
export function recordPrivate(W, c, label, amount) {
  c.privStock += amount;
  if (c.id === W.player) {
    const same = W.privLedger.find((e) => e.label === label);
    if (same) same.amt += amount; else W.privLedger.push({ label, amt: amount });
  }
}
export const debtOf = (W, c) => c.bonds + W.loans.reduce((s, l) => s + (l.to === c.id ? l.left : 0), 0);
export const debtPct = (W, c) => (debtOf(W, c) / c.gdp) * 100;

/** Sell government bonds: cash comes in and debt rises by exactly the same amount. */
export function issueBonds(W, c, amount, yieldPct, label = 'Government bonds issued') {
  c.rate = (c.rate * c.bonds + yieldPct * amount) / (c.bonds + amount || 1);
  c.bonds += amount;
  post(W, c, 'debt', label, amount);
}
export function repayBonds(W, c, amount, label = 'Government bonds repaid') {
  const a = Math.min(amount, c.bonds);
  c.bonds -= a;
  post(W, c, 'debt', label, -a);
  return a;
}
