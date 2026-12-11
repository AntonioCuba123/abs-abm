// Optional decision rules: tolerancePct and coverageScalesWtp. Off by default, so existing results must not move.
const assert = require('assert');
const { runAbsSimulation, runMonteCarlo } = require('../src/simulation');

const F4 = ['Feature A', 'Feature B', 'Feature C', 'Feature D'];
const base = { price: 80, tolerance: 15, seed: 1, persona: { wtpRange: [40, 120], featuresNeeded: F4 } };
const mean = x => runMonteCarlo({ ...base, runs: 200, numAgents: 40, ...x }).pmfScore.mean;

// coverageScalesWtp: off by default; on, less coverage means fewer buyers; full coverage changes nothing
const off = mean({ featuresOffered: F4 });
assert.strictEqual(mean({ featuresOffered: F4, coverageScalesWtp: true }), off, 'full coverage must not change anything');
assert.strictEqual(mean({ featuresOffered: F4.slice(0, 2) }), off, 'without the flag, covering half is enough (default rule)');
const c3 = mean({ featuresOffered: F4.slice(0, 3), coverageScalesWtp: true });
const c2 = mean({ featuresOffered: F4.slice(0, 2), coverageScalesWtp: true });
assert.ok(off > c3 && c3 > c2, `PMF must fall with coverage when it scales the WTP: ${off} > ${c3} > ${c2}`);
assert.strictEqual(c2, 0, 'at price 80 with half coverage the effective WTP is at most 60: nobody buys');

// tolerancePct: only moves people between maybe and no-buy, and the band is what it says
const run = x => runAbsSimulation({ ...base, price: 130, numAgents: 4000, featuresOffered: F4, ...x });
const t10 = run({ tolerancePct: 10 }), t30 = run({ tolerancePct: 30 });
assert.strictEqual(t10.buyCount, 0); assert.strictEqual(t30.buyCount, 0);
assert.ok(t30.maybeCount > t10.maybeCount * 5, 'a wider band must hold more people in maybe');
assert.ok(Math.abs(t30.maybeCount / 4000 - 0.25) < 0.03, `a 30% band at price 130 over WTP 40-120 is about a quarter of the market: ${t30.maybeCount}`);
const pmf = x => runAbsSimulation({ ...base, numAgents: 4000, featuresOffered: F4, ...x }).pmfScore;
assert.strictEqual(pmf({ tolerancePct: 5 }), pmf({ tolerancePct: 50 }), 'tolerancePct must not change who buys');

// validation
for (const bad of [{ tolerancePct: 0 }, { tolerancePct: -5 }, { tolerancePct: 'x' }]) assert.throws(() => runAbsSimulation({ ...base, ...bad }), RangeError);
assert.throws(() => runAbsSimulation({ ...base, featuresOffered: F4, coverageScalesWtp: 'yes' }), TypeError);
assert.throws(() => runAbsSimulation({ ...base, coverageScalesWtp: true }), /needs featuresOffered/);

console.log('OK (rules)');
