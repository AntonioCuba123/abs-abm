// docs/credit-stress-example.md quotes these numbers and commands: this test keeps them honest.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'credit-stress-example.md'), 'utf8');
const cli = path.join(__dirname, '..', 'src', 'credit-cli.js');
const flags = ['10', '35', '--step', '1', '--amount', '160000', '--term', '48', '--funding', '8', '--pd', '4', '--lgd', '0.35', '--opex', '2500', '--rmax', '12,35', '--rho', '0.5', '--seed', '42'];
const scenarios = [['funding_up', 'funding=+3'], ['default_x2', 'pd=x2'], ['collateral_loses_value', 'lgd=+0.15'], ['all_three', 'funding=+3,pd=x2,lgd=+0.15']];
const scArgs = scenarios.flatMap(([n, c]) => ['--scenario', `${n}:${c}`]);
const run = extra => spawnSync(process.execPath, [cli, 'stress', ...flags, ...scArgs, ...extra], { encoding: 'utf8' });
const r = JSON.parse(run(['--format', 'json']).stdout);
const money = x => Math.round(x).toLocaleString('en-US');
const p1 = x => (x * 100).toFixed(1) + '%';
const mustHave = text => assert.ok(doc.includes(text), `the page must contain: ${text}`);

// The command of the page is the one this test runs
mustHave('node src/credit-cli.js stress 10 35 --step 1 --amount 160000 --term 48');
mustHave('--funding 8 --pd 4 --lgd 0.35 --opex 2500 --rmax 12,35 --rho 0.5 --seed 42');
for (const [n, c] of scenarios) mustHave(`--scenario "${n}:${c}"`);
assert.deepStrictEqual(r.scenarios.map(s => s.name), ['base', ...scenarios.map(x => x[0])]);

// Table 1: one row per scenario
const profit = s => s.sweep.optimalByProfit.profitPerApplicant;
const base = profit(r.scenarios[0]);
for (const s of r.scenarios) {
  const b = s.sweep.optimalByProfit, d = (b.profitPerApplicant / base - 1) * 100;
  mustHave(`| \`${s.name}\` | ${p1(s.params.fundingCost)} | ${p1(s.params.pdMedian)} | ${s.params.lgd.toFixed(2)} | ${Math.round(b.rate * 100)}% | ${p1(b.takeUp)} | ${money(b.profitPerApplicant)} | ${s.name === 'base' ? 'n/a' : (d > 0 ? '+' : '') + d.toFixed(0) + '%'} |`);
}

// Table 2: the rates the page shows, in every scenario
for (const rt of [0.15, 0.17, 0.20, 0.23, 0.24, 0.25, 0.28, 0.32]) {
  const j = r.rates.findIndex(x => Math.abs(x - rt) < 1e-9), c = r.columns[j];
  mustHave(`| ${Math.round(rt * 100)}% | ${r.scenarios.map(s => money(s.sweep.rows[j].profitPerApplicant)).join(' | ')} | ${money(c.worst)} | ${money(c.regret)} |`);
}

// What the page says is true
const best = name => r.scenarios.find(s => s.name === name).sweep.optimalByProfit;
const loss = name => 1 - profit(r.scenarios.find(s => s.name === name)) / base;
assert.strictEqual(Math.round(best('base').rate * 100), 23);
assert.strictEqual(Math.round(best('all_three').rate * 100), 25, 'the best rate goes from 23% to 25%');
assert.ok(Math.round(loss('all_three') * 100) === 61 && Math.round(loss('default_x2') * 100) === 27 && Math.round(loss('collateral_loses_value') * 100) === 8 && Math.round(loss('funding_up') * 100) === 24);
assert.ok(loss('default_x2') > loss('collateral_loses_value'), 'with these shifts, defaults hurt more than collateral');
assert.ok(loss('all_three') > Math.max(...['funding_up', 'default_x2', 'collateral_loses_value'].map(loss)), 'together is worse than any alone');
const sumAlone = ['funding_up', 'default_x2', 'collateral_loses_value'].reduce((a, n) => a + loss(n), 0);
assert.strictEqual(Math.round(sumAlone * 100), 59, 'the three alone add up to 59%');
assert.ok(loss('all_three') > sumAlone, 'together costs a little more than the sum: the risks reinforce each other');
mustHave('add up to 59% and the three together cost 61%');
assert.strictEqual(r.scenarios.find(s => s.name === 'all_three').sweep.profitable, true, 'it still earns money in all_three');
assert.strictEqual(r.robust.holdsUp, true);
assert.strictEqual(Math.round(r.robust.maximin.rate * 100), 25, 'best worst case');
assert.strictEqual(Math.round(r.robust.maximin.worstProfit), 8278);
assert.strictEqual(r.robust.maximin.scenario, 'all_three');
assert.strictEqual(Math.round(r.robust.minRegret.rate * 100), 24, 'least regret');
assert.strictEqual(Math.round(r.robust.minRegret.maxRegret), 276);
const at25 = r.scenarios[0].sweep.rows[r.rates.findIndex(x => Math.abs(x - 0.25) < 1e-9)].profitPerApplicant;
assert.strictEqual(Math.round((1 - at25 / base) * 100), 4, '25% is about 4% below the best rate in the base case');
assert.ok(r.scenarios[0].sweep.rows.find(x => Math.abs(x.rate - 0.25) < 1e-9).takeUp < best('base').takeUp, 'and it places fewer loans');
const all3 = r.scenarios.find(s => s.name === 'all_three').sweep.rows;
for (const x of all3) {
  if (x.rate <= 0.16 + 1e-9) assert.ok(x.profitPerApplicant < 0, `all_three loses money at ${x.rate}`);
  if (Math.abs(x.rate - 0.17) < 1e-9) assert.ok(x.profitPerApplicant > 0 && x.profitPerApplicant < 1000, '17% barely breaks even');
}
// The one-scenario severe preset of the other page is harsher (no profitable rate)
const severe = JSON.parse(spawnSync(process.execPath, [cli, 'stress', ...flags, '--scenarios', 'severe', '--format', 'json'], { encoding: 'utf8' }).stdout);
assert.strictEqual(severe.scenarios[1].sweep.profitable, false);

// The page keeps its promises: no icons, honest limits, links that exist
assert.ok(!/[\u2600-\u27bf\u{1F000}-\u{1FFFF}\ufe0f]/u.test(doc), 'no icons in the docs');
mustHave('Scenario tool, not a credit model, and not legal advice');
mustHave('Not every stress test has an answer');
mustHave('The shocks are independent');
assert.ok(doc.includes('(credit-b2b-vehicle.md)') && fs.existsSync(path.join(__dirname, '..', 'docs', 'credit-b2b-vehicle.md')));
assert.ok(fs.readFileSync(path.join(__dirname, '..', 'docs', 'credit-b2b-vehicle.md'), 'utf8').includes('## What it does not model'), 'the anchor of the link exists');

console.log('OK (credit stress example)');
