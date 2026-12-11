// Green terminal style: only when it is safe, and never in what scripts and agents read.
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');

const cli = path.join(__dirname, '..', 'src', 'cli.js');
const credit = path.join(__dirname, '..', 'src', 'credit-cli.js');
const run = (file, args, env = {}) => spawnSync(process.execPath, [file, ...args], {
  encoding: 'utf8',
  env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env } // no NO_COLOR / FORCE_COLOR unless the test sets it
});
const ESC = '\x1b[';
const price = ['5', '--wtp', '3,8', '--seed', '1'];
const rates = ['15', '40', '--step', '5', '--agents', '200', '--runs', '2', '--seed', '1'];

// Piped (not a terminal): byte-for-byte plain text
for (const [f, a] of [[cli, price], [credit, rates], [cli, ['--help']], [credit, ['--help']]]) {
  const r = run(f, a);
  assert.ok(!r.stdout.includes(ESC) && !r.stderr.includes(ESC), `piped output must have no escape codes: ${path.basename(f)} ${a[0]}`);
}
// The banner is for people: not printed when piped
assert.ok(!run(cli, ['--help']).stdout.includes('|_|'), 'no banner when piped');

// Forced color: green text, brighter optimum markers, banner in the help
const colored = run(credit, rates, { FORCE_COLOR: '1' }).stdout;
assert.ok(colored.includes(`${ESC}32m`), 'green text');
assert.ok(colored.includes(`${ESC}1;92m<- max`), 'the optimum marker is bright green');
assert.ok(run(cli, ['--help'], { FORCE_COLOR: '1' }).stdout.includes('|_|'), 'banner in the help on a terminal');
assert.ok(run(cli, price, { FORCE_COLOR: '1' }).stdout.includes(`${ESC}1;92mPMF Score`), 'the PMF line stands out');
assert.ok(run(cli, [...price, '--color']).stdout.includes(ESC), '--color forces it without a terminal');

// Switches: NO_COLOR and --no-color win over forcing
assert.ok(!run(cli, price, { FORCE_COLOR: '1', NO_COLOR: '1' }).stdout.includes(ESC), 'NO_COLOR wins');
assert.ok(!run(cli, [...price, '--no-color'], { FORCE_COLOR: '1' }).stdout.includes(ESC), '--no-color wins');
// ...and they are the same text, not a different output
assert.strictEqual(run(cli, [...price, '--no-color'], { FORCE_COLOR: '1' }).stdout, run(cli, price).stdout);

// Machine-readable output is never colored, even when forced; stdout stays valid JSON
for (const [f, a] of [[cli, [...price, '--format', 'json']], [credit, [...rates, '--format', 'json']]]) {
  const r = run(f, a, { FORCE_COLOR: '1' });
  assert.ok(!r.stdout.includes(ESC) && !r.stderr.includes(ESC), 'json is never colored');
  JSON.parse(r.stdout);
}
const csv = run(cli, ['sweep', '3', '8', '--step', '1', '--wtp', '3,8', '--seed', '1', '--runs', '3', '--format', 'csv'], { FORCE_COLOR: '1' });
assert.ok(!csv.stdout.includes(ESC), 'csv is never colored');

// Errors keep their exit code and message
const bad = run(cli, ['--bogus'], { FORCE_COLOR: '1' });
assert.strictEqual(bad.status, 1);
assert.ok(bad.stderr.includes('Unknown option: --bogus'));

// The help is organized in sections, and every option is still documented
const help = run(cli, ['--help']).stdout;
for (const h of ['COMMANDS', 'FEATURES', 'COMPETITION', 'YOUR BUSINESS', 'RUN AND OUTPUT', 'EXAMPLES']) assert.ok(help.includes(`\n${h}`), `help section ${h}`);
for (const f of ['--wtp', '--features', '--cost', '--churn', '--seed', '--format', '--no-color', '--tolerance-pct', '--wtp-by-coverage']) assert.ok(help.includes(f), `${f} documented`);

console.log('OK (style)');
