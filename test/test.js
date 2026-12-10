// Tests deterministas en lo esencial: la simulación es aleatoria, así que se
// comprueban promedios sobre muchas corridas y la forma del resultado.
const assert = require('assert');
const { quickValidate, runAbsSimulation } = require('../src/simulation');

const avgPmf = (price, runs = 300) => {
  let s = 0;
  for (let i = 0; i < runs; i++) s += quickValidate(price).pmfScore;
  return s / runs;
};

// Forma del resultado
const r = runAbsSimulation({ price: 49, featuresOffered: ['Feature A'], numAgents: 20 });
assert.strictEqual(r.totalAgents, 20);
assert.strictEqual(r.buyCount + r.maybeCount + r.noBuyCount, 20);
assert.ok(r.pmfScore >= 0 && r.pmfScore <= 100);

// Precio razonable (WTP simulado 30-80) => PMF medio
const mid = avgPmf(50);
assert.ok(mid >= 45 && mid <= 70, `PMF medio a $50 fuera de rango: ${mid.toFixed(1)}`);

// Extremos => PMF bajo
assert.ok(avgPmf(5) < 5, 'PMF a $5 debería ser ~0');
assert.ok(avgPmf(99) < 15, 'PMF a $99 debería ser bajo');

console.log(`OK (PMF medio a $50: ${mid.toFixed(1)}%)`);
