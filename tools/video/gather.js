// Collects the REAL numbers the video shows, straight from the engine.
// Usage: node gather.js   ->  src/data.json
const path = require('path');
const fs = require('fs');
const REPO = path.join(__dirname, '..', '..');
const { sweepPrices } = require(path.join(REPO, 'src', 'simulation'));
const { sweepRates } = require(path.join(REPO, 'src', 'credit'));

const D = { demo: {}, credit: null };
for (const [k, w] of Object.entries({ '3-6': [3, 6], '3-8': [3, 8], '4-10': [4, 10] })) {
  const r = sweepPrices({ minPrice: 3, maxPrice: 10, step: 0.25, runs: 50, numAgents: 1000, seed: 1, wtpRange: w, unitCost: 1.5 });
  D.demo[k] = r.points.map(p => ({ price: p.price, pmf: +p.pmfScore.toFixed(1), rev: +p.expectedRevenue.toFixed(3), profit: +p.expectedProfit.toFixed(3) }));
}
const c = sweepRates(0.15, 0.60, { step: 0.05, runs: 20, seed: 1 });
D.credit = { best: c.optimalByProfit.rate, rows: c.rows.map(x => ({ rate: Math.round(x.rate * 100), takeUp: 100 * x.takeUp, pd: 100 * x.avgPd, profit: x.profitPerApplicant })) };
fs.writeFileSync(path.join(__dirname, 'src', 'data.json'), JSON.stringify(D));
console.log('ok', Object.keys(D.demo).join(', '), 'credit best', D.credit.best);
