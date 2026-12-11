// Calibration from portfolio aggregates (abs-credit calibrate): recovery of known numbers, what is NOT identified, CSV, CLI, docs.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { calibrate, predict, parseCreditCsv } = require('../src/credit-calibrate');
const { normCdf, normInv } = require('../src/stats');
const { createRng } = require('../src/simulation');

const root = path.join(__dirname, '..');
const TRUE = [0.12, 0.45, 0.05, 0.8, 0.5];                  // rmaxLo, rmaxHi, pdMedian, pdSigma, rho
const RATES = [14, 18, 22, 26, 30, 34, 38, 42];

// The shared normal helpers
assert.ok(Math.abs(normCdf(1.959964) - 0.975) < 1e-6 && Math.abs(normInv(0.975) - 1.959964) < 1e-5);

// The closed-form prediction agrees with the sampled pool the rest of the model uses
{
  const { createApplicants, evaluateRate } = require('../src/credit');
  const pool = createApplicants({ seed: 3, numAgents: 60000, rmaxRange: [0.12, 0.45], pdMedian: 0.05, pdSigma: 0.8, rho: 0.5 });
  const pr = predict(TRUE, [0.15, 0.25, 0.35]);
  [0.15, 0.25, 0.35].forEach((r, i) => {
    const ev = evaluateRate(r, pool, { pdMedian: 0.05 });
    assert.ok(Math.abs(pr[i].takeUp - ev.takeUp) < 0.005 && Math.abs(pr[i].avgPd - ev.avgPd) < 0.002, `predict vs pool at ${r}`);
  });
}

// Exact counts generated from known numbers: the calibration recovers them
const exact = RATES.map(r => {
  const p = predict(TRUE, [r / 100])[0], A = 20000, b = Math.round(A * p.takeUp);
  return { rate: r / 100, applicants: A, booked: b, defaulted: Math.round(b * p.avgPd) };
});
const c = calibrate(exact);
const near = (v, t, tol, what) => assert.ok(Math.abs(v - t) <= tol, `${what}: ${v} vs ${t}`);
near(c.params.rmaxLo.value, 0.12, 0.002, 'rmaxLo');
near(c.params.rmaxHi.value, 0.45, 0.002, 'rmaxHi');
near(c.params.pdMedian.value, 0.05, 0.002, 'pdMedian');
near(c.params.rho.value, 0.5, 0.05, 'rho');
assert.ok(c.deviance < 0.5, 'exact data fits exactly');

// The same file, as the repo ships it (noisy counts): the true numbers are inside the uncertainty
const file = path.join(root, 'examples', 'credit-portfolio-synthetic.csv');
const rng = createRng(7), bin = (n, p) => { let k = 0; for (let i = 0; i < n; i++) if (rng() < p) k++; return k; };
const prT = predict(TRUE, RATES.map(r => r / 100));
const regen = RATES.map((r, i) => { const A = 4000, b = bin(A, prT[i].takeUp); return [r, A, b, bin(b, prT[i].avgPd)].join(','); });
assert.strictEqual(fs.readFileSync(file, 'utf8'), 'rate,applicants,booked,defaulted\n' + regen.join('\n') + '\n', 'the example file is regenerated from seed 7 and the known numbers');
const data = parseCreditCsv(fs.readFileSync(file, 'utf8'));
const n = calibrate(data);
for (const [k, t] of [['rmaxLo', 0.12], ['rmaxHi', 0.45], ['pdMedian', 0.05], ['rho', 0.5]]) {
  const p = n.params[k];
  assert.ok(p.se !== null && Math.abs(p.value - t) < 3 * p.se, `${k}: ${p.value} vs ${t} (se ${p.se})`);
}
assert.ok(n.deviance < n.df + 3 * Math.sqrt(2 * n.df), 'the model reproduces the bands');

// What aggregates cannot tell: the same data are fitted equally well with other dispersion, and the estimates move
const lowSigma = n.profile.find(r => r.pdSigma === 0.5), highSigma = n.profile.find(r => r.pdSigma === 1.1);
assert.ok(Math.abs(lowSigma.deviance - n.deviance) < 1 && Math.abs(highSigma.deviance - n.deviance) < 1, 'dispersion does not change the fit');
assert.ok(lowSigma.rho - highSigma.rho > 0.3, 'but it moves rho a lot');
assert.ok(lowSigma.pdMedian > n.params.pdMedian.value && highSigma.pdMedian < n.params.pdMedian.value, 'and the median PD');
const sens = n.profile.filter(r => r.pdSigma === 0.8);
assert.ok(sens.find(r => r.pdSensitivity === 0).rho > sens.find(r => r.pdSensitivity === 0.3).rho + 0.5, 'the assumed slope moves rho the other way');

// Same input, same output
assert.deepStrictEqual(calibrate(data), n);

