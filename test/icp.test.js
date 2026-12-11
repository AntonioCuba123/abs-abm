// The README section "Define who you sell to (ICP)" quotes these behaviors: this test keeps it honest.
const assert = require('assert');
const { runMonteCarlo } = require('../src/simulation');

const F = ['Gestión de inventario', 'Optimización de rutas', 'Pedidos a proveedores', 'Reporte de mermas'];
const mean = (persona, featuresOffered, price = 99) =>
  runMonteCarlo({ price, tolerance: 12, runs: 200, seed: 1, numAgents: 30, persona, featuresOffered }).pmfScore.mean;
const icp = { wtpRange: [50, 150], featuresNeeded: F };

assert.strictEqual(mean({}, F), 0, 'the default market ($30-$80) buys nothing at $99');
const full = mean(icp, F);
assert.ok(full > 45 && full < 58, `ICP with full coverage should be near 52%: ${full}`);
assert.strictEqual(mean(icp, F.slice(0, 2)), full, 'covering half of the needed features is enough to buy');
assert.strictEqual(mean(icp, F.slice(0, 1)), 0, 'covering a quarter of the needed features buys nothing');

// toleranceMultiplier only splits non-buyers between "maybe" and "no-buy": the PMF does not move
for (const m of [0.5, 2]) assert.strictEqual(mean({ ...icp, toleranceMultiplier: m }, F), full, 'toleranceMultiplier must not change the PMF');

// Naming fewer features must not lower the PMF: the ICP needs exactly what it names (no padding with catalog features)
for (const n of [1, 2, 3]) {
  const fewer = mean({ wtpRange: [50, 150], featuresNeeded: F.slice(0, n) }, F.slice(0, n));
  assert.strictEqual(fewer, full, `naming ${n} feature(s) and offering them all should match naming 4: ${fewer} vs ${full}`);
}

// Higher price, fewer buyers (same ICP)
assert.ok(mean(icp, F, 79) > full && full > mean(icp, F, 129), 'PMF must fall as the price rises');

console.log('OK (icp)');
