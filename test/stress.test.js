// abs-credit stress: the same sweep under worse assumptions, and the rate that holds up.
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const { sweepRates, stressRates, STRESS_PRESETS } = require('../src/credit');

const base = { step: 0.01, amount: 160000, termMonths: 48, fundingCost: 0.08, pdMedian: 0.04, lgd: 0.35, opexPerLoan: 2500, rmaxRange: [0.12, 0.35], rho: 0.5, seed: 42, runs: 20 };
const best = (res, name) => res.scenarios.find(s => s.name === name).sweep;

// ---- A preset is exactly the manual run with the shifted assumptions ----
const st = stressRates(0.10, 0.35, base);
assert.deepStrictEqual(st.scenarios.map(s => s.name), ['base', 'adverse', 'severe']);
const manual = (o) => sweepRates(0.10, 0.35, { ...base, ...o });
assert.deepStrictEqual(best(st, 'base').optimalByProfit, manual({}).optimalByProfit);
assert.deepStrictEqual(best(st, 'adverse').optimalByProfit, manual({ fundingCost: 0.11, pdMedian: 0.08, lgd: 0.5, rho: 0.7 }).optimalByProfit);
assert.deepStrictEqual(best(st, 'severe').optimalByProfit, manual({ fundingCost: 0.14, pdMedian: 0.15, lgd: 0.65, rho: 0.9 }).optimalByProfit);
assert.deepStrictEqual(st.scenarios[2].params, { fundingCost: 0.14, pdMedian: 0.15, lgd: 0.65, rho: 0.9 }, 'no floating-point residue in the parameters');

// ---- Reading the result ----
assert.strictEqual(best(st, 'severe').profitable, false);
assert.deepStrictEqual(st.unprofitableIn, ['severe']);
assert.strictEqual(st.robust.holdsUp, false, 'no rate earns money in every scenario');
assert.strictEqual(st.robust.maximin, null, 'there is no best worst case when nothing holds up (profit 0 is just "do not lend")');
const adv = stressRates(0.10, 0.35, base, ['adverse']);
assert.strictEqual(adv.robust.holdsUp, true);
assert.strictEqual(Math.round(adv.robust.maximin.rate * 100), 25, 'the rate that holds up under base + adverse');
assert.strictEqual(adv.robust.maximin.scenario, 'adverse');
assert.ok(adv.robust.maximin.worstProfit > 0);
// A worse scenario can only lower what any rate earns
for (let j = 0; j < st.rates.length; j++) assert.ok(st.scenarios[2].sweep.rows[j].profitPerApplicant <= st.scenarios[0].sweep.rows[j].profitPerApplicant, 'severe earns no more than base at any rate');
// regret is never negative
assert.ok(st.columns.every(c => c.regret >= 0));

// ---- Shifts: add, mul, set; capped at the allowed range; custom scenarios ----
const custom = stressRates(0.10, 0.35, base, [{ name: 'mine', fundingCost: { add: 0.03 }, pdMedian: { mul: 2 }, lgd: { set: 0.5 }, rho: { add: 0.2 } }]);
assert.deepStrictEqual(custom.scenarios[1].params, st.scenarios[1].params, 'the same shifts, written by hand, give the preset adverse');
const capped = stressRates(0.10, 0.35, base, [{ name: 'huge', lgd: { add: 5 }, rho: { mul: 10 } }]);
assert.strictEqual(capped.scenarios[1].params.lgd, 1);
assert.deepStrictEqual(capped.scenarios[1].clamped, ['lgd', 'rho']);
assert.throws(() => stressRates(0.10, 0.35, base, ['nope']), /unknown scenario/);
assert.throws(() => stressRates(0.10, 0.35, base, [{ name: 'x', lgd: { add: 0.1, mul: 2 } }]), /exactly one/);
assert.throws(() => stressRates(0.10, 0.35, base, [{ lgd: { add: 0.1 } }]), /needs a name/);
assert.throws(() => stressRates(0.10, 0.35, base, ['adverse', 'adverse']), /different/);
assert.throws(() => stressRates(0.10, 0.35, { ...base, lgd: 2 }), /lgd/);
assert.ok(STRESS_PRESETS.adverse && STRESS_PRESETS.severe);

// ---- The command line ----
const cli = path.join(__dirname, '..', 'src', 'credit-cli.js');
const flags = ['10', '35', '--step', '1', '--amount', '160000', '--term', '48', '--funding', '8', '--pd', '4', '--lgd', '0.35', '--opex', '2500', '--rmax', '12,35', '--rho', '0.5', '--seed', '42'];
const run = (args, env = {}) => spawnSync(process.execPath, [cli, ...args], { encoding: 'utf8', env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env } });
const t = run(['stress', ...flags]);
assert.strictEqual(t.status, 0, t.stderr);
for (const part of ['Stress test', 'base', 'adverse', 'severe', 'no rate in the range is profitable', 'no rate that holds up', 'Least regret', 'illustrative shifts', 'Assumptions, not measurements']) assert.ok(t.stdout.includes(part), `table shows: ${part}`);
assert.ok(!t.stdout.includes('\x1b['), 'piped: no color');
assert.ok(run(['stress', ...flags], { FORCE_COLOR: '1' }).stdout.includes('\x1b[32m'));
// Same numbers as the library
const j = JSON.parse(run(['stress', ...flags, '--format', 'json'], { FORCE_COLOR: '1' }).stdout);
assert.strictEqual(Math.round(j.scenarios[1].sweep.optimalByProfit.rate * 100), 25);
assert.strictEqual(j.robust.holdsUp, false);
// Own scenario by hand = the preset; with only mine, the presets are not added (and are not described as used)
const mine = run(['stress', ...flags, '--scenario', 'bad:funding=+3,pd=x2,lgd=+0.15,rho=+0.2', '--format', 'json']);
assert.deepStrictEqual(JSON.parse(mine.stdout).scenarios.map(s => s.name), ['base', 'bad']);
assert.deepStrictEqual(JSON.parse(mine.stdout).scenarios[1].params, st.scenarios[1].params);
const onlyMine = run(['stress', ...flags, '--scenario', 'bad:funding=+3,pd=x2,lgd=+0.15,rho=+0.2']);
assert.ok(!onlyMine.stdout.includes('illustrative shifts'), 'no note about presets when none was used');
assert.ok(onlyMine.stdout.includes('Best worst case'), 'with base + one adverse scenario a rate holds up');
// Absolute values
assert.deepStrictEqual(JSON.parse(run(['stress', ...flags, '--scenario', 'abs:funding=14,lgd=0.65', '--format', 'json']).stdout).scenarios[1].params, { fundingCost: 0.14, pdMedian: 0.04, lgd: 0.65, rho: 0.5 });
// Mistakes stop with a message
for (const bad of [['--scenario', 'nocolon'], ['--scenario', 'x:foo=+1'], ['--scenario', 'x:lgd=abc'], ['--scenario', 'x:'], ['--scenarios', 'nope']]) {
  const r = run(['stress', ...flags, ...bad]);
  assert.strictEqual(r.status, 1, bad.join(' '));
  assert.ok(r.stderr.length > 0);
}
assert.strictEqual(run([...flags, '--scenarios', 'adverse']).status, 1, '--scenarios only belongs to stress');
// The plain sweep is untouched
assert.ok(run(flags).stdout.includes('Best rate by profit: 23.0%'));

console.log('OK (stress)');
