// Collects the REAL numbers the README GIFs animate, straight from the engine.
// Usage: node tools/gifs/gather.js <out.json>
const path = require('path');
const fs = require('fs');
const REPO = path.join(__dirname, '..', '..');
const { runAbsSimulation: run, sweepPrices: sw, sensitivitySweep: sens, featureImpact: fimp, learnWtpScale: lwtp, runPriceExperiment: pexp } = require(path.join(REPO, 'src', 'simulation'));
const { sweepRates } = require(path.join(REPO, 'src', 'credit'));
const { parseWtpCsv, parseVanWestendorp } = require(path.join(REPO, 'src', 'data'));

const pts = r => r.points.map(p => ({ price: p.price, pmf: p.pmfScore, rev: p.expectedRevenue, profit: p.expectedProfit, be: p.breakEvenUnits, buyers: p.expectedBuyers, net: p.expectedNetProfit, pbe: p.probBreakEven }));
const code = d => d.map(a => a.decision === 'buy' ? 'b' : a.decision === 'maybe' ? 'm' : 'n').join('');
const D = {};

// 1) The crowd: 999 agents, evaluated at every integer price from 20 to 90
const N = 999;
const crowd = run({ price: 49, numAgents: N, seed: 5, agentDetailLimit: N });
D.crowd = { wtp: crowd.agentDetails.map(a => a.wtp), byPrice: {} };
for (let p = 20; p <= 90; p++) D.crowd.byPrice[p] = code(run({ price: p, numAgents: N, seed: 5, agentDetailLimit: N }).agentDetails);
D.crowdCurve = pts(sw({ minPrice: 20, maxPrice: 90, step: 1, runs: 50, numAgents: N }));

// 2) Cafe example and WTP sensitivity
D.sens = [[6, 12], [5, 15], [4, 18]].map(w => { const r = sw({ minPrice: 4, maxPrice: 18, step: 1, unitCost: 3, wtpRange: w, runs: 100 }); return { wtp: w, best: r.best.profit.price, points: pts(r) }; });

D.sensGrid = sens({ minPrice: 4, maxPrice: 18, step: 1, unitCost: 3, runs: 100, scenarios: [{ wtpRange: [6, 12] }, { wtpRange: [5, 15] }, { wtpRange: [4, 18] }] });

// 3) Unit cost moves the profit-optimal price, not the revenue-optimal one
D.costs = [0, 10, 20, 30].map(c => { const r = sw({ minPrice: 20, maxPrice: 90, step: 2, unitCost: c, runs: 100 }); return { cost: c, best: r.best.profit.price, points: pts(r) }; });

// 4) Sweep and fixed cost
const s1 = sw({ minPrice: 20, maxPrice: 100, step: 10, unitCost: 20 });
D.sweep = pts(s1); D.sweepBest = { rev: s1.best.revenue.price, profit: s1.best.profit.price };
D.fixed = pts(sw({ minPrice: 30, maxPrice: 80, step: 10, unitCost: 20, fixedCost: 5000, marketSize: 1000 }));

// 5) Spread: 300 cohorts of 30 agents vs 300 cohorts of 1000 agents
D.spread30 = Array.from({ length: 300 }, (_, r) => run({ price: 49, numAgents: 30, seed: 100 + r }).pmfScore);
D.spread1000 = Array.from({ length: 300 }, (_, r) => run({ price: 49, numAgents: 1000, seed: 100 + r }).pmfScore);

// 6) Features and PMF reference
const F = ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'];
D.features = [1, 2, 3, 4, 5].map(k => { let s = 0; for (let r = 0; r < 300; r++) s += run({ price: 49, numAgents: 30, seed: 1000 + r, featuresOffered: F.slice(0, k) }).pmfScore; return { k, pmf: s / 300 }; });
D.pmfRef = [5, 44, 49, 79, 99].map(p => { let s = 0; for (let r = 0; r < 300; r++) s += run({ price: p, numAgents: 30, seed: 2000 + r }).pmfScore; return { price: p, pmf: s / 300 }; });

// 7) Calibration from the sample survey
const csv = parseWtpCsv(fs.readFileSync(path.join(REPO, 'examples', 'wtp-survey.csv'), 'utf8'));
D.survey = csv.values;
D.surveySweep = pts(sw({ minPrice: 4, maxPrice: 16, step: 1, unitCost: 3, wtpSamples: csv.values, runs: 100 }));

// 8) Market shapes
const draw = extra => run({ price: 40, numAgents: 3000, seed: 1, agentDetailLimit: 3000, ...extra }).agentDetails.map(a => ({ wtp: a.wtp, seg: a.segment }));
D.mUniform = draw({ wtpRange: [20, 100] });
D.mLognormal = draw({ wtpRange: [20, 100], wtpDistribution: 'lognormal' });
D.mSegmented = draw({ wtpDistribution: 'segmented', segments: JSON.parse(fs.readFileSync(path.join(REPO, 'examples', 'market.json'), 'utf8')).segments });

