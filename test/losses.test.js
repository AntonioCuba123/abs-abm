// Simulated defaults (abs-credit losses): the engine, the CLI and the numbers quoted in docs/credit.md.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { simulateSweep, sweepRates, evaluateRate, createApplicants, _normInv } = require('../src/credit');

// The inverse normal against known table values
for (const [p, z] of [[0.5, 0], [0.975, 1.959963985], [0.8413447461, 1], [0.001, -3.090232306], [0.99, 2.326347874], [0.01, -2.326347874], [0.9999, 3.719016485]]) {
  assert.ok(Math.abs(_normInv(p) - z) < 2e-6, `normInv(${p})`);
}

const base = { seed: 1, step: 0.05, simRuns: 400 };
const sim = corr => simulateSweep(0.15, 0.45, { ...base, defaultCorrelation: corr });

// Reproducible with a seed, and different without correlation settings changing the shape of the result
assert.deepStrictEqual(sim(0.3), sim(0.3));
const r0 = sim(0), r1 = sim(0.1), r3 = sim(0.3);
assert.strictEqual(r3.rows.length, 7);

// With independent defaults the mean is the expected value of the plain sweep, at every rate (within sampling error)
for (const r of r0.rows) {
  const se = r.profitPerApplicant.sd / Math.sqrt(r0.simRuns);
  assert.ok(Math.abs(r.profitPerApplicant.mean - r.expectedProfitPerApplicant) < 4 * se + 1e-9, `rate ${r.rate}: mean ${r.profitPerApplicant.mean} vs expected ${r.expectedProfitPerApplicant}`);
  const l = r.lossPerApplicant, sel = l.sd / Math.sqrt(r0.simRuns);
  assert.ok(Math.abs(l.mean - r.expectedLossPerApplicant) < 4 * sel + 1e-9, `rate ${r.rate}: loss`);
}
// ... and the expected column is exactly what the plain sweep reports (same applicants)
const plain = sweepRates(0.15, 0.45, { seed: 1, step: 0.05, runs: 1 });
r0.rows.forEach((r, j) => assert.ok(Math.abs(r.expectedProfitPerApplicant - plain.rows[j].profitPerApplicant) < 1e-9));

// The correlation widens the spread but does not move the mean (it is the same expected loss)
for (let j = 0; j < r0.rows.length; j++) {
  const a = r0.rows[j], b = r3.rows[j];
  assert.ok(b.profitPerApplicant.sd > 4 * a.profitPerApplicant.sd, `rate ${a.rate}: the spread must grow with the correlation`);
  assert.ok(b.profitPerApplicant.p5 < a.profitPerApplicant.p5 && b.profitPerApplicant.p95 > a.profitPerApplicant.p95);
  assert.ok(Math.abs(b.profitPerApplicant.mean - b.expectedProfitPerApplicant) < 4 * b.profitPerApplicant.sd / Math.sqrt(b.simRuns || r3.simRuns), `rate ${a.rate}: the mean must stay at the expected value`);
  assert.strictEqual(a.expectedProfitPerApplicant, b.expectedProfitPerApplicant, 'the expected value does not depend on the correlation');
}
for (const r of [...r0.rows, ...r1.rows, ...r3.rows]) {
  const p = r.profitPerApplicant;
  assert.ok(p.p5 <= p.p50 + 1e-9 && p.p50 <= p.p95 + 1e-9 && r.probLoss >= 0 && r.probLoss <= 1 && r.defaultShare.mean >= 0 && r.defaultShare.p95 <= 1);
}
for (let j = 1; j < r3.rows.length; j++) assert.ok(r3.rows[j].takeUp <= r3.rows[j - 1].takeUp + 1e-12, 'take-up must not rise with the rate');

// More correlation, more portfolios that lose money
assert.ok(r3.rows[3].probLoss > r0.rows[3].probLoss);

