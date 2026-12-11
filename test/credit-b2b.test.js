// docs/credit-b2b-vehicle.md quotes these numbers and commands: this test keeps them honest.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const doc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'credit-b2b-vehicle.md'), 'utf8');
const base = { amount: 160000, funding: 8, pd: 4, lgd: 0.35, rho: 0.5 };
const args = s => ['10', '35', '--step', '1', '--amount', s.amount, '--term', '48', '--funding', s.funding, '--pd', s.pd, '--lgd', s.lgd, '--opex', '2500', '--rmax', '12,35', '--rho', s.rho, '--seed', '42', ...(s.maxPd ? ['--max-pd', s.maxPd] : [])].map(String);
const get = s => JSON.parse(spawnSync(process.execPath, [path.join(__dirname, '..', 'src', 'credit-cli.js'), ...args(s), '--format', 'json'], { encoding: 'utf8' }).stdout);
const pct1 = x => (x * 100).toFixed(1) + '%';
const money = x => Math.round(x).toLocaleString('en-US');
const S = o => ({ ...base, ...o });
const mustHave = text => assert.ok(doc.includes(text), `the page must contain: ${text}`);

// Every scenario: the row of the table the page shows
const row = (label, s) => {
  const d = get(s), o = d.optimalByProfit;
  if (!d.profitable) return `| ${label} | none is profitable | | | | |`;
  return `| ${label} | ${Math.round(o.rate * 100)}% | ${pct1(o.approvalRate)} | ${pct1(o.takeUp)} | ${pct1(o.avgPd)} | ${money(o.profitPerApplicant)} | ${pct1(o.profitPerApplicant / s.amount)} |`;
};
const rows = [
  ['`--rho 0` (no adverse selection)', S({ rho: 0 })], ['`--rho 0.5` (base)', S({})], ['`--rho 0.8` (strong)', S({ rho: 0.8 })],
  ['180,000 and LGD 0.45', S({ amount: 180000, lgd: 0.45 })], ['140,000 and LGD 0.25', S({ amount: 140000, lgd: 0.25 })],
  ['Adverse: funding 11, PD 8, LGD 0.50, rho 0.7', S({ funding: 11, pd: 8, lgd: 0.5, rho: 0.7 })],
  ['Severe: funding 14, PD 15, LGD 0.65, rho 0.9', S({ funding: 14, pd: 15, lgd: 0.65, rho: 0.9 })],
  ['Defensive (severe, amount 140,000, LGD 0.55, `--max-pd 8`)', S({ amount: 140000, funding: 14, pd: 15, lgd: 0.55, rho: 0.9, maxPd: 8 })]
];
for (const [label, s] of rows) mustHave(row(label, s));

// 18% against 22% in the base case
const baseRows = get(S({})).rows;
for (const r of [18, 22]) {
  const x = baseRows.find(y => Math.round(y.rate * 100) === r);
  mustHave(`| ${r}% | ${pct1(x.takeUp)} | ${pct1(x.avgPd)} | ${money(x.profitPerApplicant)} |`);
}

// The commands the page shows are exactly the ones that produce these tables
for (const s of [S({}), S({ amount: 180000, lgd: 0.45 }), S({ funding: 14, pd: 15, lgd: 0.65, rho: 0.9 })]) mustHave('node src/credit-cli.js ' + args(s).join(' '));

// The one-command version shown on the page gives the same optimum as the manual runs
mustHave('node src/credit-cli.js stress ' + args(S({})).join(' '));
const stressOut = JSON.parse(spawnSync(process.execPath, [path.join(__dirname, '..', 'src', 'credit-cli.js'), 'stress', ...args(S({})), '--format', 'json'], { encoding: 'utf8' }).stdout);
assert.strictEqual(stressOut.scenarios[1].sweep.optimalByProfit.profitPerApplicant, get(S({ funding: 11, pd: 8, lgd: 0.5, rho: 0.7 })).optimalByProfit.profitPerApplicant, 'stress adverse = the adverse row of the page');
assert.strictEqual(stressOut.scenarios[2].sweep.profitable, false, 'stress severe = no profitable rate, as the page says');

// What the page says about the results is true
assert.strictEqual(get(S({ funding: 14, pd: 15, lgd: 0.65, rho: 0.9 })).profitable, false, 'severe: no rate is profitable');
assert.ok(spawnSync(process.execPath, [path.join(__dirname, '..', 'src', 'credit-cli.js'), ...args(S({ funding: 14, pd: 15, lgd: 0.65, rho: 0.9 })), '--no-color'], { encoding: 'utf8' }).stdout.includes('WARNING'), 'severe prints a WARNING');
const r = (s) => get(s).optimalByProfit.profitPerApplicant / s.amount;
assert.ok(r(S({ amount: 140000, lgd: 0.25 })) > r(S({})) && r(S({})) > r(S({ amount: 180000, lgd: 0.45 })), 'profit / amount rises as the assumed LGD falls');
assert.ok(get(S({ amount: 180000, lgd: 0.45 })).optimalByProfit.profitPerApplicant > get(S({ amount: 140000, lgd: 0.25 })).optimalByProfit.profitPerApplicant, 'absolute profit follows the loan size, which is why the page compares profit / amount');
const best = s => Math.round(get(s).optimalByProfit.rate * 100);
assert.strictEqual(new Set([S({}), S({ amount: 180000, lgd: 0.45 }), S({ amount: 140000, lgd: 0.25 })].map(best)).size, 1, 'the best rate does not depend on amount or LGD');
assert.ok(get(S({ rho: 0 })).optimalByProfit.profitPerApplicant > get(S({ rho: 0.8 })).optimalByProfit.profitPerApplicant, 'adverse selection lowers the profit');

// The page names regulation only in the last section (pointers), and copies no figure from it
const outside = doc.replace(/## Where to check the rules[\s\S]*?(?=\n## )/, '');
assert.ok(!/\b(art\.|artículo|res\.|resoluci[oó]n|circular \d|ley \d|d\. ?leg|resolution \d|law \d)/i.test(outside), 'no quoted regulation outside the pointers');
const section = doc.match(/## Where to check the rules[\s\S]*?(?=\n## )/)[0];
assert.ok(section.includes('what was read and what was not') && section.includes('Not read'), 'the page says what was read and what was not');
assert.ok(section.includes('legal review') && section.includes('not legal advice'), 'legal review, not legal advice');
assert.ok(!/\d+[.,]\d+ ?%/.test(section), 'no rate or limit copied from the sources');
const links = section.match(/\]\(https:\/\/[^)]+\)/g) || [];
assert.ok(links.length >= 7, 'the sources are linked');
assert.ok(links.every(l => /^\]\(https:\/\/(www\.sbs\.gob\.pe|intranet2\.sbs\.gob\.pe|www\.bcrp\.gob\.pe|www\.gob\.pe|busquedas\.elperuano\.pe)\//.test(l)), 'all links go to official domains');
assert.ok(doc.includes('not legal advice') && doc.includes('`--cap`'));
console.log('OK (credit b2b vehicle)');
