// Tests deterministas en lo esencial: la simulación es aleatoria, así que se
// comprueban promedios sobre muchas corridas y la forma del resultado.
const assert = require('assert');
const { quickValidate, runAbsSimulation, sweepPrices, createRng, shuffle } = require('../src/simulation');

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

// Features: ahora SÍ afectan al PMF
const ALL = ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'];
const pmfWith = (featuresOffered, extra = {}, seed = 11) =>
  runAbsSimulation({ price: 49, numAgents: 100, seed, featuresOffered, ...extra }).pmfScore;

// Sin declarar features => solo precio (idéntico a ofrecer todo el catálogo)
assert.strictEqual(pmfWith(undefined), pmfWith(ALL), 'sin features declaradas = solo precio');
// Ninguna feature útil => nadie compra, aunque el precio sea bajo
assert.strictEqual(runAbsSimulation({ price: 5, numAgents: 50, seed: 3, featuresOffered: ['X', 'Y'] }).pmfScore, 0);
assert.strictEqual(runAbsSimulation({ price: 5, numAgents: 50, seed: 3, featuresOffered: [] }).pmfScore, 0);
// Más features cubiertas nunca baja el PMF (misma semilla => mismos agentes)
const growing = [1, 2, 3, 4, 5].map(n => pmfWith(ALL.slice(0, n)));
for (let i = 1; i < growing.length; i++) {
  assert.ok(growing[i] >= growing[i - 1], `más features no debería bajar el PMF: ${growing.join(' -> ')}`);
}
assert.ok(growing[0] < growing[4], 'ofrecer 1 feature debe vender menos que ofrecer las 5');
// Exigir más cobertura nunca sube el PMF
const cov = [0, 0.5, 1].map(c => pmfWith(['Feature A', 'Feature B'], { minFeatureCoverage: c }));
assert.ok(cov[0] >= cov[1] && cov[1] >= cov[2], `más cobertura exigida no debería subir el PMF: ${cov.join(' -> ')}`);
assert.strictEqual(cov[0], pmfWith(undefined), 'cobertura mínima 0 = ignorar features');
assert.throws(() => runAbsSimulation({ price: 49, minFeatureCoverage: 1.5 }), RangeError);
assert.throws(() => runAbsSimulation({ price: 49, featuresOffered: 'Feature A' }), TypeError);

// no-buy real: crece con el precio, y las tres categorías suman el total
const cheap = quickValidate(30, 15, {}, { seed: 21 });
const pricey = quickValidate(99, 15, {}, { seed: 21 });
const absurd = quickValidate(500, 15, {}, { seed: 21 });
assert.strictEqual(cheap.noBuyCount, 0, 'a $30 nadie debería rechazar');
assert.ok(pricey.noBuyCount > cheap.noBuyCount, 'a $99 debería haber no-buy');
assert.strictEqual(absurd.noBuyCount, absurd.totalAgents, 'a $500 todos rechazan');
for (const x of [cheap, pricey, absurd]) assert.strictEqual(x.buyCount + x.maybeCount + x.noBuyCount, x.totalAgents);
// Faltan demasiadas features => no-buy aunque el precio sea bajo
const noFeat = runAbsSimulation({ price: 5, numAgents: 50, seed: 4, featuresOffered: ['X'] });
assert.strictEqual(noFeat.noBuyCount, 50);
// buyCount (y por tanto el PMF) no depende de la regla de maybe/no-buy
assert.strictEqual(pricey.pmfScore, pricey.buyCount / pricey.totalAgents * 100);

// Quality Score acotado en [0, 100] para cualquier precio y con o sin features
for (const price of [0.01, 1, 5, 30, 49, 99, 500, 1e6]) {
  for (const featuresOffered of [undefined, [], ['Feature A'], ALL]) {
    const { qualityScore } = runAbsSimulation({ price, featuresOffered, numAgents: 30, seed: 8 });
    assert.ok(qualityScore >= 0 && qualityScore <= 100, `qualityScore fuera de rango (${qualityScore}) a $${price}`);
  }
}
// Mejor ajuste: precio igual al WTP de todos + todas las features => ~100
const perfect = runAbsSimulation({ price: 50, wtpRange: [49.99, 50.01], numAgents: 30, seed: 1, featuresOffered: ALL, minFeatureCoverage: 0 });
assert.ok(perfect.qualityScore > 95, `ajuste perfecto debería rondar 100: ${perfect.qualityScore}`);