// The existing sweep is untouched by the new option
assert.deepStrictEqual(sweepRates(0.1, 0.7, { seed: 1, runs: 3 }), sweepRates(0.1, 0.7, { seed: 1, runs: 3, defaultCorrelation: 0.5 }));

// Validation
for (const bad of [{ simRuns: 0 }, { simRuns: 2001 }, { simRuns: 1.5 }, { defaultCorrelation: 1 }, { defaultCorrelation: -0.1 }, { rateCap: 0.05 }]) {
  assert.throws(() => simulateSweep(0.15, 0.45, { ...base, ...bad }), RangeError, JSON.stringify(bad));
}

// The CLI
const cli = path.join(__dirname, '..', 'src', 'credit-cli.js');
const run = (...a) => spawnSync(process.execPath, [cli, ...a], { encoding: 'utf8' });
const j = JSON.parse(run('losses', '15', '45', '--step', '5', '--seed', '1', '--default-corr', '0.3', '--sim-runs', '400', '--format', 'json').stdout);
assert.deepStrictEqual(j, JSON.parse(JSON.stringify(r3)), 'the CLI returns what the engine returns');
assert.ok(run('15', '45', '--default-corr', '0.2').status !== 0, '--default-corr belongs to losses');
assert.ok(run('losses', '15', '45', '--default-corr', '1').status !== 0);
const txt = run('losses', '15', '45', '--step', '5', '--seed', '1', '--default-corr', '0.3', '--sim-runs', '400', '--no-color').stdout;
assert.ok(txt.includes('<- best mean') && txt.includes('<- best P5') && txt.includes('The tail changes the choice'));

// docs/credit.md quotes these numbers and this command
const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'credit.md'), 'utf8');
const must = t => assert.ok(doc.includes(t), `docs/credit.md must contain: ${t}`);
const money = x => (x < 0 ? '-' : '') + Math.abs(Math.round(x)).toLocaleString('en-US');
const pc = x => (x * 100).toFixed(1) + '%';
must('node src/credit-cli.js losses 15 45 --step 5 --seed 1 --default-corr 0.3 --sim-runs 400');
for (const [corr, q] of [[0, r0], [0.1, r1], [0.3, r3]]) {
  const r = q.rows.find(x => x.rate === 0.3), p = r.profitPerApplicant;
  must(`| ${corr} | ${money(r.expectedProfitPerApplicant)} | ${money(p.mean)} | ${money(p.sd)} | ${money(p.p5)} | ${money(p.p95)} | ${pc(r.probLoss)} | ${pc(q.optimalByMean.rate)} | ${pc(q.optimalByP5.rate)} |`);
}
assert.ok(r3.optimalByMean.rate === 0.35 && r3.optimalByP5.rate === 0.45, 'the page says: best by mean 35%, best by P5 45%');
assert.ok(r3.rows[3].profitPerApplicant.p5 < 0.25 * r3.rows[3].profitPerApplicant.mean, 'the page says: P5 is about a fifth of the mean at 0.3');
assert.strictEqual(r0.rows[3].probLoss, 0, 'the page says: with independent defaults no portfolio loses');
// The README quotes the same example: mean near 585, P5 from 556 to 133, best rate in a bad year 35% -> 45%
const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
assert.strictEqual(money(r3.rows[3].expectedProfitPerApplicant), '585');
assert.strictEqual(money(r0.rows[3].profitPerApplicant.p5), '556');
assert.strictEqual(money(r3.rows[3].profitPerApplicant.p5), '133');
for (const t of ['stays near 585', 'falls from 556', 'to 133', 'moves from 35% to 45%', 'node src/credit-cli.js losses 15 45 --step 5 --seed 1 --default-corr 0.3 --sim-runs 400']) assert.ok(readme.includes(t), `README must contain: ${t}`);
assert.ok(!/[\u2600-\u27bf\u{1F000}-\u{1FFFF}\ufe0f]/u.test(doc), 'no icons in the docs');

console.log('OK (simulated defaults)');
