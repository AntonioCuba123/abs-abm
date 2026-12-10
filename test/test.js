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

// Precio medio (WTP simulado 30-80): compra quien tiene WTP >= precio, ~60% a $50
const mid = avgPmf(50);
assert.ok(mid >= 50 && mid <= 70, `PMF medio a $50 fuera de rango: ${mid.toFixed(1)}`);

// Un precio por debajo del WTP de todos NO desalienta la compra
assert.strictEqual(avgPmf(5, 50), 100, 'a $5 todos (WTP >= $30) deberían comprar');
assert.ok(avgPmf(99) < 5, 'PMF a $99 debería ser ~0');

// Monotonía: subir el precio nunca sube el PMF (la demanda no crece con el precio)
const curve = [5, 29, 40, 50, 60, 70, 80, 99].map(p => avgPmf(p, 200));
for (let i = 1; i < curve.length; i++) {
  assert.ok(curve[i] <= curve[i - 1] + 3, `PMF no debería subir con el precio: ${curve.map(v => v.toFixed(0)).join(' -> ')}`);
}

// Clientes con WTP mucho mayor que el precio compran (antes: 0 compradores)
const rich = runAbsSimulation({ price: 30, wtpRange: [80, 100], numAgents: 100, seed: 1 });
assert.strictEqual(rich.buyCount, 100);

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