// Mezclado uniforme (Fisher-Yates): cada elemento queda primero ~20%
const rngU = createRng(123);
const first = {};
const N = 50000;
for (let i = 0; i < N; i++) { const f = shuffle(ALL, rngU)[0]; first[f] = (first[f] || 0) + 1; }
for (const f of ALL) {
  const pct = first[f] / N * 100;
  assert.ok(pct > 18.5 && pct < 21.5, `mezclado no uniforme: ${f} primero ${pct.toFixed(1)}%`);
}
assert.deepStrictEqual([...shuffle(ALL, createRng(1))].sort(), [...ALL].sort(), 'shuffle conserva los elementos');

// Economía: ingreso y ganancia esperados por cliente potencial
const eco = runAbsSimulation({ price: 49, numAgents: 40, seed: 5, unitCost: 20 });
assert.strictEqual(eco.expectedRevenue, Math.round(49 * eco.buyCount / 40 * 100) / 100);
assert.strictEqual(eco.expectedProfit, Math.round((49 - 20) * eco.buyCount / 40 * 100) / 100);
assert.ok(!('expectedProfit' in runAbsSimulation({ price: 49, seed: 5 })), 'sin unitCost no hay expectedProfit');
assert.strictEqual(runAbsSimulation({ price: 15, unitCost: 20, seed: 5 }).expectedProfit, -5, 'vender bajo el costo pierde dinero');
// El precio que maximiza la ganancia sube con el costo (WTP uniforme: ~(80 + costo) / 2)
const bestPrice = (cost) => {
  let best = { price: 0, value: -Infinity };
  for (let price = 30; price <= 80; price += 2) {
    let v = 0;
    for (let i = 0; i < 100; i++) v += quickValidate(price, 15, {}, { seed: i, unitCost: cost }).expectedProfit;
    if (v > best.value) best = { price, value: v };
  }
  return best.price;
};
const opt0 = bestPrice(0), opt20 = bestPrice(20), opt30 = bestPrice(30);
assert.ok(opt20 >= opt0 + 6, `el precio óptimo debería subir con el costo: ${opt0} -> ${opt20}`);
assert.ok(opt30 >= opt20, `y no bajar al subir más el costo: ${opt20} -> ${opt30}`);

// Validación de entradas
for (const bad of [{ price: -1 }, { price: 0 }, { price: NaN }, { numAgents: 0 }, { numAgents: 2.5 }, { numAgents: -3 },
                   { tolerance: -1 }, { unitCost: -1 }, { unitCost: NaN }]) {
  assert.throws(() => runAbsSimulation(bad), RangeError, `debería rechazar ${JSON.stringify(bad)}`);
}

