// The command line stays organized: small modules, a thin entry point, one file per command.
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'src');
const lines = f => fs.readFileSync(f, 'utf8').split('\n').length;
assert.ok(lines(path.join(src, 'cli.js')) <= 10, 'src/cli.js is only the entry point');
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const modules = walk(path.join(src, 'cli')).filter(f => f.endsWith('.js'));
assert.ok(modules.length >= 10);
for (const f of modules) assert.ok(lines(f) <= 300, `${path.relative(src, f)} has ${lines(f)} lines: split it before it grows back into one big file`);
// every command in the dispatch table has its file, and exports a function
const main = fs.readFileSync(path.join(src, 'cli', 'main.js'), 'utf8');
const names = [...main.matchAll(/require\('\.\/commands\/(\w+)'\)/g)].map(m => m[1]);
for (const n of ['survey', 'check', 'impact', 'experiment', 'learn', 'sweep', 'practice', 'price']) {
  assert.ok(names.includes(n), `${n} is dispatched`);
  assert.strictEqual(typeof require(path.join(src, 'cli', 'commands', n)), 'function', `${n} exports a function`);
}
console.log('OK (structure)');