// 9) A handful of agents with every field (How it works)
D.agents = run({ price: 49, numAgents: 40, seed: 3, agentDetailLimit: 40, featuresOffered: ['Feature A', 'Feature B'] }).agentDetails;

// Switching cost: the same sweep with and without customers who use an alternative today
{
  const o = { minPrice: 20, maxPrice: 80, step: 2, unitCost: 15, runs: 100, numAgents: 100, seed: 1 };
  D.switch = { off: pts(sw(o)), on: pts(sw({ ...o, switchingCost: 20, incumbentShare: 0.6 })) };
}

// Bayesian learning of the WTP scale from two observed results (assumed range $30-$80, prior sd 0.5)
{
  const obs = [{ price: 49, buyers: 184, total: 200 }, { price: 69, buyers: 116, total: 200 }];
  const r = lwtp({ observations: obs, wtpRange: [30, 80], seed: 1, simAgents: 8000 });
  D.learn = { obs, priorSd: r.prior.logSd, scale: r.posterior.scale, grid: r.posterior.grid, fit: r.fit };
}

// Price experiment: three ways of searching for the price on 2000 visitors (WTP $30-80, six prices)
{
  const r = pexp({ prices: [30, 40, 50, 60, 70, 80], wtpRange: [30, 80], visitors: 2000, runs: 30, seed: 1 });
  D.experiment = { best: r.truth.best, truth: r.truth.prices, strategies: r.strategies.map(s => ({ name: s.name, pctOfBest: s.pctOfBest, found: s.found, curve: s.curve, visitorsFor90: s.visitorsFor90 })) };
}

// Feature impact at $40 (WTP $30-80): offering A, B, C, with D weighing 3x
{
  const r = fimp({ price: 40, featuresOffered: ['Feature A', 'Feature B', 'Feature C'], featureWeights: { 'Feature D': 3 }, wtpRange: [30, 80], seed: 3, runs: 20, numAgents: 1000 });
  D.impact = { baseline: r.baseline.pmfScore, rows: r.features.map(f => ({ feature: f.feature, action: f.action, delta: f.delta })) };
}

// Lifetime value at $29 (cost $6, CAC $80, 12 months) for several monthly churn rates
{
  D.ltv = [0.02, 0.05, 0.1, 0.2].map(churn => {
    const l = run({ price: 29, numAgents: 2000, seed: 3, wtpRange: [30, 80], unitCost: 6, churn, cac: 80 }).lifetime;
    return { churn, ltv: l.ltv, ratio: l.ltvToCac, payback: l.paybackMonths, months: l.expectedMonths };
  });
}

// Weighted and must-have features at $40 (WTP $30-80), 10000 agents, same seed
{
  const f = o => run({ price: 40, numAgents: 10000, seed: 3, wtpRange: [30, 80], ...o }).pmfScore;
  const A = ['Feature A'], ABC = ['Feature A', 'Feature B', 'Feature C'], ABCD = ABC.concat('Feature D');
  D.fw = [
    { label: 'Offer only A', pmf: f({ featuresOffered: A }) },
    { label: '... and A matters 5x', pmf: f({ featuresOffered: A, featureWeights: { 'Feature A': 5 } }) },
    { label: 'Offer A, B, C', pmf: f({ featuresOffered: ABC }) },
    { label: '... but D is a must-have', pmf: f({ featuresOffered: ABC, mustHave: ['Feature D'] }) },
    { label: '... and you add D', pmf: f({ featuresOffered: ABCD, mustHave: ['Feature D'] }) }
  ];
}

// Van Westendorp curves from the example survey (same definitions as the parser)
{
  const text = fs.readFileSync(path.join(REPO, 'examples', 'van-westendorp.csv'), 'utf8');
  const vw = parseVanWestendorp(text);
  const rows = text.split('\n').filter(l => l && !l.startsWith('#')).slice(1).map(l => l.split(',').map(Number));
  const grid = []; for (let p = 5; p <= 80; p++) grid.push(p);
  const share = f => grid.map(p => 100 * rows.filter(a => f(a, p)).length / rows.length);
  D.vw = { grid, tooCheap: share((a, p) => a[0] >= p), cheap: share((a, p) => a[1] >= p), expensive: share((a, p) => a[2] <= p), tooExpensive: share((a, p) => a[3] <= p), points: vw.points, range: vw.range, n: vw.n };
}

// Credit rate sweep with the default (illustrative) assumptions: rates 15%-60% in 5-point steps
{
  const r = sweepRates(0.15, 0.60, { step: 0.05, runs: 20, seed: 1 });
  D.credit = { best: r.optimalByProfit.rate, rows: r.rows.map(x => ({ rate: Math.round(x.rate * 100), takeUp: 100 * x.takeUp, pd: 100 * x.avgPd, profit: x.profitPerApplicant })) };
}

fs.writeFileSync(process.argv[2], JSON.stringify(D));
console.log('ok', Object.keys(D).join(', '));