// Barrido de precios
const sw = sweepPrices({ minPrice: 20, maxPrice: 100, step: 5, runs: 60, unitCost: 20 });
assert.strictEqual(sw.points.length, 17);
assert.deepStrictEqual(sw.points.map(p => p.price), [...Array(17)].map((_, i) => 20 + i * 5));
assert.deepStrictEqual(sw, sweepPrices({ minPrice: 20, maxPrice: 100, step: 5, runs: 60, unitCost: 20 }), 'el barrido es reproducible');
for (let i = 1; i < sw.points.length; i++) {
  // mismas semillas en todos los precios => mismos agentes => el PMF nunca sube con el precio
  assert.ok(sw.points[i].pmfScore <= sw.points[i - 1].pmfScore, `PMF subió de $${sw.points[i - 1].price} a $${sw.points[i].price}`);
}
for (const p of sw.points) {
  assert.ok(Math.abs(p.expectedRevenue - p.price * p.pmfScore / 100) < 0.02, `ingreso inconsistente a $${p.price}`);
  assert.ok(Math.abs(p.expectedProfit - (p.price - 20) * p.pmfScore / 100) < 0.02, `ganancia inconsistente a $${p.price}`);
}
assert.ok(sw.best.profit.price >= sw.best.revenue.price + 5, `óptimo por ganancia (${sw.best.profit.price}) debería superar al de ingreso (${sw.best.revenue.price})`);
assert.ok(sw.points.every(p => p.expectedProfit <= sw.best.profit.expectedProfit && p.expectedRevenue <= sw.best.revenue.expectedRevenue));
assert.ok(sw.plateau.metric === 'expectedProfit' && sw.plateau.min <= sw.best.profit.price && sw.best.profit.price <= sw.plateau.max);
const swNoCost = sweepPrices({ minPrice: 30, maxPrice: 70, step: 5, runs: 30 });
assert.ok(!('best' in swNoCost && 'profit' in swNoCost.best) && swNoCost.points.every(p => !('expectedProfit' in p)), 'sin costo no hay ganancia');
assert.strictEqual(swNoCost.plateau.metric, 'expectedRevenue');
// Con WTP más alto el óptimo se desplaza
const swHigh = sweepPrices({ minPrice: 100, maxPrice: 400, step: 25, runs: 40, wtpRange: [100, 300], unitCost: 150 });
assert.ok(swHigh.best.profit.price >= 200 && swHigh.best.profit.price <= 250, `óptimo ~(300+150)/2: ${swHigh.best.profit.price}`);
for (const bad of [{ minPrice: 0, maxPrice: 5 }, { minPrice: 5, maxPrice: 5 }, { minPrice: 1, maxPrice: 9, step: 0 },
                   { minPrice: 1, maxPrice: 9, runs: 0 }, { minPrice: 1, maxPrice: 9, runs: 1.5 }, { minPrice: 1, maxPrice: 9999, step: 1 }, {}]) {
  assert.throws(() => sweepPrices(bad), RangeError, `debería rechazar ${JSON.stringify(bad)}`);
}

// Barrido: los precios conservan la precisión de las entradas (hallazgo de revisión)
assert.deepStrictEqual(sweepPrices({ minPrice: 0.001, maxPrice: 0.004, step: 0.001, runs: 2 }).points.map(p => p.price), [0.001, 0.002, 0.003, 0.004]);
assert.deepStrictEqual(sweepPrices({ minPrice: 0.014, maxPrice: 0.016, step: 0.001, runs: 1 }).points.map(p => p.price), [0.014, 0.015, 0.016]);
assert.deepStrictEqual(sweepPrices({ minPrice: 0.1, maxPrice: 0.5, step: 0.1, runs: 1 }).points.map(p => p.price), [0.1, 0.2, 0.3, 0.4, 0.5]);
assert.deepStrictEqual(sweepPrices({ minPrice: 1e-7, maxPrice: 4e-7, step: 1e-7, runs: 1 }).points.map(p => p.price), [1e-7, 2e-7, 3e-7, 4e-7]);
const tiny = sweepPrices({ minPrice: 0.001, maxPrice: 0.004, step: 0.001, runs: 5 });
assert.ok(tiny.points.every(p => p.expectedRevenue > 0), 'el ingreso sub-centavo no debe redondearse a 0');
for (const p of sw.points) assert.ok(p.price >= 20 && p.price <= 100, 'los precios quedan dentro del rango pedido');

// CLI del barrido: avisa cuando el último precio evaluado no llega al máximo pedido
const { execFileSync } = require('child_process');
const cli = (...a) => execFileSync(process.execPath, [require('path').join(__dirname, '..', 'src', 'cli.js'), ...a], { encoding: 'utf8' });
const uneven = cli('sweep', '20', '39', '--step', '10');
assert.ok(uneven.includes('el último precio evaluado es $30 (pediste hasta $39)'), 'debe avisar que el último precio evaluado es $30');
assert.ok(uneven.includes('extremo del rango evaluado'), 'el óptimo en el último precio evaluado debe avisar de extremo');
const interior = cli('sweep', '20', '100', '--step', '10', '--cost', '20');
assert.ok(!interior.includes('extremo del rango'), 'un óptimo interior no debe avisar de extremo');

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
