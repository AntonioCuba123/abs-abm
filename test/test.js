// Tests deterministas en lo esencial: la simulación es aleatoria, así que se
// comprueban promedios sobre muchas corridas y la forma del resultado.
const assert = require('assert');
const { quickValidate, runAbsSimulation, createRng } = require('../src/simulation');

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

// Reproducibilidad: misma semilla => mismo resultado; semillas distintas => distinto
const s1 = quickValidate(49, 15, {}, { seed: 7 });
const s2 = quickValidate(49, 15, {}, { seed: 7 });
assert.deepStrictEqual(s1, s2, 'misma semilla debe dar resultado idéntico');
const r1 = createRng(1), r2 = createRng(1);
assert.strictEqual(r1(), r2());
const distinct = new Set([1, 2, 3, 4, 5].map(sd => quickValidate(49, 15, {}, { seed: sd }).pmfScore));
assert.ok(distinct.size > 1, 'semillas distintas deberían variar el resultado');

// Features: ofrecer las que los agentes necesitan reduce la desviación de features
const dflt = quickValidate(49, 15, {}, { seed: 11 });
const fit = quickValidate(49, 15, {}, { seed: 11, featuresOffered: ['Feature A', 'Feature B'] });
assert.ok(fit.avgFeaturesDeviation < dflt.avgFeaturesDeviation, 'las features propias deben afectar el resultado');

// WTP configurable: persona.wtpRange se respeta y config.wtpRange tiene prioridad
const avgWith = (price, persona, extra = {}, runs = 200) => {
  let t = 0;
  for (let i = 0; i < runs; i++) t += quickValidate(price, 15, persona, { seed: 500 + i, ...extra }).pmfScore;
  return t / runs;
};
assert.strictEqual(avgWith(150, {}), 0, 'a $150 con WTP por defecto no debería vender');
assert.ok(avgWith(150, { wtpRange: [100, 300] }) > 5, 'persona.wtpRange debe afectar el resultado');
const viaConfig = runAbsSimulation({ price: 150, wtpRange: [100, 300], persona: { wtpRange: [1, 2] }, seed: 9 });
const viaOnlyConfig = runAbsSimulation({ price: 150, wtpRange: [100, 300], seed: 9 });
assert.deepStrictEqual(viaConfig, viaOnlyConfig, 'config.wtpRange tiene prioridad sobre persona.wtpRange');
assert.throws(() => quickValidate(49, 15, { wtpRange: [80, 30] }), RangeError);
assert.throws(() => quickValidate(49, 15, { wtpRange: [5, 5] }), RangeError);

console.log(`OK (PMF medio a $50: ${mid.toFixed(1)}%)`);
