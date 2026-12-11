// `abs practice`: every lesson runs, and what each lesson tells the user is true of the engine's output.
const assert = require('assert');
const path = require('path');
const { spawnSync } = require('child_process');
const { LESSONS } = require('../src/cli/lessons');

const root = path.join(__dirname, '..', 'src');
const run = (file, args, env = {}) => spawnSync(process.execPath, [path.join(root, file), ...args], {
  encoding: 'utf8',
  env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env }
});
const tool = l => ((l.tool || 'abs') === 'abs' ? 'cli.js' : 'credit-cli.js');
const out = (l, args) => { const r = run(tool(l), [...args, '--no-color'], { ABS_NO_TIPS: '1' }); assert.strictEqual(r.status, 0, `${args.join(' ')}: ${r.stderr}`); return r.stdout; };
const num = (text, re) => Number(text.match(re)[1].replace(/,/g, ''));

// ---- The index and the lessons ----
const idx = run('cli.js', ['practice']);
assert.strictEqual(idx.status, 0);
assert.strictEqual(LESSONS.length, 8);
LESSONS.forEach((l, i) => assert.ok(idx.stdout.includes(`${i + 1}. ${l.title}`), `index lists lesson ${i + 1}`));
assert.ok(!idx.stderr.includes('Tip:'), 'no tip line in practice');

const MARKER = ['PMF Score: 60%', 'Price that maximizes profit', 'Best worst case', 'P10', 'Feature impact', 'LTV/CAC', 'Best rate by profit', 'Mismatch'];
LESSONS.forEach((l, i) => {
  const r = run('cli.js', ['practice', String(i + 1)]);
  assert.strictEqual(r.status, 0, `lesson ${i + 1} runs: ${r.stderr}`);
  for (const part of [`LESSON ${i + 1} OF 8`, 'HOW TO READ IT', 'NOW YOU TRY', 'THE TRAP', MARKER[i]]) assert.ok(r.stdout.includes(part), `lesson ${i + 1} shows ${part}`);
  assert.ok(r.stdout.includes('$ ' + (l.tool || 'abs') + ' '), 'the lesson prints the command it runs');
  assert.ok(!r.stderr.includes('Tip:'));
  for (const t of l.tryIt) out(l, t.cmd); // every variation the lesson suggests must run
});

// ---- What the lessons claim is what the engine does ----
const L = n => LESSONS[n - 1];
// 1: above the range nobody buys, at the bottom everybody does
assert.ok(out(L(1), L(1).tryIt[0].cmd).includes('PMF Score: 0%'));
assert.ok(out(L(1), L(1).tryIt[1].cmd).includes('PMF Score: 100%'));
// 2: a higher unit cost moves the best-profit price up; a range that starts too high warns about the edge
const best = o => num(o, /Price that maximizes profit: +\$([\d.]+)/);
assert.ok(best(out(L(2), L(2).tryIt[0].cmd)) > best(out(L(2), L(2).cmd)), 'higher cost, higher best price');
assert.ok(out(L(2), L(2).tryIt[1].cmd).includes('The optimum is at an end of the evaluated range'));
// 3: the safe price is stated, and a pessimistic scenario changes the worst case
const safe = o => num(o, /Best worst case: \$([\d.]+)/);
assert.notStrictEqual(safe(out(L(3), L(3).tryIt[0].cmd)), safe(out(L(3), L(3).cmd)), 'a pessimistic scenario moves the best worst case');
// 4: more customers per group narrow the P10-P90 spread
const spread = o => { const m = o.match(/P10 ([\d.]+)% · P50 [\d.]+% · P90 ([\d.]+)%/); return Number(m[2]) - Number(m[1]); };
assert.ok(spread(out(L(4), L(4).tryIt[0].cmd)) < spread(out(L(4), L(4).cmd)), 'a bigger sample narrows the spread');
// 5: a must-have lowers who buys
const pmf = o => num(o, /PMF Score: ([\d.]+)%/);
const withMust = L(5).tryIt[0].cmd;
const without = withMust.filter((x, i) => x !== '--must-have' && withMust[i - 1] !== '--must-have');
assert.ok(pmf(out(L(5), withMust)) < pmf(out(L(5), without)), 'a must-have shrinks who buys, versus the same command without it');
// 6: more churn, worse LTV/CAC
const ltv = o => num(o, /LTV\/CAC ([\d.]+)/);
assert.ok(ltv(out(L(6), L(6).tryIt[0].cmd)) < ltv(out(L(6), L(6).cmd)), 'more churn, lower LTV/CAC');
// 7: a higher cost of funds moves the best rate up; the best rate is inside the range (not at the edge)
const rate = o => num(o, /Best rate by profit: ([\d.]+)%/);
const base7 = out(L(7), L(7).cmd);
assert.ok(rate(out(L(7), L(7).tryIt[0].cmd)) > rate(base7), 'higher funding cost, higher best rate');
assert.ok(!base7.includes('WARNING: the optimum is at the edge'), 'lesson 7 shows an interior optimum');
// 8: a lower WTP range agrees with what happened
assert.ok(out(L(8), L(8).tryIt[0].cmd).includes('Consistent'));
assert.ok(out(L(8), L(8).cmd).includes('Mismatch'));

// ---- Safety of the command ----
assert.strictEqual(run('cli.js', ['practice', '0']).status, 1);
assert.strictEqual(run('cli.js', ['practice', '9']).status, 1);
assert.strictEqual(run('cli.js', ['practice', 'x']).status, 1);
assert.strictEqual(run('cli.js', ['practice', '1', '2']).status, 1);
assert.strictEqual(run('cli.js', ['practice', '--format', 'json']).status, 1, 'practice is for people');
// Piped output has no escape codes; forced color is green; the lesson text and the command output both get painted
assert.ok(!run('cli.js', ['practice', '2']).stdout.includes('\x1b['));
const colored = run('cli.js', ['practice', '2'], { FORCE_COLOR: '1' }).stdout;
assert.ok(colored.includes('\x1b[32m') && colored.includes('\x1b[1;92m'));

console.log('OK (practice, 8 lessons)');
