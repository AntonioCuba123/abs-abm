// docs/credit-hybrid.md: the page must not claim superiority or prediction, its links and commands must be real.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const root = path.join(__dirname, '..');
const page = fs.readFileSync(path.join(root, 'docs', 'credit-hybrid.md'), 'utf8');

// It says what it does not do
for (const t of ['does not claim to be better than a scoring model', 'does not predict who will default', 'It does not score applicants', 'It does not predict', 'no out-of-time validation']) {
  assert.ok(page.toLowerCase().includes(t.toLowerCase()), `must say: ${t}`);
}
// It does not claim the opposite
// (the page may say it does NOT claim to be better; it must not say it is)
for (const bad of [/outperform/i, /more accurate than/i, /beats? (the )?scor/i, /replaces? (the )?scor/i, /superior/i, /\b(is|are) better than/i]) {
  assert.ok(!bad.test(page), `must not match ${bad}`);
}
assert.ok(!/[\u2600-\u27bf\u{1F000}-\u{1FFFF}\ufe0f]/u.test(page), 'no icons in the docs');

// Every relative link resolves
for (const m of page.matchAll(/\]\(([^)#]+\.md)\)/g)) assert.ok(fs.existsSync(path.join(root, 'docs', m[1])), `link ${m[1]}`);
// It is reachable from the index and from the credit guide
assert.ok(fs.readFileSync(path.join(root, 'docs', 'README.md'), 'utf8').includes('(credit-hybrid.md)'));
assert.ok(fs.readFileSync(path.join(root, 'docs', 'credit.md'), 'utf8').includes('(credit-hybrid.md)'));

// The options it names exist in the CLI
const help = spawnSync(process.execPath, [path.join(root, 'src', 'credit-cli.js'), '--help'], { encoding: 'utf8' }).stdout;
for (const o of ['--max-pd', '--scenario', 'stress', 'calibrate']) assert.ok(help.includes(o), `${o} is in the help`);
// The stress command it suggests runs
const r = spawnSync(process.execPath, [path.join(root, 'src', 'credit-cli.js'), 'stress', '15', '45', '--step', '5', '--seed', '1', '--scenarios', 'adverse', '--scenario', 'worse-scores:pd=x1.5', '--no-color'], { encoding: 'utf8' });
assert.strictEqual(r.status, 0, r.stderr);
assert.ok(r.stdout.includes('worse-scores'));

console.log('OK (credit hybrid page)');