// Validation
const ok = data[0];
for (const [bad, re] of [
  [data.slice(0, 3), /at least 4/],
  [[...data.slice(1), { ...ok, booked: ok.applicants + 1 }], /more than applicants/],
  [[...data.slice(1), { ...ok, defaulted: ok.booked + 1 }], /more than booked/],
  [[...data.slice(1), { ...ok, applicants: 0, booked: 0, defaulted: 0 }], /applicants must be/],
  [[...data.slice(1), { ...ok, booked: 1.5 }], /whole number/],
  [data.map(d => ({ ...d, rate: 0.2 })), /different rates/]
]) assert.throws(() => calibrate(bad), re);
assert.throws(() => calibrate(data, { pdSigma: 4 }), /pdSigma/);

// CSV: header optional, `;` accepted, columns by name, comments, errors
assert.deepStrictEqual(parseCreditCsv('# c\n14;100;80;4\n18;100;60;5'), [{ rate: 0.14, applicants: 100, booked: 80, defaulted: 4 }, { rate: 0.18, applicants: 100, booked: 60, defaulted: 5 }]);
assert.deepStrictEqual(parseCreditCsv('impagos,tasa,solicitantes,colocados\n4,14,100,80')[0], { rate: 0.14, applicants: 100, booked: 80, defaulted: 4 });
assert.throws(() => parseCreditCsv('rate,applicants\n14,100'), /Missing column/);
assert.throws(() => parseCreditCsv('14,100,80,4\n18,100,abc,5'), /not a number/);
assert.throws(() => parseCreditCsv(''), /empty/);

// CLI
const cli = path.join(root, 'src', 'credit-cli.js');
const run = (...a) => spawnSync(process.execPath, [cli, ...a], { encoding: 'utf8' });
const j = JSON.parse(run('calibrate', file, '--format', 'json').stdout);
assert.deepStrictEqual(j, JSON.parse(JSON.stringify(n)), 'the CLI returns what the engine returns');
const txt = run('calibrate', file, '--no-color').stdout;
assert.ok(txt.includes('Assumed, NOT estimated') && txt.includes('Use it:  abs-credit 14 42 --rmax'));
assert.ok(run('calibrate').status !== 0 && run('calibrate', 'no-such-file.csv').status !== 0);
// the command it prints runs
const cmd = txt.match(/Use it:  abs-credit (.*)/)[1].split(' ');
assert.strictEqual(run(...cmd, '--no-color', '--runs', '2').status, 0, 'the suggested command runs');

// The fit message is honest: a file the model cannot reproduce must not be reported as reproduced
assert.ok(txt.includes('the model reproduces the bands') && !txt.includes('does NOT reproduce'));
const os = require('os');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'calib-'));
const bad = path.join(tmp, 'bad.csv');
fs.writeFileSync(bad, 'rate,applicants,booked,defaulted\n14,4000,3000,300\n18,4000,3000,100\n22,4000,3000,400\n26,4000,3000,50\n30,4000,3000,350\n');
const badTxt = run('calibrate', bad, '--no-color').stdout;
assert.ok(badTxt.includes('does NOT reproduce') && !badTxt.includes('the model reproduces the bands'), 'a bad fit must be reported as one');
// Rates given as fractions (0.14) are refused instead of read as 0.14%
const frac = path.join(tmp, 'frac.csv');
fs.writeFileSync(frac, 'rate,applicants,booked,defaulted\n0.14,4000,3777,201\n0.18,4000,3297,197\n0.22,4000,2821,190\n0.26,4000,2283,186\n');
const fr = run('calibrate', frac);
assert.ok(fr.status !== 0 && /fractions/.test(fr.stderr + fr.stdout), 'fractions are refused');
fs.rmSync(tmp, { recursive: true, force: true });

// docs/credit.md quotes this example
const doc = fs.readFileSync(path.join(root, 'docs', 'credit.md'), 'utf8');
const must = t => assert.ok(doc.includes(t), `docs/credit.md must contain: ${t}`);
const pc = (x, d = 1) => (x * 100).toFixed(d) + '%';
must('node src/credit-cli.js calibrate examples/credit-portfolio-synthetic.csv');
must(`${pc(n.params.rmaxLo.value)} - ${pc(n.params.rmaxHi.value)}`);
must(`| ${pc(n.params.pdMedian.value, 2)} |`.replace('| ', '').replace(' |', ''));
must(`rho ${n.params.rho.value.toFixed(2)}`);
for (const r of n.profile.filter(r => r.pdSigma !== 0.8 || r.pdSensitivity !== 0.15).slice(0, 4)) must(`| ${r.pdSigma} | ${r.pdSensitivity} | ${pc(r.pdMedian, 2)} | ${r.rho.toFixed(2)} |`);

console.log('OK (calibrate)');
