// Essentially deterministic tests: the simulation is random, so we
// comprueban promedios sobre muchas corridas y la forma del resultado.
const assert = require('assert');
const { quickValidate, runAbsSimulation, runMonteCarlo, sweepPrices, sensitivitySweep, checkObserved, computeEconomics, summarizeWtp, UserAgent, createRng, shuffle } = require('../src/simulation');
const { parseWtpCsv, parseGaborGranger, parseVanWestendorp } = require('../src/data');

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
assert.ok(mid >= 50 && mid <= 70, `Mean PMF at $50 fuera de rango: ${mid.toFixed(1)}`);

// Un precio por debajo del WTP de todos NO desalienta la compra
assert.strictEqual(avgPmf(5, 50), 100, 'at $5 everyone (WTP >= $30) should buy');
assert.ok(avgPmf(99) < 5, 'PMF at $99 should be ~0');

// Monotonicity: raising the price never raises the PMF (demand does not grow with price)
const curve = [5, 29, 40, 50, 60, 70, 80, 99].map(p => avgPmf(p, 200));
for (let i = 1; i < curve.length; i++) {
  assert.ok(curve[i] <= curve[i - 1] + 3, `PMF should not rise with price: ${curve.map(v => v.toFixed(0)).join(' -> ')}`);
}

// Clientes con WTP mucho mayor que el precio compran (antes: 0 compradores)
const rich = runAbsSimulation({ price: 30, wtpRange: [80, 100], numAgents: 100, seed: 1 });
assert.strictEqual(rich.buyCount, 100);

// Reproducibilidad: misma semilla => mismo resultado; semillas distintas => distinto
const s1 = quickValidate(49, 15, {}, { seed: 7 });
const s2 = quickValidate(49, 15, {}, { seed: 7 });
assert.deepStrictEqual(s1, s2, 'same seed must give an identical result');
const r1 = createRng(1), r2 = createRng(1);
assert.strictEqual(r1(), r2());
const distinct = new Set([1, 2, 3, 4, 5].map(sd => quickValidate(49, 15, {}, { seed: sd }).pmfScore));
assert.ok(distinct.size > 1, 'different seeds should vary the result');

// Features: they DO affect the PMF
const ALL = ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'];
const pmfWith = (featuresOffered, extra = {}, seed = 11) =>
  runAbsSimulation({ price: 49, numAgents: 100, seed, featuresOffered, ...extra }).pmfScore;

// No features declared => price only (same as offering the whole catalog)
assert.strictEqual(pmfWith(undefined), pmfWith(ALL), 'sin features declaradas = solo precio');
// No useful feature => nobody buys, even at a low price
assert.strictEqual(runAbsSimulation({ price: 5, numAgents: 50, seed: 3, featuresOffered: ['X', 'Y'] }).pmfScore, 0);
assert.strictEqual(runAbsSimulation({ price: 5, numAgents: 50, seed: 3, featuresOffered: [] }).pmfScore, 0);
// Covering more features never lowers the PMF (same seed => same agents)
const growing = [1, 2, 3, 4, 5].map(n => pmfWith(ALL.slice(0, n)));
for (let i = 1; i < growing.length; i++) {
  assert.ok(growing[i] >= growing[i - 1], `more features should not lower the PMF: ${growing.join(' -> ')}`);
}
assert.ok(growing[0] < growing[4], 'ofrecer 1 feature debe vender menos que ofrecer las 5');
// Requiring more coverage never raises the PMF
const cov = [0, 0.5, 1].map(c => pmfWith(['Feature A', 'Feature B'], { minFeatureCoverage: c }));
assert.ok(cov[0] >= cov[1] && cov[1] >= cov[2], `more required coverage should not raise the PMF: ${cov.join(' -> ')}`);
assert.strictEqual(cov[0], pmfWith(undefined), 'minimum coverage 0 = ignore features');
assert.throws(() => runAbsSimulation({ price: 49, minFeatureCoverage: 1.5 }), RangeError);
assert.throws(() => runAbsSimulation({ price: 49, featuresOffered: 'Feature A' }), TypeError);

// real no-buy: grows with price, and the three categories add up to the total
const cheap = quickValidate(30, 15, {}, { seed: 21 });
const pricey = quickValidate(99, 15, {}, { seed: 21 });
const absurd = quickValidate(500, 15, {}, { seed: 21 });
assert.strictEqual(cheap.noBuyCount, 0, 'at $30 nobody should refuse');
assert.ok(pricey.noBuyCount > cheap.noBuyCount, 'at $99 there should be no-buy');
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
assert.ok(perfect.qualityScore > 95, `a perfect fit should be around 100: ${perfect.qualityScore}`);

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

// Economics: expected revenue and profit per potential customer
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
assert.ok(opt20 >= opt0 + 6, `the optimal price should rise with cost: ${opt0} -> ${opt20}`);
assert.ok(opt30 >= opt20, `and not fall when cost rises further: ${opt20} -> ${opt30}`);

// Input validation
for (const bad of [{ price: -1 }, { price: 0 }, { price: NaN }, { numAgents: 0 }, { numAgents: 2.5 }, { numAgents: -3 },
                   { tolerance: -1 }, { unitCost: -1 }, { unitCost: NaN }]) {
  assert.throws(() => runAbsSimulation(bad), RangeError, `should reject ${JSON.stringify(bad)}`);
}

// Barrido de precios
const sw = sweepPrices({ minPrice: 20, maxPrice: 100, step: 5, runs: 60, unitCost: 20 });
assert.strictEqual(sw.points.length, 17);
assert.deepStrictEqual(sw.points.map(p => p.price), [...Array(17)].map((_, i) => 20 + i * 5));
assert.deepStrictEqual(sw, sweepPrices({ minPrice: 20, maxPrice: 100, step: 5, runs: 60, unitCost: 20 }), 'el barrido es reproducible');
for (let i = 1; i < sw.points.length; i++) {
  // mismas semillas en todos los precios => mismos agentes => el PMF nunca sube con el precio
  assert.ok(sw.points[i].pmfScore <= sw.points[i - 1].pmfScore, `PMF rose from $${sw.points[i - 1].price} to $${sw.points[i].price}`);
}
for (const p of sw.points) {
  assert.ok(Math.abs(p.expectedRevenue - p.price * p.pmfScore / 100) < 0.02, `ingreso inconsistente a $${p.price}`);
  assert.ok(Math.abs(p.expectedProfit - (p.price - 20) * p.pmfScore / 100) < 0.02, `ganancia inconsistente a $${p.price}`);
}
assert.ok(sw.best.profit.price >= sw.best.revenue.price + 5, `profit optimum (${sw.best.profit.price}) should exceed the revenue optimum (${sw.best.revenue.price})`);
assert.ok(sw.points.every(p => p.expectedProfit <= sw.best.profit.expectedProfit && p.expectedRevenue <= sw.best.revenue.expectedRevenue));
assert.ok(sw.plateau.metric === 'expectedProfit' && sw.plateau.min <= sw.best.profit.price && sw.best.profit.price <= sw.plateau.max);
const swNoCost = sweepPrices({ minPrice: 30, maxPrice: 70, step: 5, runs: 30 });
assert.ok(!('best' in swNoCost && 'profit' in swNoCost.best) && swNoCost.points.every(p => !('expectedProfit' in p)), 'sin costo no hay ganancia');
assert.strictEqual(swNoCost.plateau.metric, 'expectedRevenue');
// With a higher WTP the optimum shifts
const swHigh = sweepPrices({ minPrice: 100, maxPrice: 400, step: 25, runs: 40, wtpRange: [100, 300], unitCost: 150 });
assert.ok(swHigh.best.profit.price >= 200 && swHigh.best.profit.price <= 250, `optimum ~(300+150)/2: ${swHigh.best.profit.price}`);
for (const bad of [{ minPrice: 0, maxPrice: 5 }, { minPrice: 5, maxPrice: 5 }, { minPrice: 1, maxPrice: 9, step: 0 },
                   { minPrice: 1, maxPrice: 9, runs: 0 }, { minPrice: 1, maxPrice: 9, runs: 1.5 }, { minPrice: 1, maxPrice: 9999, step: 1 }, {}]) {
  assert.throws(() => sweepPrices(bad), RangeError, `should reject ${JSON.stringify(bad)}`);
}

// Sweep: prices keep the precision of the inputs (review finding)
assert.deepStrictEqual(sweepPrices({ minPrice: 0.001, maxPrice: 0.004, step: 0.001, runs: 2 }).points.map(p => p.price), [0.001, 0.002, 0.003, 0.004]);
assert.deepStrictEqual(sweepPrices({ minPrice: 0.014, maxPrice: 0.016, step: 0.001, runs: 1 }).points.map(p => p.price), [0.014, 0.015, 0.016]);
assert.deepStrictEqual(sweepPrices({ minPrice: 0.1, maxPrice: 0.5, step: 0.1, runs: 1 }).points.map(p => p.price), [0.1, 0.2, 0.3, 0.4, 0.5]);
assert.deepStrictEqual(sweepPrices({ minPrice: 1e-7, maxPrice: 4e-7, step: 1e-7, runs: 1 }).points.map(p => p.price), [1e-7, 2e-7, 3e-7, 4e-7]);
const tiny = sweepPrices({ minPrice: 0.001, maxPrice: 0.004, step: 0.001, runs: 5 });
assert.ok(tiny.points.every(p => p.expectedRevenue > 0), 'sub-cent revenue must not be rounded to 0');
for (const p of sw.points) assert.ok(p.price >= 20 && p.price <= 100, 'prices stay within the requested range');

// Sweep CLI: warns when the last evaluated price does not reach the requested max
const { execFileSync } = require('child_process');
const cli = (...a) => execFileSync(process.execPath, [require('path').join(__dirname, '..', 'src', 'cli.js'), ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const uneven = cli('sweep', '20', '39', '--step', '10');
assert.ok(uneven.includes('the last price evaluated is $30 (you asked for up to $39)'), 'must warn that the last price evaluated is $30');
assert.ok(uneven.includes('end of the evaluated range'), 'an optimum at the last evaluated price must warn about the range end');
const interior = cli('sweep', '20', '100', '--step', '10', '--cost', '20');
assert.ok(!interior.includes('end of the evaluated range'), 'an interior optimum must not warn about the range end');

// ---- Observed WTP data (calibration) ----
// Engine: agents resample real responses, so PMF(price) ~ share of respondents with WTP >= price
const SAMPLE = [10, 20, 30, 40, 50];
const share = price => runAbsSimulation({ price, numAgents: 4000, seed: 1, wtpSamples: SAMPLE }).pmfScore;
assert.ok(Math.abs(share(30) - 60) < 3, `PMF at $30 should be ~60% (3 of 5 respondents): ${share(30)}`);
assert.strictEqual(share(10), 100);
assert.strictEqual(share(51), 0);
assert.ok(share(20) > share(30) && share(30) > share(40), 'PMF must fall as price rises');
assert.strictEqual(sweepPrices({ minPrice: 10, maxPrice: 50, step: 10, runs: 100, wtpSamples: SAMPLE }).best.revenue.price, 30, 'revenue optimum of the sample is $30 (30 x 60%)');
// With unit cost 25 the optimum moves up to $40 (15 x 40% = 6 vs 5 x 60% = 3)
assert.strictEqual(sweepPrices({ minPrice: 10, maxPrice: 50, step: 10, runs: 100, wtpSamples: SAMPLE, unitCost: 25 }).best.profit.price, 40);
assert.deepStrictEqual(quickValidate(30, 15, {}, { seed: 3, wtpSamples: SAMPLE }), quickValidate(30, 15, {}, { seed: 3, wtpSamples: SAMPLE }), 'reproducible with a seed');
// Smoothing keeps results reproducible and valid, and stays monotone in price
const smoothShare = price => runAbsSimulation({ price, numAgents: 4000, seed: 1, wtpSamples: SAMPLE, wtpSmoothing: true }).pmfScore;
assert.ok(smoothShare(15) > smoothShare(35) && smoothShare(35) > smoothShare(60), 'smoothed PMF must fall as price rises');
assert.ok(smoothShare(30) !== share(30), 'smoothing changes the curve');
// Validation
assert.throws(() => runAbsSimulation({ price: 30, wtpSamples: [1, 2, 3] }), RangeError, 'needs at least 5 values');
assert.throws(() => runAbsSimulation({ price: 30, wtpSamples: [10, 20, 30, 40, -5] }), RangeError, 'only positive values');
assert.throws(() => runAbsSimulation({ price: 30, wtpSamples: SAMPLE, wtpRange: [10, 50] }), TypeError, 'samples and range are exclusive');
assert.throws(() => runAbsSimulation({ price: 30, wtpSamples: SAMPLE, persona: { wtpRange: [10, 50] } }), TypeError);
const sum = summarizeWtp(SAMPLE);
assert.deepStrictEqual([sum.n, sum.min, sum.median, sum.mean, sum.max], [5, 10, 30, 30, 50]);

// Parser
assert.deepStrictEqual(parseWtpCsv('5\n6\n7.5\n').values, [5, 6, 7.5]);
assert.deepStrictEqual(parseWtpCsv('wtp\n5\n6\n').values, [5, 6], 'header detected');
assert.deepStrictEqual(parseWtpCsv('\uFEFFwtp\r\n$5\r\n$ 6.50\r\n"7"\r\n').values, [5, 6.5, 7], 'BOM, CRLF, currency, quotes');
assert.deepStrictEqual(parseWtpCsv('# comment\n\n5\n6\n').values, [5, 6], 'comments and blank lines');
const multi = 'id,name,WTP,city\n1,Ana,10,X\n2,Bo,12.5,Y\n3,Cy,abc,Z\n4,Di,-3,W\n';
const m = parseWtpCsv(multi);
assert.deepStrictEqual([m.values, m.column, m.skipped], [[10, 12.5], 'WTP', 2], 'column named wtp is picked; bad rows are skipped and counted');
assert.deepStrictEqual(parseWtpCsv('a;b\n1;10\n2;20\n', { column: 'b' }).values, [10, 20], 'semicolon + column by name');
assert.deepStrictEqual(parseWtpCsv('a\tb\n1\t10\n2\t20\n', { column: 2 }).values, [10, 20], 'tab + column by index');
assert.deepStrictEqual(parseWtpCsv('a;b\n1;1,200\n2;2,500\n', { column: 'b' }).values, [1200, 2500], 'thousands comma with ; delimiter');
const quoted = parseWtpCsv('name,age,wtp\n"Doe, Jane",30,10\n"O""Neil, Bob",41,12.5\n');
assert.deepStrictEqual(quoted.values, [10, 12.5], 'quoted fields containing the delimiter must not shift columns');
assert.deepStrictEqual(parseWtpCsv('"1,200"\n"1,500"\n').values, [1200, 1500], 'quoted single column with thousands comma');
assert.throws(() => parseWtpCsv('a,b\n1,2\n'), /choose one with --wtp-col/);
assert.throws(() => parseWtpCsv('a,b\n1,2\n', { column: 'zzz' }), /not found/);
assert.throws(() => parseWtpCsv('1,2\n3,4\n', { column: 'x' }), /no header/);
assert.throws(() => parseWtpCsv('a,b\n1,2\n', { column: 5 }), RangeError);
assert.throws(() => parseWtpCsv(''), /no data/);
assert.throws(() => parseWtpCsv('wtp\nabc\n'), /No positive numeric values/);

// CLI with a data file
{
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abs-wtp-'));
  const file = path.join(dir, 'wtp.csv');
  fs.writeFileSync(file, 'wtp\n' + [10, 20, 30, 40, 50, 25, 35, 45, 15, 30, 30, 20, 40, 50, 10, 35, 25, 45, 30, 20, 40].join('\n') + '\n');
  const out = cli('sweep', '10', '50', '--step', '10', '--wtp-file', file, '--cost', '5');
  assert.ok(out.includes('observed WTP') && out.includes('n=21'), 'sweep header should show observed WTP and n');
  assert.ok(out.includes('Price that maximizes profit'));
  assert.ok(cli('49', '--wtp-file', file, '--seed', '2').includes('WTP data:'));
  const small = path.join(dir, 'small.csv');
  fs.writeFileSync(small, '10\n20\n30\n40\n50\n');
  assert.ok(cli('30', '--wtp-file', small, '--seed', '1').includes('Only 5 responses'), 'warns on small samples');
  assert.ok(cli('30', '--wtp-file', small, '--smooth', '--seed', '1').includes('smoothed'));
  const fails = (...a) => { try { cli(...a); return false; } catch (e) { return String(e.stderr); } };
  assert.ok(String(fails('30', '--wtp-file', path.join(dir, 'nope.csv'))).includes('Cannot read'), 'missing file');
  assert.ok(String(fails('30', '--wtp-file', file, '--wtp', '10,50')).includes('not both'), 'file and range are exclusive');
  assert.ok(String(fails('30', '--smooth')).includes('require --wtp-file'));
  assert.ok(String(fails('30', '--wtp-col', '2')).includes('require --wtp-file'));
  const wide = path.join(dir, 'wide.csv');
  fs.writeFileSync(wide, 'a,b\n1,10\n2,20\n3,30\n4,40\n5,50\n');
  assert.ok(String(fails('30', '--wtp-file', wide)).includes('--wtp-col'), 'several columns need --wtp-col');
  assert.ok(cli('30', '--wtp-file', wide, '--wtp-col', 'b', '--seed', '1').includes('column "b"'));
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---- Monte Carlo: P10/P50/P90 across simulated cohorts ----
const mc = runMonteCarlo({ price: 49, runs: 200, seed: 1, unitCost: 20 });
assert.deepStrictEqual(mc, runMonteCarlo({ price: 49, runs: 200, seed: 1, unitCost: 20 }), 'Monte Carlo is reproducible with a seed');
for (const k of ['pmfScore', 'expectedRevenue', 'expectedProfit']) {
  assert.ok(mc[k].p10 <= mc[k].p50 && mc[k].p50 <= mc[k].p90, `${k}: p10 <= p50 <= p90`);
}
assert.ok(mc.pmfScore.p10 < mc.pmfScore.p90, 'cohorts of 30 agents must show some spread');
assert.ok(mc.pmfScore.mean > 55 && mc.pmfScore.mean < 68, `mean PMF at $49 ~62%: ${mc.pmfScore.mean}`);
assert.ok(Math.abs(mc.expectedProfit.mean - (mc.expectedRevenue.mean - 20 * mc.pmfScore.mean / 100)) < 0.05, 'profit = revenue - cost x buyers');
const one = runMonteCarlo({ price: 49, runs: 1, seed: 3 });
assert.ok(one.pmfScore.p10 === one.pmfScore.p50 && one.pmfScore.p50 === one.pmfScore.p90, 'one run has no spread');
assert.ok(!('expectedProfit' in one), 'no profit without unit cost');
assert.throws(() => runMonteCarlo({ price: 49, runs: 0 }), RangeError);
assert.throws(() => runMonteCarlo({ price: 49, runs: 5, seed: 1.5 }), RangeError);
const swMc = sweepPrices({ minPrice: 40, maxPrice: 60, step: 10, unitCost: 20, runs: 50 });
for (const pt of swMc.points) {
  for (const k of ['pmfScore', 'expectedRevenue', 'expectedProfit']) {
    assert.ok(pt.range[k].p10 <= pt.range[k].p50 && pt.range[k].p50 <= pt.range[k].p90, `sweep $${pt.price} ${k} band ordered`);
  }
}
// A price below cost has a negative margin: the band must still be ordered (p10 <= p90)
const neg = sweepPrices({ minPrice: 10, maxPrice: 20, step: 10, unitCost: 30, runs: 30 });
assert.ok(neg.points.every(pt => pt.range.expectedProfit.p10 <= pt.range.expectedProfit.p90), 'negative-margin band is ordered');

// CLI: --runs and --format
{
  const jsonOut = JSON.parse(cli('sweep', '40', '60', '--step', '10', '--cost', '20', '--format', 'json'));
  assert.strictEqual(jsonOut.points.length, 3);
  assert.ok(jsonOut.points[0].range.pmfScore.p10 !== undefined);
  const csvLines = cli('sweep', '40', '60', '--step', '10', '--cost', '20', '--format', 'csv').trim().split('\n');
  assert.strictEqual(csvLines.length, 4, 'header + 3 prices');
  assert.ok(csvLines[0].startsWith('price,pmf_score,pmf_p10') && csvLines[0].endsWith('best_revenue,best_profit'));
  assert.strictEqual(csvLines[1].split(',').length, csvLines[0].split(',').length, 'rows match the header width');
  assert.ok(csvLines.some(l => l.endsWith(',true')), 'the best-profit price is flagged');
  // json/csv keep stdout machine-readable: warnings go to stderr
  assert.doesNotThrow(() => JSON.parse(cli('sweep', '20', '39', '--step', '10', '--format', 'json')));
  const single = JSON.parse(cli('49', '--seed', '8', '--format', 'json'));
  assert.strictEqual(single.pmfScore, 63.33);
  assert.ok(!('agentDetails' in single));
  assert.ok(cli('49', '--seed', '8', '--format', 'csv').startsWith('price,pmf_score,buy,maybe,no_buy'));
  const table = cli('49', '--runs', '50', '--seed', '1', '--cost', '20');
  assert.ok(table.includes('P10') && table.includes('P90') && table.includes('Runs: 50 × 30 agents'));
  const mcJson = JSON.parse(cli('49', '--runs', '50', '--seed', '1', '--format', 'json'));
  assert.strictEqual(mcJson.runs, 50);
  assert.ok(cli('49', '--runs', '50', '--seed', '1', '--format', 'csv').split('\n')[0].includes('pmf_p10'));
  const fails2 = (...a) => { try { cli(...a); return false; } catch (e) { return String(e.stderr); } };
  assert.ok(String(fails2('49', '--format', 'xml')).includes('--format must be'));
  assert.ok(String(fails2('49', '--runs', '0')).includes('--runs must be'));
}

// Review findings (Codex, #7)
{
  // Sub-cent economics survive in Monte Carlo (same as sweepPrices)
  const tinyMc = runMonteCarlo({ price: 0.001, unitCost: 0.0005, runs: 20, seed: 1, wtpRange: [0.002, 0.004] });
  assert.ok(tinyMc.expectedRevenue.mean > 0 && tinyMc.expectedProfit.mean > 0, 'sub-cent revenue/profit must not be zeroed');
  // Large json/csv output piped to another process must not be truncated
  const { spawnSync } = require('child_process');
  const cliPath = require('path').join(__dirname, '..', 'src', 'cli.js');
  for (let i = 0; i < 3; i++) {
    const out = spawnSync(process.execPath, [cliPath, 'sweep', '1', '500', '--step', '1', '--runs', '1', '--format', 'json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    assert.strictEqual(out.status, 0);
    assert.strictEqual(JSON.parse(out.stdout).points.length, 500, 'piped json must be complete');
    const csvOut = spawnSync(process.execPath, [cliPath, 'sweep', '1', '500', '--step', '1', '--runs', '1', '--format', 'csv'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
    assert.strictEqual(csvOut.stdout.trim().split('\n').length, 501, 'piped csv must be complete');
  }
  // Data-quality warnings are still emitted (on stderr) in machine-readable modes
  const fs = require('fs'), os = require('os'), path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'abs-warn-'));
  const f = path.join(dir, 'w.csv');
  fs.writeFileSync(f, 'wtp\n10\n20\n30\nabc\n40\n50\n');
  for (const args of [['30', '--format', 'json'], ['30', '--format', 'csv'], ['sweep', '10', '50', '--step', '10', '--format', 'json'], ['30', '--runs', '5', '--format', 'json']]) {
    const o = spawnSync(process.execPath, [cliPath, ...args, '--wtp-file', f, '--seed', '1'], { encoding: 'utf8' });
    assert.strictEqual(o.status, 0, args.join(' '));
    assert.ok(o.stderr.includes('Only 5 responses') && o.stderr.includes('skipped'), `warnings on stderr for ${args.join(' ')}`);
    assert.ok(!o.stdout.includes('Only 5 responses'), 'stdout stays data-only');
    if (args.includes('json')) assert.ok(JSON.parse(o.stdout).wtp.n === 5, 'json carries the data summary');
  }
  fs.rmSync(dir, { recursive: true, force: true });
}

// ---- Fixed cost, break-even and market size ----
assert.deepStrictEqual(computeEconomics({ price: 10, unitCost: 4, fixedCost: 600, marketSize: 1000, buyRate: 0.2 }),
  { breakEvenUnits: 100, expectedBuyers: 200, expectedNetProfit: 600, breaksEven: true }, 'ceil(600/6)=100 units; 200*6-600=600');
assert.strictEqual(computeEconomics({ price: 10, unitCost: 4, fixedCost: 601 }).breakEvenUnits, 101, 'break-even units are rounded up');
assert.strictEqual(computeEconomics({ price: 4, unitCost: 4, fixedCost: 600 }).breakEvenUnits, null, 'price = unit cost never breaks even');
assert.strictEqual(computeEconomics({ price: 3, unitCost: 4, fixedCost: 600 }).breakEvenUnits, null, 'price < unit cost never breaks even');
assert.strictEqual(computeEconomics({ price: 4, unitCost: 4, fixedCost: 0 }).breakEvenUnits, 0, 'no fixed cost: nothing to recover');
assert.strictEqual(computeEconomics({ price: 10, unitCost: 4, fixedCost: 600, marketSize: 1000, buyRate: 0.05 }).breaksEven, false, '50 buyers x $6 < $600');
assert.strictEqual(computeEconomics({ price: 10, unitCost: 4, fixedCost: 600, marketSize: 1000, buyRate: 0.1 }).breaksEven, true, 'exactly at break-even counts as covering it');
assert.deepStrictEqual(computeEconomics({ price: 10, unitCost: 4, buyRate: 0.2 }), {}, 'nothing to add without fixedCost or marketSize');
assert.deepStrictEqual(Object.keys(computeEconomics({ price: 10, marketSize: 100, buyRate: 0.5 })), ['expectedBuyers'], 'market size alone: only expected buyers');
{
  const eco = runAbsSimulation({ price: 49, unitCost: 20, fixedCost: 5000, marketSize: 1000, seed: 8 });
  assert.strictEqual(eco.breakEvenUnits, 173, 'ceil(5000/29)');
  assert.strictEqual(eco.expectedBuyers, Math.round(1000 * eco.buyCount / eco.totalAgents * 100) / 100);
  assert.ok(Math.abs(eco.expectedNetProfit - (eco.expectedBuyers * 29 - 5000)) < 0.01, 'net = buyers x margin - fixed');
  assert.ok(!('breakEvenUnits' in runAbsSimulation({ price: 49, seed: 8 })), 'no new fields unless asked');
  for (const bad of [{ fixedCost: -1 }, { fixedCost: NaN }, { marketSize: 0 }, { marketSize: 1.5 }, { marketSize: -3 }]) {
    assert.throws(() => runAbsSimulation({ price: 49, ...bad }), RangeError, `should reject ${JSON.stringify(bad)}`);
    assert.throws(() => runMonteCarlo({ price: 49, runs: 2, ...bad }), RangeError);
    assert.throws(() => sweepPrices({ minPrice: 10, maxPrice: 20, ...bad }), RangeError);
  }
  const mcb = runMonteCarlo({ price: 49, unitCost: 20, fixedCost: 5000, marketSize: 1000, runs: 100, seed: 1 });
  assert.strictEqual(mcb.breakEvenUnits, 173);
  assert.ok(mcb.probBreakEven >= 0 && mcb.probBreakEven <= 1);
  assert.ok(mcb.expectedNetProfit.p10 <= mcb.expectedNetProfit.p50 && mcb.expectedNetProfit.p50 <= mcb.expectedNetProfit.p90);
  // With a market of 100 customers, 173 units is out of reach at any price: never breaks even
  const hopeless = runMonteCarlo({ price: 49, unitCost: 20, fixedCost: 5000, marketSize: 100, runs: 50, seed: 1 });
  assert.strictEqual(hopeless.probBreakEven, 0);
  // The profit-optimal price does not depend on the fixed cost or the market size
  const base = sweepPrices({ minPrice: 20, maxPrice: 100, step: 10, unitCost: 20, runs: 50 });
  const withFixed = sweepPrices({ minPrice: 20, maxPrice: 100, step: 10, unitCost: 20, fixedCost: 5000, marketSize: 1000, runs: 50 });
  assert.strictEqual(withFixed.best.profit.price, base.best.profit.price, 'fixed cost does not move the optimal price');
  assert.ok(withFixed.points.every(p => p.breakEvenUnits !== undefined && p.expectedBuyers !== undefined && p.probBreakEven >= 0 && p.probBreakEven <= 1));
  assert.strictEqual(withFixed.points.find(p => p.price === 20).breakEvenUnits, null, 'price = cost: never');
  // CLI
  const out = cli('49', '--cost', '20', '--fixed-cost', '5000', '--market-size', '1000', '--seed', '8');
  assert.ok(out.includes('Break-even: 173 units') && out.includes('Expected buyers:') && out.includes('covers the fixed cost'), out);
  assert.ok(cli('49', '--cost', '20', '--fixed-cost', '5000', '--seed', '8').includes('Add --market-size'), 'fixed cost without market size');
  assert.ok(cli('15', '--cost', '20', '--fixed-cost', '100', '--seed', '8').includes('Break-even: never'));
  assert.ok(cli('49', '--cost', '20', '--fixed-cost', '5000', '--market-size', '100', '--seed', '8').includes('does NOT cover'));
  const sweepOut = cli('sweep', '30', '80', '--step', '10', '--cost', '20', '--fixed-cost', '5000', '--market-size', '1000');
  assert.ok(sweepOut.includes('BE units') && sweepOut.includes('Net profit') && sweepOut.includes('P(BE)'));
  const csv = cli('sweep', '30', '80', '--step', '10', '--cost', '20', '--fixed-cost', '5000', '--market-size', '1000', '--format', 'csv').trim().split('\n');
  assert.ok(csv[0].includes('break_even_units,expected_buyers,expected_net_profit,prob_break_even,best_revenue,best_profit'));
  assert.strictEqual(csv[1].split(',').length, csv[0].split(',').length);
  const js = JSON.parse(cli('49', '--cost', '20', '--fixed-cost', '5000', '--market-size', '1000', '--seed', '8', '--format', 'json'));
  assert.strictEqual(js.breakEvenUnits, 173);
  const mcj = JSON.parse(cli('49', '--cost', '20', '--fixed-cost', '5000', '--market-size', '1000', '--runs', '20', '--seed', '1', '--format', 'json'));
  assert.ok(mcj.probBreakEven !== undefined && mcj.expectedNetProfit.mean > 0);
  const tryFail = (...a) => { try { cli(...a); return false; } catch (e) { return String(e.stderr); } };
  assert.ok(String(tryFail('49', '--fixed-cost', '-5')).includes('--fixed-cost must be'));
  assert.ok(String(tryFail('49', '--market-size', '10.5')).includes('--market-size must be'));
}

// Review finding (Codex, #8): expected buyers come from the unrounded buyer share
{
  const one = runMonteCarlo({ price: 49, numAgents: 30, seed: 8, runs: 1, marketSize: 1000000 });
  assert.strictEqual(one.expectedBuyers.mean, Math.round(1000000 * 19 / 30 * 100) / 100, '19 of 30 buyers -> 633333.33 of 1,000,000');
  assert.strictEqual(one.expectedBuyers.p50, one.expectedBuyers.mean);
}

// ---- --agents: cohort size ----
{
  assert.strictEqual(quickValidate(49, 15, {}, { seed: 1 }).totalAgents, 30, 'default stays 30 agents');
  assert.strictEqual(quickValidate(49, 15, {}, { seed: 1, numAgents: 500 }).totalAgents, 500);
  assert.throws(() => quickValidate(49, 15, {}, { numAgents: 0 }), RangeError);
  const spreadAt = n => { const r = runMonteCarlo({ price: 49, runs: 200, seed: 1, numAgents: n }).pmfScore; return r.p90 - r.p10; };
  assert.ok(spreadAt(1000) < spreadAt(100) && spreadAt(100) < spreadAt(30), 'more agents, narrower P10-P90 band');
  assert.ok(cli('49', '--agents', '200', '--seed', '1').includes('of 200 agents'));
  assert.ok(cli('49', '--agents', '100', '--runs', '5', '--seed', '1').includes('Runs: 5 × 100 agents'));
  assert.ok(cli('sweep', '30', '50', '--step', '10', '--runs', '5', '--agents', '150').includes('5 runs × 150 agents'));
  assert.ok(JSON.parse(cli('49', '--agents', '40', '--seed', '1', '--format', 'json')).totalAgents === 40);
  for (const bad of ['0', '-3', '2.5', 'abc', '2000000']) {
    let err = null;
    try { cli('49', '--agents', bad); } catch (e) { err = String(e.stderr); }
    assert.ok(err && err.includes('--agents must be'), `--agents ${bad} must be rejected`);
  }
}

// ---- Realistic markets: lognormal and segments ----
{
  const pmfAt = (price, extra) => runAbsSimulation({ price, numAgents: 20000, seed: 1, ...extra }).pmfScore;
  const LN = { wtpDistribution: 'lognormal', wtpRange: [20, 100] };
  assert.ok(Math.abs(pmfAt(20, LN) - 95) < 2, `lognormal: 95% of customers are above the 5th percentile ($20): ${pmfAt(20, LN)}`);
  assert.ok(Math.abs(pmfAt(100, LN) - 5) < 2, `lognormal: 5% are above the 95th percentile ($100): ${pmfAt(100, LN)}`);
  assert.ok(Math.abs(pmfAt(Math.sqrt(20 * 100), LN) - 50) < 2, 'the median of a lognormal is the geometric mean of P5 and P95');
  assert.ok(pmfAt(60, LN) < pmfAt(60, { wtpRange: [20, 100] }), 'right skew: fewer customers sit above the arithmetic middle than in a uniform market');
  assert.strictEqual(pmfAt(49, { wtpDistribution: 'uniform', wtpRange: [30, 80] }), pmfAt(49, { wtpRange: [30, 80] }), "'uniform' is the default");

  const SEG = [
    { name: 'price-sensitive', share: 0.5, wtpRange: [10, 30] },
    { name: 'standard', share: 0.35, wtpRange: [25, 60] },
    { name: 'premium', share: 0.15, wtpRange: [60, 150] }
  ];
  const seg = runAbsSimulation({ price: 40, numAgents: 4000, seed: 1, wtpDistribution: 'segmented', segments: SEG });
  const by = Object.fromEntries(seg.segmentBreakdown.map(g => [g.name, g]));
  assert.strictEqual(seg.segmentBreakdown.reduce((a, g) => a + g.agents, 0), 4000, 'segments partition the agents');
  assert.ok(Math.abs(by['price-sensitive'].agents / 4000 - 0.5) < 0.03 && Math.abs(by.premium.agents / 4000 - 0.15) < 0.03, 'segment sizes follow the shares');
  assert.strictEqual(by['price-sensitive'].pmfScore, 0, 'WTP <= $30 never buys at $40');
  assert.strictEqual(by.premium.pmfScore, 100, 'WTP >= $60 always buys at $40');
  assert.ok(Math.abs(by.standard.pmfScore - 100 * (60 - 40) / (60 - 25)) < 4, `standard buys ~57%: ${by.standard.pmfScore}`);
  assert.strictEqual(seg.segmentBreakdown.reduce((a, g) => a + g.buyCount, 0), seg.buyCount, 'segment buyers add up to the total');
  const normalized = runAbsSimulation({ price: 40, numAgents: 10, seed: 1, wtpDistribution: 'segmented', segments: SEG.map((g, i) => ({ ...g, share: [2, 1, 1][i] })) });
  assert.deepStrictEqual(normalized.segmentBreakdown.map(g => g.share), [0.5, 0.25, 0.25], 'shares are normalized');
  assert.deepStrictEqual(runAbsSimulation({ price: 40, numAgents: 50, seed: 4, wtpDistribution: 'segmented', segments: SEG }),
    runAbsSimulation({ price: 40, numAgents: 50, seed: 4, wtpDistribution: 'segmented', segments: SEG }), 'segmented runs are reproducible');
  // Per-segment features: a segment that needs Feature A only buys if you offer it
  const featSeg = [{ name: 'a-fans', share: 1, wtpRange: [60, 100], featuresNeeded: ['Feature A'] }];
  const needsA = f => runAbsSimulation({ price: 30, numAgents: 200, seed: 1, wtpDistribution: 'segmented', segments: featSeg, featuresOffered: f }).pmfScore;
  // (the engine pads a segment's features with random catalog ones, so A alone does not satisfy everyone)
  assert.ok(needsA(['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E']) > 90, 'offering the whole catalog satisfies the segment');
  assert.ok(needsA(['Feature A']) > needsA(['Feature E']), 'the segment always needs Feature A, so offering it covers more than offering E');
  // Sweeps and Monte Carlo carry the segments through
  const swSeg = sweepPrices({ minPrice: 20, maxPrice: 60, step: 20, runs: 10, wtpDistribution: 'segmented', segments: SEG });
  assert.ok(swSeg.points.every(p => p.segments.length === 3 && p.segments.every(g => g.pmfScore >= 0 && g.pmfScore <= 100)));
  assert.ok(swSeg.points[0].segments.find(g => g.name === 'premium').pmfScore >= swSeg.points[2].segments.find(g => g.name === 'premium').pmfScore, 'each segment demand falls with price');
  assert.ok(runMonteCarlo({ price: 40, runs: 5, seed: 1, wtpDistribution: 'segmented', segments: SEG }).pmfScore.mean >= 0);
  for (const bad of [
    { wtpDistribution: 'zipf' }, { wtpDistribution: 'segmented' }, { wtpDistribution: 'segmented', segments: [] },
    { wtpDistribution: 'segmented', segments: [{ share: 1, wtpRange: [10, 5] }] },
    { wtpDistribution: 'segmented', segments: [{ wtpRange: [1, 2] }] },
    { wtpDistribution: 'segmented', segments: [{ share: -1, wtpRange: [1, 2] }] },
    { wtpDistribution: 'segmented', segments: [{ share: 1, wtpRange: [1, 2], toleranceMultiplier: 0 }] },
    { wtpDistribution: 'segmented', segments: SEG, wtpRange: [1, 2] },
    { wtpDistribution: 'segmented', segments: [{ name: 'same', share: 1, wtpRange: [10, 20] }, { name: 'same', share: 1, wtpRange: [60, 80] }] },
    { segments: SEG },
    { wtpDistribution: 'lognormal', wtpRange: [0, 10] },
    { wtpSamples: [1, 2, 3, 4, 5], wtpDistribution: 'lognormal' },
    { agentDetailLimit: -1 }, { agentDetailLimit: 1.5 }
  ]) {
    assert.throws(() => runAbsSimulation({ price: 10, ...bad }), e => e instanceof RangeError || e instanceof TypeError, `should reject ${JSON.stringify(bad).slice(0, 80)}`);
  }
  // agentDetailLimit exposes every agent's real WTP and decision (used by the README animations)
  const all = runAbsSimulation({ price: 49, numAgents: 40, seed: 2, agentDetailLimit: 40 });
  assert.strictEqual(all.agentDetails.length, 40);
  assert.strictEqual(all.agentDetails.filter(a => a.decision === 'buy').length, all.buyCount);
  assert.ok(all.agentDetails.every(a => (a.decision === 'buy') === (a.wtp >= 49)), 'price-only market: buy iff WTP >= price');
  assert.strictEqual(runAbsSimulation({ price: 49, numAgents: 40, seed: 2 }).agentDetails.length, 10, 'default stays 10');

  // CLI: --distribution and --config
  const fs2 = require('fs'), os2 = require('os'), path2 = require('path');
  const dir2 = fs2.mkdtempSync(path2.join(os2.tmpdir(), 'abs-cfg-'));
  const write = (name, obj) => { const f = path2.join(dir2, name); fs2.writeFileSync(f, JSON.stringify(obj)); return f; };
  const market = write('market.json', { cost: 20, seed: 1, segments: SEG });
  const single = cli('49', '--config', market);
  assert.ok(single.includes('Simulated WTP: segmented (3 segments)') && single.includes('By segment:') && single.includes('premium'), single);
  const cfgSweep = write('sweep.json', { cost: 20, sweep: { min: 20, max: 60, step: 20 }, segments: SEG });
  const sweepOut2 = cli('--config', cfgSweep);
  assert.ok(sweepOut2.includes('Price sweep $20–$60 · 3 prices') && sweepOut2.includes('By segment at $'), 'sweep from config, with a per-segment breakdown');
  const cfgPrice = write('price.json', { price: 49, features: ['Feature A', 'Feature B'], seed: 3 });
  assert.ok(cli('--config', cfgPrice).includes('Features: Feature A, Feature B'), 'price and features from config');
  assert.ok(cli('--config', write('over.json', { price: 49, cost: 20, seed: 1 }), '--cost', '30').includes('unit margin $19.00'), 'flags override the config');
  const note = write('note.json', { _comment: 'hello', price: 49, seed: 1 });
  assert.ok(cli('--config', note).includes('PMF Score:'), 'keys starting with _ are notes');
  assert.ok(cli('49', '--distribution', 'lognormal', '--wtp', '20,100', '--seed', '1').includes('Simulated WTP: lognormal P5–P95 $20–$100'));
  const tf = (...a) => { try { cli(...a); return false; } catch (e) { return String(e.stderr); } };
  assert.ok(String(tf('49', '--distribution', 'segmented')).includes('needs a "segments" array'));
  assert.ok(String(tf('49', '--distribution', 'zipf')).includes('--distribution must be'));
  assert.ok(String(tf('49', '--config', path2.join(dir2, 'nope.json'))).includes('Cannot read config'));
  assert.ok(String(tf('49', '--config', write('bad.json', { bogus: 1 }))).includes('unknown key "bogus"'));
  assert.ok(String(tf('49', '--config', market, '--wtp', '1,2')).includes('cannot be combined with segments'));
  assert.ok(String(tf('49', '--distribution', 'lognormal', '--wtp', '0,10')).includes('lognormal needs min > 0'), 'engine errors are reported cleanly, not as a stack trace');
  // Review findings (Codex, #10)
  assert.ok(cli('--config', write('agents.json', { price: 49, agents: 80, seed: 1 })).includes('of 80 agents'), 'agents in the config');
  const tolCfg = write('tol.json', { price: 70, tolerance: 100, seed: 1 });
  assert.strictEqual(cli('--config', tolCfg), cli('70', '--config', tolCfg), 'the config tolerance still applies when only the price is given on the command line');
  assert.ok(cli('70', '5', '--config', tolCfg) !== cli('70', '--config', tolCfg), 'an explicit tolerance wins over the config');
  fs2.rmSync(dir2, { recursive: true, force: true });
}

// ---- Does the simulation agree with what really happened? (check) ----
{
  // A real result drawn from the same assumption must be judged consistent
  const real = runAbsSimulation({ price: 49, numAgents: 200, seed: 999 }).buyCount;
  const ok = checkObserved({ price: 49, buyers: real, total: 200 });
  assert.strictEqual(ok.verdict, 'consistent');
  assert.ok(ok.percentile > 0 && ok.percentile < 100 && ok.pValue >= 0.1);
  assert.ok(ok.calibration.scaleRange.lo <= 1 && ok.calibration.scaleRange.hi >= 1, 'the assumed WTP is inside the calibration interval');
  assert.strictEqual(ok.simulated.numAgents, 200);
  assert.strictEqual(ok.simulated.rates.length, ok.simulated.runs);
  assert.deepStrictEqual(checkObserved({ price: 49, buyers: real, total: 200 }), ok, 'deterministic for a seed');

  // A much lower real conversion is a mismatch toward lower WTP, and calibration recovers it
  const low = checkObserved({ price: 49, buyers: 31, total: 200 });
  assert.strictEqual(low.verdict, 'mismatch');
  assert.strictEqual(low.direction, 'lower');
  assert.ok(low.calibration.scale < 1 && low.calibration.scale > 0.5);
  assert.ok(low.calibration.wtpRange[1] < 80 && low.calibration.wtpRange[0] < 30);
  // Round trip: simulating with the calibrated range lands on the observed rate
  const back = runAbsSimulation({ price: 49, numAgents: 20000, seed: 3, wtpRange: low.calibration.wtpRange }).buyCount / 20000;
  assert.ok(Math.abs(back - 31 / 200) < 0.015, `calibrated range reproduces the rate (got ${back})`);
  const high = checkObserved({ price: 49, buyers: 195, total: 200 });
  assert.strictEqual(high.verdict, 'mismatch');
  assert.strictEqual(high.direction, 'higher');
  assert.ok(high.calibration.scale > 1);

  // Extremes: no scale reproduces 0% or 100% (floor/ceiling), and nothing breaks
  const zero = checkObserved({ price: 49, buyers: 0, total: 100 });
  assert.strictEqual(zero.calibration.scale, null);
  assert.strictEqual(zero.calibration.bound, 'lower');
  assert.strictEqual(zero.observed.ci.lo, 0);
  assert.strictEqual(checkObserved({ price: 49, buyers: 100, total: 100 }).calibration.bound, 'upper');

  // Other assumptions: segments and survey samples are scaled too
  const segs = [{ name: 'a', share: 0.5, wtpRange: [10, 30] }, { name: 'b', share: 0.5, wtpRange: [40, 90] }];
  const sg = checkObserved({ price: 35, buyers: 20, total: 200, wtpDistribution: 'segmented', segments: segs });
  assert.ok(sg.calibration.scale > 0 && sg.calibration.wtpRange === undefined);
  const sm = checkObserved({ price: 40, buyers: 20, total: 100, wtpSamples: [20, 30, 40, 50, 60, 70] });
  assert.ok(sm.calibration.scale > 0);

  // Validation
  for (const bad of [{ price: 0, buyers: 1, total: 10 }, { price: 49, buyers: -1, total: 10 }, { price: 49, buyers: 11, total: 10 }, { price: 49, buyers: 1.5, total: 10 },
    { price: 49, buyers: 1, total: 0 }, { price: 49, buyers: 1, total: 200000 }, { price: 49, buyers: 1, total: 10, numAgents: 5 }]) {
    assert.throws(() => checkObserved(bad), e => e instanceof RangeError || e instanceof TypeError, `should reject ${JSON.stringify(bad)}`);
  }

  // CLI
  const C = ['check', '49', '--buyers', '31', '--total', '200'];
  const out = cli(...C);
  assert.ok(out.includes('31 of 200 bought') && out.includes('Mismatch') && out.includes('--wtp 20.'), out);
  assert.ok(cli('check', '49', '--buyers', String(real), '--total', '200').includes('Consistent'));
  const jc = JSON.parse(cli(...C, '--format', 'json'));
  assert.strictEqual(jc.verdict, 'mismatch');
  assert.ok(!('rates' in jc.simulated), 'json output leaves out the raw cohort list');
  assert.ok(cli(...C, '--format', 'csv').split('\n')[0].startsWith('price,buyers,total,observed_rate'));
  assert.ok(cli(...C, '--wtp', '10,60').includes('WTP $10–$60'));
  const failsC = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsC('check', '49', '--total', '200').includes('needs --buyers'));
  assert.ok(failsC('check', '49', '--buyers', '300', '--total', '200').includes('between 0 and total'));
  assert.ok(failsC('check', '49', '--buyers', '5', '--total', '200', '--agents', '50').includes('--agents does not apply'));
  assert.ok(failsC('check', '--buyers', '5', '--total', '200').includes('check needs <price>'));
}

// ---- Sensitivity to the WTP assumption (--wtp-grid) ----
{
  const SC = [{ wtpRange: [6, 12] }, { wtpRange: [5, 15] }, { wtpRange: [4, 18] }];
  const base = { minPrice: 4, maxPrice: 18, step: 1, unitCost: 3, runs: 30 };
  const sens = sensitivitySweep({ ...base, scenarios: SC });
  assert.strictEqual(sens.metric, 'expectedProfit');
  assert.strictEqual(sens.scenarios.length, 3);
  assert.deepStrictEqual(sens.scenarios.map(s => s.name), ['WTP $6–$12', 'WTP $5–$15', 'WTP $4–$18']);
  SC.forEach((sc, i) => {
    const own = sweepPrices({ ...base, ...sc });
    assert.deepStrictEqual(sens.scenarios[i].values, own.points.map(p => p.expectedProfit), 'a scenario equals its own sweep (same seed)');
    assert.strictEqual(sens.scenarios[i].bestPrice, own.best.profit.price);
  });
  // The robust prices are the true maximin / minimax-regret over the table (brute force)
  const bests = sens.scenarios.map(s => Math.max(...s.values));
  const rows = sens.prices.map((price, j) => ({ price, worst: Math.min(...sens.scenarios.map(s => s.values[j])), regret: Math.max(...sens.scenarios.map((s, i) => bests[i] - s.values[j])) }));
  assert.strictEqual(sens.robust.maximin.price, rows.reduce((b, r) => (r.worst > b.worst ? r : b)).price, 'maximin price');
  assert.strictEqual(sens.robust.minRegret.price, rows.reduce((b, r) => (r.regret < b.regret ? r : b)).price, 'minimax regret price');
  assert.ok(sens.robust.minRegret.maxRegret <= Math.min(...rows.map(r => r.regret)) + 1e-6);
  const optima = sens.scenarios.map(s => s.bestPrice);
  assert.deepStrictEqual(sens.optimaRange, { min: Math.min(...optima), max: Math.max(...optima) });
  assert.ok(sens.optimaRange.max > sens.optimaRange.min, 'a wider WTP range moves the best price');
  // One scenario: the robust price is that scenario's own best price
  const single = sensitivitySweep({ ...base, scenarios: [{ wtpRange: [5, 15] }] });
  assert.strictEqual(single.robust.maximin.price, single.scenarios[0].bestPrice);
  assert.strictEqual(single.robust.minRegret.maxRegret, 0);
  // Without a unit cost the metric is revenue
  assert.strictEqual(sensitivitySweep({ minPrice: 4, maxPrice: 8, step: 1, runs: 5, scenarios: [{ wtpRange: [5, 15] }] }).metric, 'expectedRevenue');
  // Validation
  for (const bad of [[], null, 'x', [1], [{ wtpRange: [1, 2], runs: 5 }], [{ wtpRange: [1, 2], seed: 3 }], [{ name: 'a' }, { name: 'a' }],
    Array.from({ length: 21 }, (_, i) => ({ name: 'n' + i })), [{ wtpRange: [10, 5] }]]) {
    assert.throws(() => sensitivitySweep({ ...base, scenarios: bad }), e => e instanceof RangeError || e instanceof TypeError, `should reject ${JSON.stringify(bad)?.slice(0, 60)}`);
  }

  // CLI
  const fs3 = require('fs'), os3 = require('os'), path3 = require('path');
  const dir3 = fs3.mkdtempSync(path3.join(os3.tmpdir(), 'abs-grid-'));
  const GRID = ['sweep', '4', '18', '--step', '1', '--cost', '3', '--runs', '30', '--wtp-grid', '6,12;5,15;4,18'];
  const table = cli(...GRID);
  assert.ok(table.includes('3 WTP scenarios') && table.includes('best worst case') && table.includes('least regret') && table.includes('Price that holds up'), table);
  assert.ok(table.includes('WTP $6–$12') && table.includes('The best price moves from'));
  const js = JSON.parse(cli(...GRID, '--format', 'json'));
  assert.strictEqual(js.robust.maximin.price, sens.robust.maximin.price, 'CLI = library');
  const csv = cli(...GRID, '--format', 'csv').trim().split('\n');
  assert.ok(csv[0].startsWith('price,profit_WTP $6–$12') && csv[0].endsWith('best_worst_case,least_regret') && csv.length === sens.prices.length + 1);
  assert.ok(cli(...GRID, '--agents', '60').includes('30 runs × 60 agents'));
  const gcfg = path3.join(dir3, 'grid.json');
  fs3.writeFileSync(gcfg, JSON.stringify({ cost: 3, wtpGrid: [[6, 12], [5, 15]], sweep: { min: 4, max: 18, step: 1 }, runs: 20 }));
  assert.ok(cli('--config', gcfg).includes('2 WTP scenarios'), 'wtpGrid in the config');
  const fails = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(fails('sweep', '4', '18', '--wtp-grid', '6,12;oops').includes('is not a MIN,MAX pair'));
  assert.ok(fails('sweep', '4', '18', '--wtp-grid', '6,12', '--wtp', '5,9').includes('--wtp-grid replaces --wtp'));
  assert.ok(fails('sweep', '4', '18', '--wtp-grid', ';').includes('at least one MIN,MAX pair'));
  assert.ok(fails('sweep', '4', '18', '--wtp-grid', '0,10', '--distribution', 'lognormal').includes('lognormal needs min > 0'));
  fs3.rmSync(dir3, { recursive: true, force: true });
}

// ---- Pricing surveys: Gabor-Granger and Van Westendorp ----
{
  const fs4 = require('fs'), os4 = require('os'), path4 = require('path');
  // Gabor-Granger, wide layout: WTP = highest price accepted
  const gg = parseGaborGranger('id,$20,30,40,50\na,1,1,1,0\nb,1,1,0,0\nc,0,0,0,0\nd,1,0,1,0\ne,yes,yes,yes,yes\n');
  assert.deepStrictEqual(gg.values, [40, 30, 10, 40, 50], 'highest yes; all-no counts at half the lowest price');
  assert.strictEqual(gg.n, 5); assert.strictEqual(gg.inconsistent, 1); assert.strictEqual(gg.layout, 'wide');
  assert.deepStrictEqual(gg.levels, [20, 30, 40, 50]);
  assert.deepStrictEqual(gg.demand.map(d => d.share), [0.8, 0.8, 0.6, 0.2]);
  // Same answers in the long layout give the same WTP
  const lg = parseGaborGranger('respondent,price,answer\n1,20,yes\n1,30,no\n2,20,yes\n2,30,yes\n');
  assert.deepStrictEqual(lg.values, [20, 30]); assert.strictEqual(lg.layout, 'long');
  assert.strictEqual(parseGaborGranger('id;20;30\na;1;0\nb;1;1\n').n, 2, 'semicolon delimiter');
  assert.strictEqual(parseGaborGranger('id,20,30\na,1,0\nb,maybe,1\nc,,\n').skipped, 2, 'unknown answers and empty rows are skipped');
  for (const bad of ['', '20,30\n', 'id,20\na,1\n', 'respondent,price\n1,20\n', 'id,20,30\n']) {
    assert.throws(() => parseGaborGranger(bad), Error, `should reject ${JSON.stringify(bad)}`);
  }

  // Van Westendorp: points, order, scale invariance
  const vwText = fs4.readFileSync(path4.join(__dirname, '..', 'examples', 'van-westendorp.csv'), 'utf8');
  const vw = parseVanWestendorp(vwText);
  const P = vw.points;
  assert.ok(P.pmc <= P.opp && P.opp <= P.pme && P.pmc <= P.ipp && P.ipp <= P.pme, `points in order: ${JSON.stringify(P)}`);
  assert.deepStrictEqual(vw.range, { min: P.pmc, max: P.pme });
  const rows = vwText.split('\n').filter(l => l && !l.startsWith('#'));
  const scaled = [rows[0]].concat(rows.slice(1).map(l => l.split(',').map(x => Number(x) * 3).join(','))).join('\n');
  const vw3 = parseVanWestendorp(scaled);
  for (const k of ['pmc', 'opp', 'ipp', 'pme']) assert.ok(Math.abs(vw3.points[k] - 3 * P[k]) < 0.05, `${k} scales with the prices`);
  assert.deepStrictEqual(vw3.values, vw.values.map(v => v * 3));
  // Names are flexible; out-of-order respondents are excluded and counted
  const vwOdd = parseVanWestendorp('Too_Cheap;Bargain;Expensive;Too-Expensive\n10;20;40;60\n50;20;40;60\n12;x;40;60\n8;18;38;55\n');
  assert.strictEqual(vwOdd.n, 2); assert.strictEqual(vwOdd.inconsistent, 1); assert.strictEqual(vwOdd.skipped, 1);
  assert.deepStrictEqual(vwOdd.values, [50, 46.5]);
  assert.throws(() => parseVanWestendorp('a,b,c,d\n1,2,3,4\n'), /Missing column/);
  assert.throws(() => parseVanWestendorp('too cheap,cheap,expensive,too expensive\n9,5,3,1\n'), /sensible order/);

  // The point of the import: the simulator reproduces the survey's demand at the tested prices
  const ggFile = fs4.readFileSync(path4.join(__dirname, '..', 'examples', 'gabor-granger.csv'), 'utf8');
  const ggEx = parseGaborGranger(ggFile);
  for (const { price, share } of ggEx.demand) {
    const sim = runAbsSimulation({ price, numAgents: 20000, seed: 4, wtpSamples: ggEx.values }).buyCount / 20000;
    assert.ok(Math.abs(sim - share) < 0.02, `simulated demand at $${price} (${sim}) matches the survey (${share})`);
  }

  // CLI
  const dir4 = fs4.mkdtempSync(path4.join(os4.tmpdir(), 'abs-survey-'));
  const GGF = path4.join(__dirname, '..', 'examples', 'gabor-granger.csv'), VWF = path4.join(__dirname, '..', 'examples', 'van-westendorp.csv');
  const vt = cli('survey', 'van-westendorp', VWF);
  assert.ok(vt.includes('Van Westendorp survey · 60 respondents') && vt.includes('Optimal price point (OPP)') && vt.includes('Range of acceptable prices'), vt);
  const gt = cli('survey', 'gg', GGF, '--cost', '10');
  assert.ok(gt.includes('Gabor-Granger survey · 60 respondents') && gt.includes('max profit'), gt);
  assert.strictEqual(JSON.parse(cli('survey', 'vw', VWF, '--format', 'json')).points.opp, P.opp);
  assert.ok(!('values' in JSON.parse(cli('survey', 'vw', VWF, '--format', 'json'))), 'json leaves out the raw values');
  assert.ok(cli('survey', 'gabor-granger', GGF, '--format', 'csv').startsWith('price,would_buy,revenue,best'));
  assert.ok(cli('survey', 'vw', VWF, '--format', 'csv').startsWith('respondents,pmc,opp,ipp,pme'));
  const sweepVw = cli('sweep', '20', '70', '--step', '10', '--runs', '20', '--wtp-file', VWF, '--survey', 'van-westendorp', '--cost', '10');
  assert.ok(sweepVw.includes('Van Westendorp survey') && sweepVw.includes('max profit'), sweepVw);
  assert.ok(cli('40', '--wtp-file', GGF, '--survey', 'gabor-granger', '--seed', '1').includes('Gabor-Granger survey'));
  const scfg = path4.join(dir4, 'survey.json');
  fs4.writeFileSync(scfg, JSON.stringify({ wtpFile: GGF, survey: 'gabor-granger', price: 40, agents: 200 }));
  assert.ok(cli('--config', scfg, '--seed', '1').includes('Gabor-Granger survey'), 'survey in the config');
  const failsS = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsS('survey', 'nope', GGF).includes('must be gabor-granger or van-westendorp'));
  assert.ok(failsS('survey', 'vw').includes('needs a type and a file'));
  assert.ok(failsS('survey', 'vw', GGF).includes('Missing column'));
  assert.ok(failsS('survey', 'gg', VWF).includes('at least two columns named after a price'));
  assert.ok(failsS('40', '--survey', 'vw').includes('require --wtp-file'));
  assert.ok(failsS('40', '--wtp-file', GGF, '--survey', 'gg', '--wtp-col', '2').includes('--wtp-col does not apply'));
  assert.ok(failsS('40', '--wtp-file', GGF, '--survey', 'bogus').includes('--survey must be'));
  fs4.rmSync(dir4, { recursive: true, force: true });
}

// ---- The "what to verify with real people" tip goes to stderr only ----
{
  const { spawnSync } = require('child_process');
  const run = (args, env = {}) => spawnSync(process.execPath, [require('path').join(__dirname, '..', 'src', 'cli.js'), ...args], { encoding: 'utf8', env: { ...process.env, ...env } });
  const dflt = run(['49', '--seed', '1']);
  assert.ok(dflt.stderr.includes('Tip:') && dflt.stderr.includes('built-in default'), dflt.stderr);
  assert.ok(!dflt.stdout.includes('Tip:'), 'stdout is untouched');
  assert.ok(run(['49', '--wtp', '40,90', '--seed', '1']).stderr.includes('depends mostly on the WTP you assumed'));
  const sv = run(['40', '--wtp-file', 'examples/gabor-granger.csv', '--survey', 'gabor-granger', '--seed', '1']);
  assert.ok(sv.stderr.includes('this market comes from survey answers'));
  assert.ok(!run(['49', '--seed', '1'], { ABS_NO_TIPS: '1' }).stderr.includes('Tip:'), 'ABS_NO_TIPS silences it');
  assert.ok(!run(['check', '49', '--buyers', '31', '--total', '200']).stderr.includes('Tip:'), 'check has its own advice');
  assert.ok(!run(['survey', 'vw', 'examples/van-westendorp.csv']).stderr.includes('Tip:'));
  const js = run(['sweep', '30', '60', '--step', '10', '--format', 'json']);
  assert.doesNotThrow(() => JSON.parse(js.stdout), 'json stdout stays valid');
  assert.ok(js.stderr.includes('Tip:'));
  assert.ok(!run(['49', '--wtp', '40,90', '--seed', '1', '--wtp-grid', '1,2']).stdout.includes('Tip:'));
}

// ---- Switching cost: customers who use an alternative today ----
{
  const base = { price: 49, numAgents: 30000, seed: 3, wtpRange: [30, 80] };
  const off = runAbsSimulation(base);
  assert.ok(!('incumbentBreakdown' in off), 'no breakdown without an alternative');
  assert.strictEqual(runAbsSimulation({ ...base, switchingCost: 0 }).buyCount, off.buyCount, 'cost 0 and everyone on an alternative = no change');

  // Everyone must switch: price + cost against a uniform WTP. Expected share = (80 - (49 + 20)) / 50 = 22%
  const sw = runAbsSimulation({ ...base, switchingCost: 20 });
  assert.ok(Math.abs(sw.pmfScore - 22) < 0.8, `pmf with a $20 switching cost (${sw.pmfScore})`);
  assert.strictEqual(sw.incumbentBreakdown.effectivePrice, 69);
  assert.strictEqual(sw.incumbentBreakdown.others.agents, 0);
  // Monotone: a higher cost never raises demand
  let prev = Infinity;
  for (const c of [0, 5, 10, 20, 40]) { const b = runAbsSimulation({ ...base, switchingCost: c }).buyCount; assert.ok(b <= prev); prev = b; }
  // What they stop paying lowers the effective price; net negative means a discount for them
  const disc = runAbsSimulation({ ...base, switchingCost: 5, incumbentPrice: 30 });
  assert.strictEqual(disc.incumbentBreakdown.effectivePrice, 24);
  assert.ok(disc.pmfScore > off.pmfScore, 'saving more than the switching cost helps');
  // A share: the others decide on price alone, the users face the higher price
  const mix = runAbsSimulation({ ...base, switchingCost: 20, incumbentShare: 0.6 });
  const ib = mix.incumbentBreakdown;
  assert.ok(Math.abs(ib.incumbentUsers.agents / 30000 - 0.6) < 0.01, 'about 60% use an alternative');
  assert.ok(Math.abs(ib.incumbentUsers.pmfScore - 22) < 1.5 && Math.abs(ib.others.pmfScore - off.pmfScore) < 1.5);
  assert.strictEqual(ib.incumbentUsers.agents + ib.others.agents, 30000);
  assert.strictEqual(runAbsSimulation({ ...base, switchingCost: 20, incumbentShare: 0 }).buyCount, off.buyCount, 'share 0 = nobody has an alternative');
  // The WTP draws do not depend on the switching options (clean comparisons)
  const d1 = runAbsSimulation({ ...base, numAgents: 50, agentDetailLimit: 50, switchingCost: 10, incumbentShare: 0.5 }).agentDetails.map(a => a.wtp);
  const d2 = runAbsSimulation({ ...base, numAgents: 50, agentDetailLimit: 50 }).agentDetails.map(a => a.wtp);
  assert.deepStrictEqual(d1, d2);
  // Same seed, same set of alternative users for different costs
  const u1 = runAbsSimulation({ ...base, numAgents: 500, switchingCost: 10, incumbentShare: 0.5 }).incumbentBreakdown.incumbentUsers.agents;
  const u2 = runAbsSimulation({ ...base, numAgents: 500, switchingCost: 30, incumbentShare: 0.5 }).incumbentBreakdown.incumbentUsers.agents;
  assert.strictEqual(u1, u2);
  // Works through the helpers: quickValidate, Monte Carlo, sweeps, segments
  assert.ok(quickValidate(49, 15, {}, { seed: 1, numAgents: 500, switchingCost: 20 }).pmfScore < quickValidate(49, 15, {}, { seed: 1, numAgents: 500 }).pmfScore);
  const mc0 = runMonteCarlo({ price: 49, runs: 20, seed: 1, numAgents: 100 }), mc1 = runMonteCarlo({ price: 49, runs: 20, seed: 1, numAgents: 100, switchingCost: 20 });
  assert.ok(mc1.pmfScore.mean < mc0.pmfScore.mean);
  const sp = sweepPrices({ minPrice: 30, maxPrice: 80, step: 10, runs: 10, numAgents: 100, switchingCost: 20 });
  assert.strictEqual(sp.points.find(p => p.price === 70).pmfScore, 0, 'a $70 price plus $20 exceeds everyone WTP');
  assert.ok(runAbsSimulation({ price: 40, numAgents: 200, seed: 1, wtpDistribution: 'segmented', switchingCost: 15, segments: [{ name: 'a', share: 1, wtpRange: [20, 90] }] }).segmentBreakdown);
  // Validation
  for (const bad of [{ switchingCost: -1 }, { switchingCost: 'x' }, { incumbentShare: 1.5 }, { incumbentShare: -0.1 }, { incumbentPrice: -2 }, { switchingCost: NaN }]) {
    assert.throws(() => runAbsSimulation({ ...base, ...bad }), RangeError, `should reject ${JSON.stringify(bad)}`);
  }

  // CLI
  const fs5 = require('fs'), os5 = require('os'), path5 = require('path');
  const out = cli('49', '--seed', '1', '--agents', '2000', '--switching-cost', '20', '--incumbent-share', '0.6');
  assert.ok(out.includes('Alternative: 60% of customers use one today') && out.includes('effective price of $69.00') && out.includes('Using an alternative:'), out);
  assert.ok(!cli('49', '--seed', '1').includes('Alternative:'), 'nothing changes without the flags');
  assert.ok(cli('49', '--runs', '10', '--seed', '1', '--switching-cost', '20', '--incumbent-price', '5').includes('they face the price plus $15.00'));
  assert.ok(cli('sweep', '30', '80', '--step', '10', '--runs', '10', '--switching-cost', '20').includes('Alternative: 100%'));
  assert.ok(cli('check', '49', '--buyers', '40', '--total', '200', '--switching-cost', '20').includes('Check at $49'));
  const jsw = JSON.parse(cli('49', '--seed', '1', '--agents', '500', '--switching-cost', '20', '--format', 'json'));
  assert.ok(jsw.incumbentBreakdown && jsw.incumbentBreakdown.effectivePrice === 69, 'json carries the breakdown');
  const dir5 = fs5.mkdtempSync(path5.join(os5.tmpdir(), 'abs-sw-'));
  const cfg5 = path5.join(dir5, 'sw.json');
  fs5.writeFileSync(cfg5, JSON.stringify({ price: 49, switchingCost: 20, incumbentShare: 0.6, agents: 500 }));
  assert.ok(cli('--config', cfg5, '--seed', '1').includes('Alternative: 60%'), 'switching options in the config');
  const failsW = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsW('49', '--switching-cost', '-5').includes('--switching-cost'));
  assert.ok(failsW('49', '--incumbent-share', '1.5').includes('incumbentShare'));
  assert.ok(failsW('49', '--incumbent-price', 'abc').includes('--incumbent-price'));
  fs5.rmSync(dir5, { recursive: true, force: true });
}

// ---- Weighted features and must-haves ----
{
  const base = { price: 40, numAgents: 30000, seed: 3, wtpRange: [30, 80] };
  const ABC = ['Feature A', 'Feature B', 'Feature C'];
  const plain = runAbsSimulation({ ...base, featuresOffered: ABC });
  // Empty weights, or weight 1 everywhere, change nothing
  assert.strictEqual(runAbsSimulation({ ...base, featuresOffered: ABC, featureWeights: {} }).buyCount, plain.buyCount);
  assert.strictEqual(runAbsSimulation({ ...base, featuresOffered: ABC, featureWeights: { 'Feature A': 1, 'Feature B': 1 } }).buyCount, plain.buyCount);
  assert.ok(!('featureBreakdown' in plain));

  // Weights: offering the feature that matters most is worth more than offering one that does not
  const onlyA = ['Feature A'], onlyD = ['Feature D'];
  const heavyA = { 'Feature A': 5 };
  const a0 = runAbsSimulation({ ...base, featuresOffered: onlyA }).pmfScore, a5 = runAbsSimulation({ ...base, featuresOffered: onlyA, featureWeights: heavyA }).pmfScore;
  const d5 = runAbsSimulation({ ...base, featuresOffered: onlyD, featureWeights: heavyA }).pmfScore;
  assert.ok(a5 > a0 + 20, `A weighs more, offering A helps (${a0} -> ${a5})`);
  assert.ok(d5 < a5, 'offering a feature that weighs little is worth less');
  // Exact weighted coverage on one agent
  const ag = new UserAgent(0, 100, ['Feature A', 'Feature B'], 10);
  ag.evaluateProposition(50, ['Feature A'], 0.5, { weights: new Map([['Feature A', 3]]), mustHave: null });
  assert.strictEqual(ag.featuresCoverage, 3 / 4, 'weighted coverage = 3 / (3 + 1)');
  assert.strictEqual(ag.decision, 'buy');
  ag.evaluateProposition(50, ['Feature B'], 0.5, { weights: new Map([['Feature A', 3]]), mustHave: null });
  assert.strictEqual(ag.featuresCoverage, 1 / 4);
  assert.notStrictEqual(ag.decision, 'buy', 'below the minimum weighted coverage');
  ag.evaluateProposition(50, ['Feature A'], 0.5);
  assert.strictEqual(ag.featuresCoverage, 0.5, 'without a model every feature counts 1 (backwards compatible)');

  // Must-have: a missing one is a deal-breaker, whatever the price (even free)
  const must = runAbsSimulation({ ...base, featuresOffered: ABC, mustHave: ['Feature D'] });
  const fb = must.featureBreakdown;
  assert.strictEqual(fb.mustHave[0].offered, false);
  assert.ok(fb.dealbreakerCount > 0 && fb.dealbreakerCount === fb.mustHave[0].agentsNeedingIt);
  assert.ok(must.pmfScore < plain.pmfScore - 20);
  assert.strictEqual(must.maybeCount, runAbsSimulation({ ...base, featuresOffered: ABC, mustHave: ['Feature D'] }).maybeCount);
  const free = runAbsSimulation({ ...base, price: 0.01, featuresOffered: ABC, mustHave: ['Feature D'] });
  assert.strictEqual(free.buyCount, free.totalAgents - free.maybeCount - free.noBuyCount);
  assert.ok(free.noBuyCount >= free.featureBreakdown.dealbreakerCount, 'deal-breakers never buy, not even at a tiny price');
  // Offering it removes the deal-breakers
  const withD = runAbsSimulation({ ...base, featuresOffered: [...ABC, 'Feature D'], mustHave: ['Feature D'] });
  assert.strictEqual(withD.featureBreakdown.dealbreakerCount, 0);
  assert.ok(withD.pmfScore > plain.pmfScore, 'having the must-have and more features sells more');
  // Must-have for a feature you do offer changes nothing
  assert.strictEqual(runAbsSimulation({ ...base, featuresOffered: ABC, mustHave: ['Feature A'] }).buyCount, plain.buyCount);
  // Custom features from the persona and from segments are known names
  assert.ok(runAbsSimulation({ ...base, numAgents: 200, featuresOffered: ['Export'], persona: { featuresNeeded: ['Export', 'SSO'] }, mustHave: ['SSO'] }).featureBreakdown.dealbreakerCount > 0);
  assert.ok(runAbsSimulation({ price: 40, numAgents: 200, seed: 1, featuresOffered: ['x'], wtpDistribution: 'segmented', segments: [{ name: 'a', share: 1, wtpRange: [20, 90], featuresNeeded: ['x', 'y'] }], featureWeights: { y: 2 } }));
  // Through the helpers
  assert.ok(quickValidate(40, 15, {}, { seed: 1, numAgents: 500, featuresOffered: onlyA, featureWeights: heavyA }).pmfScore > quickValidate(40, 15, {}, { seed: 1, numAgents: 500, featuresOffered: onlyA }).pmfScore);
  assert.ok(runMonteCarlo({ price: 40, runs: 10, seed: 1, numAgents: 100, featuresOffered: ABC, mustHave: ['Feature D'] }).pmfScore.mean < runMonteCarlo({ price: 40, runs: 10, seed: 1, numAgents: 100, featuresOffered: ABC }).pmfScore.mean);
  // Validation
  for (const bad of [{ featureWeights: { 'Feature Z': 2 } }, { featureWeights: { 'Feature A': -1 } }, { featureWeights: { 'Feature A': 'x' } }, { featureWeights: [1] }, { featureWeights: null },
    { mustHave: 'Feature A' }, { mustHave: ['nope'] }, { mustHave: [''] }, { mustHave: [3] }]) {
    assert.throws(() => runAbsSimulation({ ...base, featuresOffered: ABC, ...bad }), e => e instanceof RangeError || e instanceof TypeError, `should reject ${JSON.stringify(bad)}`);
  }
  assert.throws(() => runAbsSimulation({ ...base, mustHave: ['Feature A'] }), /need featuresOffered/);

  // CLI
  const fs6 = require('fs'), os6 = require('os'), path6 = require('path');
  const out6 = cli('40', '--seed', '1', '--agents', '2000', '--features', 'Feature A,Feature B,Feature C', '--must-have', 'Feature D', '--feature-weights', 'Feature A=3');
  assert.ok(out6.includes('Must-have: Feature D (NOT offered)') && out6.includes('they never buy'), out6);
  assert.ok(!cli('40', '--seed', '1', '--features', 'Feature A').includes('Must-have'), 'nothing changes without the flags');
  assert.ok(cli('sweep', '30', '80', '--step', '10', '--runs', '10', '--features', 'Feature A', '--feature-weights', 'Feature A=5').includes('features: Feature A'));
  const dir6 = fs6.mkdtempSync(path6.join(os6.tmpdir(), 'abs-fw-'));
  const cfg6 = path6.join(dir6, 'fw.json');
  fs6.writeFileSync(cfg6, JSON.stringify({ price: 40, features: ['Feature A', 'Feature B'], featureWeights: { 'Feature A': 3 }, mustHave: ['Feature A'], agents: 500 }));
  assert.ok(cli('--config', cfg6, '--seed', '1').includes('Must-have: Feature A (offered)'), 'weights and must-haves in the config');
  const failsF = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsF('40', '--must-have', 'Feature A').includes('need --features'));
  assert.ok(failsF('40', '--features', 'Feature A', '--feature-weights', 'Feature A').includes('is not NAME=WEIGHT'));
  assert.ok(failsF('40', '--features', 'Feature A', '--feature-weights', 'Feature A=x').includes('is not NAME=WEIGHT'));
  assert.ok(failsF('40', '--features', 'Feature A', '--must-have', 'Nope').includes('unknown feature "Nope"'));
  fs6.rmSync(dir6, { recursive: true, force: true });
}

// ---- Retention and lifetime value ----
{
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(b)), `${m}: ${a} vs ${b}`);
  const { computeLifetime } = require('../src/simulation');
  // Closed forms: margin x sum of (survive / (1 + discount))^t
  let lt = computeLifetime({ price: 20, unitCost: 5, life: { churn: 0.1, horizon: 12, discount: 0, cac: 30 }, buyRate: 0.5, marketSize: 1000, fixedCost: 2000 });
  near(lt.ltv, 15 * (1 - Math.pow(0.9, 12)) / 0.1, 'ltv');
  near(lt.expectedMonths, Math.round((1 - Math.pow(0.9, 12)) / 0.1 * 100) / 100, 'expected months');
  assert.strictEqual(lt.paybackMonths, 3, 'margins 15, 28.5, 40.65: covers a CAC of 30 in month 3');
  near(lt.profitPerBuyer, lt.ltv - 30, 'profit per buyer'); near(lt.profitPerCustomer, 0.5 * (lt.ltv - 30), 'profit per customer');
  near(lt.netProfit, 1000 * 0.5 * (lt.ltv - 30) - 2000, 'net profit'); assert.strictEqual(lt.breaksEven, true);
  near(lt.ltvToCac, lt.ltv / 30, 'ltv/cac');
  lt = computeLifetime({ price: 10, life: { churn: 0, horizon: 3, discount: 0.1 }, buyRate: 1 });
  near(lt.ltv, 10 * (1 + 1 / 1.1 + 1 / 1.21), 'discounted ltv without churn'); assert.ok(!('ltvToCac' in lt) && !('paybackMonths' in lt));
  assert.strictEqual(computeLifetime({ price: 20, life: { churn: 0, horizon: 6, discount: 0 }, buyRate: 1 }).ltv, 120, 'no churn: price x horizon');
  assert.strictEqual(computeLifetime({ price: 20, life: { churn: 1, horizon: 12, discount: 0 }, buyRate: 1 }).ltv, 20, 'everyone leaves after the first payment');
  assert.strictEqual(computeLifetime({ price: 20, unitCost: 25, life: { churn: 0.1, horizon: 12, discount: 0, cac: 10 }, buyRate: 1 }).paybackMonths, null, 'a negative margin never pays back');
  assert.strictEqual(computeLifetime({ price: 20, life: { churn: 0.1, horizon: 12, discount: 0, cac: 0 }, buyRate: 1 }).ltvToCac, null);
  assert.strictEqual(computeLifetime({ price: 20, life: { churn: 0.1, horizon: 2, discount: 0, cac: 500 }, buyRate: 1 }).paybackMonths, null, 'not within the horizon');

  const base = { price: 49, numAgents: 5000, seed: 1, wtpRange: [30, 80], unitCost: 10 };
  const off = runAbsSimulation(base), on = runAbsSimulation({ ...base, churn: 0.08, cac: 60, marketSize: 1000, fixedCost: 5000 });
  assert.ok(!('lifetime' in off), 'nothing changes without churn');
  assert.deepStrictEqual({ ...on, lifetime: undefined, expectedBuyers: undefined, expectedNetProfit: undefined, breaksEven: undefined, breakEvenUnits: undefined }, { ...off, lifetime: undefined, expectedBuyers: undefined, expectedNetProfit: undefined, breaksEven: undefined, breakEvenUnits: undefined }, 'the single-purchase results are untouched');
  assert.strictEqual(on.lifetime.horizon, 12); assert.strictEqual(on.lifetime.discount, 0); assert.strictEqual(on.lifetime.cac, 60);
  near(on.lifetime.profitPerCustomer, (on.buyCount / on.totalAgents) * (on.lifetime.ltv - 60), 'profit per customer follows the buy rate');
  // Lower churn, longer horizon, lower discount all raise the LTV
  const v = o => runAbsSimulation({ ...base, ...o }).lifetime.ltv;
  assert.ok(v({ churn: 0.02 }) > v({ churn: 0.1 }) && v({ churn: 0.1, horizon: 24 }) > v({ churn: 0.1, horizon: 12 }) && v({ churn: 0.1, discount: 0.02 }) < v({ churn: 0.1 }));
  // Without a unit cost the value is revenue
  near(runAbsSimulation({ price: 49, numAgents: 100, seed: 1, churn: 0 }).lifetime.ltv, 49 * 12, 'revenue LTV');
  // Helpers
  assert.ok(quickValidate(49, 15, {}, { seed: 1, numAgents: 300, churn: 0.1 }).lifetime.ltv > 0);
  const mc = runMonteCarlo({ ...base, runs: 20, numAgents: 100, churn: 0.1, cac: 50, marketSize: 1000, fixedCost: 1000 });
  assert.ok(mc.lifetime.profitPerCustomer.p10 <= mc.lifetime.profitPerCustomer.p90 && mc.lifetime.probBreakEven >= 0 && mc.lifetime.netProfit.mean !== undefined);
  assert.ok(!('lifetime' in runMonteCarlo({ ...base, runs: 5, numAgents: 50 })));
  const sw = sweepPrices({ minPrice: 20, maxPrice: 80, step: 20, runs: 10, numAgents: 100, seed: 1, unitCost: 10, churn: 0.1, cac: 40 });
  assert.ok(sw.points.every(p => p.lifetime && p.lifetime.range.profitPerCustomer.p10 <= p.lifetime.range.profitPerCustomer.p90));
  assert.ok(sw.points.includes(sw.best.lifetime) && sw.points.every(p => p.lifetime.profitPerCustomer <= sw.best.lifetime.lifetime.profitPerCustomer));
  assert.ok(!('lifetime' in sweepPrices({ minPrice: 20, maxPrice: 80, step: 20, runs: 5, numAgents: 50, seed: 1 }).best));
  // Validation
  for (const bad of [{ churn: -0.1 }, { churn: 1.5 }, { churn: NaN }, { churn: 0.1, horizon: 0 }, { churn: 0.1, horizon: 2.5 }, { churn: 0.1, horizon: 601 }, { churn: 0.1, discount: -0.1 }, { churn: 0.1, cac: -1 }]) {
    assert.throws(() => runAbsSimulation({ ...base, ...bad }), RangeError, `should reject ${JSON.stringify(bad)}`);
  }
  for (const bad of [{ horizon: 6 }, { discount: 0.1 }, { cac: 5 }]) assert.throws(() => runAbsSimulation({ ...base, ...bad }), /need churn/);

  // CLI
  const out7 = cli('29', '--seed', '1', '--agents', '500', '--cost', '6', '--churn', '0.05', '--cac', '80');
  assert.ok(out7.includes('Lifetime (churn 5% a month, 12 months)') && out7.includes('LTV/CAC') && out7.includes('pays back in'), out7);
  assert.ok(!cli('29', '--seed', '1', '--agents', '500').includes('Lifetime'), 'nothing changes without --churn');
  assert.ok(cli('29', '--seed', '1', '--agents', '100', '--runs', '10', '--cost', '6', '--churn', '0.05').includes('over the horizon'));
  assert.ok(cli('sweep', '10', '60', '--step', '10', '--runs', '5', '--agents', '50', '--churn', '0.05', '--cac', '80').includes('maximizes lifetime profit'));
  assert.ok(cli('29', '--seed', '1', '--agents', '100', '--churn', '0.05', '--format', 'csv').split('\n')[0].endsWith('ltv,lifetime_profit_per_customer'));
  assert.ok(cli('29', '--seed', '1', '--agents', '100', '--churn', '0.05', '--format', 'json').includes('"lifetime"'));
  const failsL = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsL('29', '--cac', '10').includes('need --churn'));
  assert.ok(failsL('29', '--churn', '1.5').includes('between 0 and 1'));
  assert.ok(failsL('29', '--churn', '0.1', '--horizon', '2.5').includes('--horizon must be an integer'));
  assert.ok(failsL('29', '--churn', '0.1', '--discount', '-1').includes('--discount'));
  const fs7 = require('fs'), os7 = require('os'), path7 = require('path');
  const dir7 = fs7.mkdtempSync(path7.join(os7.tmpdir(), 'abs-ltv-'));
  const cfg7 = path7.join(dir7, 'ltv.json');
  fs7.writeFileSync(cfg7, JSON.stringify({ price: 29, cost: 6, churn: 0.05, horizon: 6, cac: 80, agents: 300 }));
  assert.ok(cli('--config', cfg7, '--seed', '1').includes('6 months'), 'churn, horizon and cac in the config');
  fs7.rmSync(dir7, { recursive: true, force: true });
}

// ---- Feature impact ranking ----
{
  const { featureImpact } = require('../src/simulation');
  const ABC = ['Feature A', 'Feature B', 'Feature C'];
  const base = { price: 40, wtpRange: [30, 80], seed: 3, runs: 10, numAgents: 1000, featuresOffered: ABC };
  const r = featureImpact(base);
  assert.deepStrictEqual(r.features.map(f => f.feature).sort(), ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E']);
  assert.strictEqual(r.baseline.pmfScore, runMonteCarlo({ price: 40, wtpRange: [30, 80], seed: 3, runs: 10, numAgents: 1000, featuresOffered: ABC }).pmfScore.mean, 'the baseline is the Monte Carlo mean on the same seeds');
  for (const f of r.features) {
    assert.strictEqual(f.action, ABC.includes(f.feature) ? 'remove' : 'add');
    assert.ok(Math.abs(r.baseline.pmfScore + f.delta - f.pmfScore) < 0.02, `${f.feature}: baseline + delta = variant`);
    assert.ok(f.low <= f.delta && f.delta <= f.high);
    assert.ok(f.action === 'add' ? f.delta > 0 : f.delta < 0, 'adding helps, removing hurts');
    assert.ok(Math.abs(f.revenueDelta - 40 * f.delta / 100) < 1e-6);
    assert.strictEqual(f.significant, true);
  }
  for (let i = 1; i < r.features.length; i++) assert.ok(Math.abs(r.features[i - 1].delta) >= Math.abs(r.features[i].delta), 'sorted by impact');
  assert.deepStrictEqual(featureImpact(base), r, 'reproducible');
  // Weights and must-haves reorder the ranking: a feature that weighs 6 beats the rest; a missing must-have beats everything
  const wtd = featureImpact({ ...base, featuresOffered: ['Feature A'], featureWeights: { 'Feature D': 6 } });
  assert.strictEqual(wtd.features[0].feature, 'Feature D');
  const must = featureImpact({ ...base, featuresOffered: ['Feature A'], mustHave: ['Feature E'] });
  assert.strictEqual(must.features[0].feature, 'Feature E');
  assert.ok(must.features[0].delta > 20);
  // A feature that weighs 0 does nothing: adding it changes no one's decision
  const zero = featureImpact({ ...base, featuresOffered: ['Feature A'], featureWeights: { 'Feature D': 0 } });
  const dz = zero.features.find(f => f.feature === 'Feature D');
  assert.ok(dz.delta === 0 && dz.significant === false && zero.features.find(f => f.feature === 'Feature B').delta > 0);
  // Custom feature names from the persona are candidates
  assert.ok(featureImpact({ ...base, featuresOffered: ['Export'], persona: { featuresNeeded: ['Export', 'SSO'] }, numAgents: 200, runs: 4 }).features.some(f => f.feature === 'SSO'));
  assert.strictEqual(featureImpact({ ...base, featuresOffered: [], runs: 3, numAgents: 100 }).baseline.pmfScore, 0);
  assert.strictEqual(featureImpact({ ...base, runs: 1, numAgents: 100 }).features[0].significant, false, 'one run has no interval');
  assert.throws(() => featureImpact({ price: 40 }), /needs featuresOffered/);
  assert.throws(() => featureImpact({ ...base, runs: 0 }), RangeError);
  assert.throws(() => featureImpact({ ...base, numAgents: 0 }), RangeError);
  assert.throws(() => featureImpact({ ...base, mustHave: ['nope'] }), RangeError);

  // CLI
  const out8 = cli('impact', '40', '--features', 'Feature A,Feature B,Feature C', '--wtp', '30,80', '--seed', '3', '--runs', '5', '--agents', '300');
  assert.ok(out8.includes('Feature impact at $40') && out8.includes('Biggest gain: add Feature') && out8.includes('Feature A  remove'), out8);
  const csv8 = cli('impact', '40', '--features', 'Feature A', '--runs', '3', '--agents', '100', '--format', 'csv').split('\n');
  assert.strictEqual(csv8[0], 'feature,action,pmf_score,delta_pts,delta_lo,delta_hi,significant,revenue_delta');
  assert.strictEqual(csv8.filter(Boolean).length, 6);
  assert.ok(Array.isArray(JSON.parse(cli('impact', '40', '--features', 'Feature A', '--runs', '3', '--agents', '100', '--format', 'json')).features));
  const failsI = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsI('impact', '40').includes('impact needs --features'));
  assert.ok(failsI('impact').includes('impact needs <price>'));
  assert.ok(failsI('impact', '40', '--features', 'Feature A', '--must-have', 'Nope').includes('unknown feature'));
}

// ---- Anchors from shelf prices (tools/anchors) ----
{
  const A = require('../tools/anchors/anchors.js');
  const near = (a, b, m) => assert.ok(Math.abs(a - b) < 1e-9, `${m}: ${a} vs ${b}`);
  // Sizes in product names
  const sz = n => A.parseSize(n);
  assert.deepStrictEqual(sz('Lata 410g'), { kind: 'g', amount: 410 });
  assert.deepStrictEqual(sz('CHIFLE x 120 g.'), { kind: 'g', amount: 120 });
  assert.deepStrictEqual(sz('Aceite 1 L'), { kind: 'ml', amount: 1000 });
  assert.deepStrictEqual(sz('Cafe 0,5 kg'), { kind: 'g', amount: 500 });
  assert.deepStrictEqual(sz('Gloria 6 x 410 g'), { kind: 'g', amount: 2460 });
  assert.deepStrictEqual(sz('Jugo 1.5lt'), { kind: 'ml', amount: 1500 });
  assert.strictEqual(sz('Pack x6 Leche Gloria'), null, 'no size');
  assert.strictEqual(sz('Leche Tottus Sixpack Lata 410 g'), null, 'a pack without a multiplier is ambiguous, not one 410 g unit');
  assert.strictEqual(sz('Vitamina B12'), null);
  near(A.quantile([1, 2, 3, 4, 5], 0.5), 3, 'median'); near(A.quantile([1, 2, 3, 4, 5], 0.9), 4.6, 'p90'); near(A.quantile([7], 0.9), 7, 'single value');
  // CSV with quotes and commas
  assert.deepStrictEqual(A.parseCsv('name,price\n"Leche, entera 400g",4.5\nArroz 1kg,3\n'), [{ name: 'Leche, entera 400g', price: '4.5' }, { name: 'Arroz 1kg', price: '3' }]);

  const row = (name, price, store, extra = {}) => ({ product_id: name, name, price, list_price: price, store, currency: 'PEN', queried_at: '2026-12-01T00:00:00Z', ...extra });
  const rows = [row('Leche X 400g', 4.0, 's1'), row('Leche Y 400 g', 4.8, 's2'), row('Leche Z 1 kg', 10, 's1'), row('Leche W 6 x 400 g', 24, 's3'), row('Leche V 800g', 12, 's2'), row('Leche U Sixpack 400g', 20, 's3'),
    row('Leche X 400g', 9, 's1', { queried_at: '2026-11-01T00:00:00Z' }), row('Arroz 1kg', 3.5, 's1')];
  // per 100 g: 1.0, 1.2, 1.0, 1.0, 1.5 (the sixpack is ambiguous, the older X snapshot and the rice are out)
  const r = A.buildAnchors(rows, { unit: 'g', use: 'incumbent', match: 'leche' });
  assert.strictEqual(r.stats.n, 5); assert.strictEqual(r.stats.stores, 3); assert.strictEqual(r.counts.noSize, 1);
  assert.strictEqual(r.stats.min, 1); assert.strictEqual(r.stats.p50, 1); assert.strictEqual(r.stats.p75, 1.2); assert.strictEqual(r.stats.p90, 1.38); assert.strictEqual(r.stats.max, 1.5);
  assert.strictEqual(r.config.incumbentPrice, 1); assert.ok(!('wtpGrid' in r.config)); assert.strictEqual(r.stats.unit, '100 g');
  assert.deepStrictEqual(A.buildAnchors(rows, { unit: 'g', use: 'wtp-grid', match: 'leche' }).config.wtpGrid, [[1, 1.38], [1, 1.2]], 'distinct scenarios only');
  assert.strictEqual(A.buildAnchors(rows, { unit: 'g', use: 'incumbent', match: 'leche', per: 1000 }).stats.p50, 10, 'per 1000 g');
  assert.strictEqual(A.buildAnchors(rows, { unit: 'each', use: 'incumbent', match: 'leche' }).stats.n, 6, 'per item uses every price');
  assert.strictEqual(A.buildAnchors(rows, { unit: 'g', use: 'incumbent', match: 'LECHE', exclude: 'Z,W' }).stats.n, 3, 'exclude, case-insensitive');
  assert.throws(() => A.buildAnchors(rows, { unit: 'g', use: 'incumbent', match: 'leche', store: 's3' }), /"matched":2/, 'store filter keeps 2 rows');
  assert.throws(() => A.buildAnchors(rows, { unit: 'g', use: 'incumbent', match: 'leche', store: 's2' }), /only 2 comparable/, 'fewer than 3 products is not enough');
  assert.strictEqual(A.buildAnchors(rows.map(x => ({ ...x, list_price: x.price * 2 })), { unit: 'g', use: 'incumbent', match: 'leche', priceField: 'list' }).stats.p50, 2, 'list price');
  assert.throws(() => A.buildAnchors(rows, { unit: 'g', use: 'incumbent', match: 'leche', maxAgeDays: 5, now: '2027-01-01' }), /only 0 comparable/);
  assert.strictEqual(A.buildAnchors(rows, { unit: 'g', use: 'incumbent', match: 'leche', maxAgeDays: 40, now: '2026-12-10' }).stats.n, 5, 'recent snapshots');
  assert.throws(() => A.buildAnchors([...rows, row('Leche Q 400g', 5, 's1', { currency: 'USD' })], { unit: 'g', use: 'incumbent', match: 'leche' }), /mix currencies/);
  assert.ok(A.buildAnchors([...rows, row('Leche Q 400g', 5, 's1', { currency: 'USD' })], { unit: 'g', use: 'incumbent', match: 'leche', currency: 'pen' }).stats.n === 5);
  assert.throws(() => A.buildAnchors(rows, { unit: 'kg', use: 'incumbent' }), /--unit/);
  assert.throws(() => A.buildAnchors(rows, { unit: 'g', use: 'both' }), /--use/);
  assert.throws(() => A.buildAnchors(rows, { unit: 'ml', use: 'incumbent', match: 'leche' }), /only 0 comparable/);
  assert.throws(() => A.buildAnchors(rows.slice(0, 2), { unit: 'g', use: 'incumbent' }), /only 2 comparable/);
  assert.throws(() => A.buildAnchors(['a', 'b', 'c', 'd'].map(n => row(`Leche ${n} 100g`, 1, 's1')), { unit: 'g', use: 'wtp-grid' }), /too similar/);

  // The tool end to end, and its output is a valid abs --config
  const fs8 = require('fs'), os8 = require('os'), path8 = require('path'), { spawnSync } = require('child_process');
  const dir8 = fs8.mkdtempSync(path8.join(os8.tmpdir(), 'abs-anchors-'));
  const data8 = path8.join(dir8, 'prices.json'), csv8 = path8.join(dir8, 'prices.csv'), cfgI = path8.join(dir8, 'inc.json'), cfgW = path8.join(dir8, 'wtp.json');
  fs8.writeFileSync(data8, JSON.stringify({ data: rows }));
  fs8.writeFileSync(csv8, 'name,price,store,currency\n' + rows.map(x => `"${x.name}",${x.price},${x.store},${x.currency}`).join('\n') + '\n');
  const tool = (...a) => spawnSync(process.execPath, [path8.join(__dirname, '..', 'tools', 'anchors', 'anchors.js'), ...a], { encoding: 'utf8' });
  const t1 = tool(data8, '--unit', 'g', '--use', 'incumbent', '--match', 'leche', '--out', cfgI);
  assert.strictEqual(t1.status, 0, t1.stderr); assert.ok(t1.stdout.includes('Comparable products: 5 in 3 stores') && t1.stdout.includes('Alternative price (median): 1.00 PEN per 100 g'), t1.stdout);
  assert.strictEqual(tool(csv8, '--unit', 'g', '--use', 'incumbent', '--match', 'leche', '--exclude', 'sixpack').status, 0, 'the CSV input works');
  assert.strictEqual(tool(data8, '--unit', 'g', '--use', 'wtp-grid', '--match', 'leche', '--out', cfgW).status, 0);
  assert.deepStrictEqual(JSON.parse(fs8.readFileSync(cfgI, 'utf8')).incumbentPrice, 1);
  assert.strictEqual(spawnSync(process.execPath, [path8.join(__dirname, '..', 'src', 'cli.js'), 'sweep', '0.8', '1.6', '--step', '0.2', '--runs', '5', '--agents', '60', '--config', cfgW, '--seed', '1'], { encoding: 'utf8' }).status, 0, 'wtpGrid config runs in abs');
  assert.strictEqual(spawnSync(process.execPath, [path8.join(__dirname, '..', 'src', 'cli.js'), '1.2', '--agents', '100', '--config', cfgI, '--seed', '1'], { encoding: 'utf8' }).status, 0, 'incumbentPrice config runs in abs');
  assert.ok(tool(data8, '--use', 'incumbent').stderr.includes('--unit is required'));
  assert.ok(tool(data8, '--unit', 'g').stderr.includes('--use is required'));
  assert.ok(tool().stderr.includes('needs exactly one input FILE'));
  assert.ok(tool(path8.join(dir8, 'nope.json'), '--unit', 'g', '--use', 'incumbent').stderr.includes('nope.json'));
  assert.ok(tool(data8, '--unit', 'g', '--use', 'incumbent', '--bogus').stderr.includes('unknown option'));
  fs8.rmSync(dir8, { recursive: true, force: true });
}

// ---- Bayesian learning of the WTP scale ----
{
  const { learnWtpScale } = require('../src/simulation');
  const rng8 = createRng(99);
  const trueRate = (p, o) => runAbsSimulation({ price: p, numAgents: 200000, seed: 5, agentDetailLimit: 0, wtpRange: [30, 80], ...o }).buyCount / 200000;
  const draw = (n, q) => { let c = 0; for (let i = 0; i < n; i++) if (rng8() < q) c++; return c; };
  // Data generated by a market whose WTP is really x1.4 the assumption
  const world = (prices, n, o = {}) => prices.map(price => ({ price, total: n, buyers: draw(n, trueRate(price, { wtpRange: [42, 112], ...o })) }));
  const L = (observations, o = {}) => learnWtpScale({ observations, wtpRange: [30, 80], seed: 1, simAgents: 4000, ...o });

  const obs = world([49, 69], 500);
  const r = L(obs);
  const sc = r.posterior.scale;
  assert.ok(sc.low <= 1.4 && 1.4 <= sc.high, `the 95% interval ${sc.low}-${sc.high} contains the true x1.4`);
  assert.ok(Math.abs(sc.median - 1.4) < 0.08, `posterior median ${sc.median} close to 1.4`);
  assert.ok(sc.low < sc.median && sc.median < sc.high);
  assert.ok(r.fit.every(f => !f.misfit && f.predicted.low <= f.observed && f.observed <= f.predicted.high), 'a well specified market fits');
  assert.ok(Math.abs(r.posterior.grid.weight.reduce((a, b) => a + b, 0) - 1) < 1e-4, 'the posterior sums to 1');
  assert.strictEqual(r.edge, false);
  assert.deepStrictEqual(r.posterior.wtpRange.assumed, [30, 80]); assert.ok(Math.abs(r.posterior.wtpRange.median[0] - 30 * sc.median) < 0.02);
  assert.deepStrictEqual(L(obs), r, 'reproducible');
  // More data, narrower interval; a lower observed rate means a lower scale
  const big = L(world([49, 69], 4000)).posterior.scale, small = L(world([49, 69], 60)).posterior.scale;
  assert.ok(big.high - big.low < sc.high - sc.low && sc.high - sc.low < small.high - small.low, 'the interval narrows with more data');
  assert.ok(L([{ price: 49, buyers: 60, total: 200 }]).posterior.scale.median < L([{ price: 49, buyers: 100, total: 200 }]).posterior.scale.median, 'fewer buyers, lower WTP');
  // With almost no data the posterior stays near the prior; a tighter prior shrinks toward the assumption
  const tiny = L([{ price: 49, buyers: 4, total: 5 }]).posterior.scale;
  assert.ok(tiny.low < 1 && tiny.high > 1.4, 'five people say little');
  const loose = L([{ price: 49, buyers: 100, total: 200 }], { priorSd: 2 }).posterior.scale.median, tight = L([{ price: 49, buyers: 100, total: 200 }], { priorSd: 0.05 }).posterior.scale.median;
  assert.ok(Math.abs(tight - 1) < Math.abs(loose - 1), 'a tighter prior stays closer to x1');
  // A wrong shape is detected: lognormal truth, assumed uniform, three prices, lots of people
  const skew = world([35, 55, 90], 5000, { wtpDistribution: 'lognormal', wtpRange: [20, 120] });
  assert.ok(L(skew).fit.some(f => f.misfit), 'the shape does not fit');
  // Far-off assumption hits the edge of the explored scales
  assert.strictEqual(L([{ price: 500, buyers: 199, total: 200 }]).edge, true);
  // Predictions for other prices
  const pr = L(obs, { predictPrices: [30, 50, 60, 70, 90, 120], unitCost: 10 });
  assert.strictEqual(pr.metric, 'profit');
  assert.ok(Math.abs(pr.predictions.reduce((a, x) => a + x.probBest, 0) - 1) < 2e-3, 'the best-price probabilities sum to 1');
  for (const x of pr.predictions) assert.ok(x.pmfScore.low <= x.pmfScore.mean + 0.006 && x.pmfScore.mean <= x.pmfScore.high + 0.006 && x.expected.low <= x.expected.mean + 1e-6 && x.expected.mean <= x.expected.high + 1e-6, `band order at $${x.price}: ${JSON.stringify(x)}`);
  for (let i = 1; i < pr.predictions.length; i++) assert.ok(pr.predictions[i].pmfScore.mean <= pr.predictions[i - 1].pmfScore.mean, 'demand falls with price');
  assert.strictEqual(pr.best.price, pr.predictions.reduce((b, x) => (x.expected.mean > b.expected.mean ? x : b)).price);
  assert.ok(pr.best.price >= 50 && pr.best.price <= 70, `the best price is ${pr.best.price}`);
  const at69 = pr.predictions.find(x => x.price === 70).pmfScore;
  assert.ok(Math.abs(at69.mean - 100 * trueRate(70, { wtpRange: [42, 112] })) < 6, 'the prediction matches the true market');
  assert.strictEqual(L(obs, { predictPrices: [50, 60] }).metric, 'revenue');
  assert.ok(!('predictions' in r));
  // Other WTP assumptions
  const samples = Array.from({ length: 200 }, (_, i) => 20 + i * 0.4);
  assert.ok(L([{ price: 50, buyers: 50, total: 200 }], { wtpRange: undefined, wtpSamples: samples }).posterior.scale.median > 0 && !('wtpRange' in L([{ price: 50, buyers: 50, total: 200 }], { wtpRange: undefined, wtpSamples: samples }).posterior));
  // Validation
  const bad = [[{ observations: [] }], [{ observations: 'x' }], [{ observations: [{ price: 49, buyers: 5, total: 0 }] }], [{ observations: [{ price: 49, buyers: 9, total: 5 }] }], [{ observations: [{ price: 0, buyers: 1, total: 5 }] }],
    [{ observations: [{ price: 49, buyers: 1.5, total: 5 }] }], [{ observations: [{ price: 49, buyers: 1, total: 5 }], priorSd: 0 }], [{ observations: [{ price: 49, buyers: 1, total: 5 }], priorSd: 6 }],
    [{ observations: [{ price: 49, buyers: 1, total: 5 }], simAgents: 100 }], [{ observations: [{ price: 49, buyers: 1, total: 5 }], predictPrices: [] }], [{ observations: [{ price: 49, buyers: 1, total: 5 }], predictPrices: [-1] }],
    [{ observations: [{ price: 49, buyers: 1, total: 5 }], unitCost: -2 }], [{ observations: Array.from({ length: 21 }, () => ({ price: 49, buyers: 1, total: 5 })) }]];
  for (const [o] of bad) assert.throws(() => learnWtpScale(o), RangeError, `should reject ${JSON.stringify(o).slice(0, 80)}`);

  // CLI
  const out9 = cli('learn', '30', '100', '--step', '10', '--wtp', '30,80', '--observed', '49:184/200,69:116/200', '--cost', '10', '--seed', '1', '--agents', '3000');
  assert.ok(out9.includes('Learning the WTP scale from 2 observations') && out9.includes('Posterior: WTP ×1.') && out9.includes('consistent') && out9.includes('P(best)') && out9.includes('Best tested price by expected profit'), out9);
  assert.ok(cli('learn', '--wtp', '30,80', '--observed', '49:31/200', '--agents', '2000').includes('Add a price range'));
  assert.ok(Array.isArray(JSON.parse(cli('learn', '30', '60', '--step', '10', '--wtp', '30,80', '--observed', '49:100/200', '--format', 'json', '--agents', '2000')).predictions));
  assert.ok(cli('learn', '30', '60', '--step', '10', '--wtp', '30,80', '--observed', '49:100/200', '--format', 'csv', '--agents', '2000').split('\n')[0].startsWith('price,pmf_mean'));
  assert.ok(cli('learn', '--wtp', '30,80', '--observed', '49:100/200,59:80/200', '--format', 'csv', '--agents', '2000').split('\n')[0].startsWith('price,buyers,total'));
  const fs9 = require('fs'), os9 = require('os'), path9 = require('path');
  const dir9 = fs9.mkdtempSync(path9.join(os9.tmpdir(), 'abs-learn-'));
  const cfg9 = path9.join(dir9, 'obs.json');
  fs9.writeFileSync(cfg9, JSON.stringify({ wtp: '30,80', observed: [{ price: 49, buyers: 100, total: 200 }, { price: 59, buyers: 80, total: 200 }], priorSd: 1 }));
  assert.ok(cli('learn', '--config', cfg9, '--agents', '2000').includes('--prior-sd 1'), 'observed and priorSd in the config');
  fs9.rmSync(dir9, { recursive: true, force: true });
  const failsB = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsB('learn', '--wtp', '30,80').includes('learn needs --observed'));
  assert.ok(failsB('learn', '--observed', '49:bad').includes('is not PRICE:BUYERS/TOTAL'));
  assert.ok(failsB('learn', '30', '--observed', '49:1/5').includes('learn needs'));
  assert.ok(failsB('learn', '90', '30', '--observed', '49:1/5').includes('<max> must be greater'));
  assert.ok(failsB('learn', '--observed', '49:9/5').includes('invalid buyers'));
  assert.ok(failsB('learn', '--observed', '49:1/5', '--agents', '100').includes('between 500 and 100000'));
}

// ---- Documentation: links, images and the reference stay in sync ----
{
  const fsd = require('fs'), pathd = require('path'), { spawnSync } = require('child_process');
  const root = pathd.join(__dirname, '..');
  const slugOf = h => h.replace(/`/g, '').toLowerCase().replace(/[^\w\- ]/g, '').replace(/ /g, '-');
  const files = ['README.md', ...fsd.readdirSync(pathd.join(root, 'docs')).filter(f => f.endsWith('.md')).map(f => 'docs/' + f)];
  for (const f of files) {
    const text = fsd.readFileSync(pathd.join(root, f), 'utf8');
    for (const m of text.matchAll(/!?\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const url = m[1];
      if (/^https?:/.test(url)) continue;
      const [rel, anchor] = url.split('#');
      const target = rel ? pathd.join(root, pathd.dirname(f), rel) : pathd.join(root, f);
      assert.ok(fsd.existsSync(target), `${f}: "${url}" points to a file that does not exist`);
      if (anchor && target.endsWith('.md')) {
        const heads = fsd.readFileSync(target, 'utf8').split('\n').filter(l => /^#{1,6} /.test(l)).map(l => slugOf(l.replace(/^#+ /, '')));
        assert.ok(heads.includes(anchor), `${f}: "${url}" points to a heading that does not exist`);
      }
    }
  }
  const help = spawnSync(process.execPath, [pathd.join(root, 'src', 'cli.js'), '--help'], { encoding: 'utf8' }).stdout.trim();
  assert.ok(fsd.readFileSync(pathd.join(root, 'docs', 'reference.md'), 'utf8').includes(help), 'docs/reference.md must contain the current output of abs --help (regenerate it when you change the options)');
  assert.ok(fsd.readFileSync(pathd.join(root, 'README.md'), 'utf8').split('\n').length <= 420, 'the README is a visual tour of the project: keep it under 420 lines and put the detail in docs/');
}

// ---- Price experiment: how long does it take to find the price by testing it? ----
{
  const { runPriceExperiment } = require('../src/simulation');
  const base = { wtpRange: [30, 80], seed: 1 };
  const E = (o = {}) => runPriceExperiment({ ...base, prices: [20, 49, 90], visitors: 1200, runs: 20, ...o });
  const r = E();
  assert.deepStrictEqual(r.strategies.map(x => x.name), ['thompson', 'epsilon-greedy', 'ab-test']);
  assert.strictEqual(r.metric, 'revenue'); assert.deepStrictEqual(r.prices, [20, 49, 90]);
  assert.deepStrictEqual(E(), r, 'reproducible');
  // The truth: value = price x buy rate, and the best price is the argmax
  for (const t of r.truth.prices) assert.ok(Math.abs(t.value - t.price * t.buyRate) < 0.002 * t.price, `value of $${t.price}`);
  assert.strictEqual(r.truth.best.price, 49); assert.strictEqual(r.truth.prices.filter(t => t.nearBest).length, 1);
  assert.ok(Math.abs(r.truth.best.value - 49 * runAbsSimulation({ price: 49, numAgents: 200000, seed: 9, wtpRange: [30, 80], agentDetailLimit: 0 }).buyCount / 200000) < 0.6, 'the truth matches an independent large cohort');
  assert.deepStrictEqual(r.checkpoints.slice(-1), [1200]); assert.ok(r.checkpoints.every((c, i) => i === 0 || c > r.checkpoints[i - 1]));
  for (const x of r.strategies) {
    assert.ok(x.value <= r.truth.best.value + 1e-9 && x.pctOfBest <= 100 && x.pctOfBest > 0, `${x.name} cannot beat always charging the best price`);
    assert.ok(Math.abs(x.lostPerVisitor - (r.truth.best.value - x.value)) < 1e-6);
    assert.ok(x.curve.every(c => c.found >= 0 && c.found <= 1) && x.found === x.curve[x.curve.length - 1].found);
    assert.ok(Math.abs(x.chosenShare.reduce((a, c) => a + c.share, 0) - 1) < 1e-3 && Math.abs(x.recommended.reduce((a, c) => a + c.share, 0) - 1) < 1e-3);
  }
  const by = n => r.strategies.find(x => x.name === n);
  // In an easy market the bandit finds the price fast and loses little; the A/B test keeps paying for the test phase
  assert.ok(by('thompson').found >= 0.9 && by('thompson').visitorsFor90 !== null && by('thompson').visitorsFor90 <= 1200);
  assert.ok(by('thompson').value > by('ab-test').value && by('thompson').value >= by('epsilon-greedy').value - 0.05, 'the bandit loses less than the A/B test');
  assert.ok(by('thompson').pctOfBest > 90 && by('thompson').shareAtNearBest > by('ab-test').shareAtNearBest);
  // A/B test arithmetic: with 3 prices and 1200 visitors, 25% in the test = 100 visitors per price; everyone else gets the winner
  const ab = runPriceExperiment({ ...base, prices: [20, 49, 90], visitors: 1200, runs: 10, strategies: ['ab-test'] }).strategies[0];
  assert.ok(ab.chosenShare.every(c => c.share >= 100 / 1200 - 1e-3), 'every price got its share of the test');
  assert.ok(Math.abs(ab.chosenShare[1].share - (100 / 1200 + 0.75 * ab.recommended[1].share)) < 2e-3, 'the winner gets the rest');
  // More visitors: the bandit loses less per visitor
  const lost = v => runPriceExperiment({ ...base, prices: [30, 40, 50, 60], visitors: v, runs: 20, strategies: ['thompson'] }).strategies[0].lostPerVisitor;
  assert.ok(lost(3000) < lost(300), 'longer experiments lose less per visitor');
  // With a cost the score is profit, and the best price moves up
  const rev = runPriceExperiment({ ...base, prices: [30, 40, 50, 60, 70], visitors: 200, runs: 2 }), prof = runPriceExperiment({ ...base, prices: [30, 40, 50, 60, 70], visitors: 200, runs: 2, unitCost: 25 });
  assert.strictEqual(prof.metric, 'profit'); assert.ok(prof.truth.best.price > rev.truth.best.price);
  // Strategy selection
  assert.deepStrictEqual(E({ strategies: ['ab-test', 'thompson'] }).strategies.map(x => x.name), ['ab-test', 'thompson']);
  assert.ok(E({ epsilon: 0 }).strategies.find(x => x.name === 'epsilon-greedy').value > 0);
  // Validation
  const bad = [{ prices: [10] }, { prices: 'x' }, { prices: [10, 10] }, { prices: [10, -5] }, { prices: Array.from({ length: 51 }, (_, i) => i + 1) }, { visitors: 5 }, { visitors: 1.5 }, { runs: 0 }, { runs: 501 }, { seed: 1.5 },
    { strategies: [] }, { strategies: ['bogus'] }, { strategies: ['thompson', 'thompson'] }, { epsilon: -1 }, { epsilon: 2 }, { testShare: 0 }, { testShare: 1.5 }, { unitCost: -1 }, { trueAgents: 10 },
    { prices: Array.from({ length: 50 }, (_, i) => i + 10), visitors: 100000, runs: 500 }, { unitCost: 1000 }];
  for (const o of bad) assert.throws(() => E(o), RangeError, `should reject ${JSON.stringify(o).slice(0, 70)}`);

  // CLI
  const out10 = cli('experiment', '30', '80', '--wtp', '30,80', '--seed', '1', '--visitors', '600', '--runs', '10');
  assert.ok(out10.includes('Price experiment: 600 visitors') && out10.includes('thompson') && out10.includes('ab-test') && out10.includes('Visitors needed for 90% confidence') && out10.includes('Cost of experimenting'), out10);
  assert.ok(cli('experiment', '30', '80', '--wtp', '30,80', '--visitors', '300', '--runs', '5', '--cost', '25', '--strategies', 'thompson').includes('profit per visitor'));
  const js = JSON.parse(cli('experiment', '30', '80', '--wtp', '30,80', '--visitors', '300', '--runs', '5', '--format', 'json'));
  assert.ok(Array.isArray(js.strategies) && js.truth.best.price > 0 && js.notes.length >= 1);
  assert.strictEqual(cli('experiment', '30', '80', '--wtp', '30,80', '--visitors', '300', '--runs', '5', '--format', 'csv').split('\n')[0], 'strategy,value_per_visitor,pct_of_best,lost_per_visitor,share_at_near_best,found_by_the_end,visitors_for_90');
  const fs10 = require('fs'), os10 = require('os'), path10 = require('path');
  const dir10 = fs10.mkdtempSync(path10.join(os10.tmpdir(), 'abs-exp-'));
  const cfg10 = path10.join(dir10, 'exp.json');
  fs10.writeFileSync(cfg10, JSON.stringify({ wtp: '30,80', visitors: 250, runs: 4, strategies: ['thompson', 'ab-test'], testShare: 0.4 }));
  const cfgOut = cli('experiment', '30', '80', '--config', cfg10, '--seed', '1');
  assert.ok(cfgOut.includes('Price experiment: 250 visitors') && !cfgOut.includes('epsilon-greedy'), 'visitors, runs and strategies in the config');
  fs10.rmSync(dir10, { recursive: true, force: true });
  const failsX = (...a) => { try { cli(...a); return ''; } catch (e) { return String(e.stderr); } };
  assert.ok(failsX('experiment', '30').includes('experiment needs <min> and <max>'));
  assert.ok(failsX('experiment', '80', '30').includes('<max> must be greater'));
  assert.ok(failsX('experiment', '30', '80', '--strategies', 'bogus').includes('strategies must be'));
  assert.ok(failsX('experiment', '30', '80', '--step', '100').includes('between 2 and 50 candidate prices'));
  assert.ok(failsX('experiment', '30', '80', '--visitors', '5').includes('invalid visitors'));
}

// ---- The npm package ships the tool, not the animations, the video or the tests ----
{
  const { spawnSync } = require('child_process');
  const r = spawnSync('npm pack --dry-run --json --ignore-scripts', { cwd: require('path').join(__dirname, '..'), encoding: 'utf8', shell: true });
  assert.strictEqual(r.status, 0, r.stderr);
  const pack = JSON.parse(r.stdout)[0];
  const names = pack.files.map(f => f.path);
  for (const must of ['src/cli.js', 'src/simulation.js', 'src/data.js', 'package.json', 'README.md', 'tools/anchors/anchors.js', 'CHANGELOG.md', 'LICENSE']) assert.ok(names.includes(must), `the package must include ${must}`);
  assert.ok(names.every(n => !/^(docs|test|tools\/gifs)\//.test(n) && !/\.(gif|mp4)$/.test(n)), 'the package must not include docs/, test/, tools/gifs or media files');
  assert.ok(pack.size < 300 * 1024, `the package is too big: ${pack.size} bytes`);
}

// WTP configurable: persona.wtpRange se respeta y config.wtpRange tiene prioridad
const avgWith = (price, persona, extra = {}, runs = 200) => {
  let t = 0;
  for (let i = 0; i < runs; i++) t += quickValidate(price, 15, persona, { seed: 500 + i, ...extra }).pmfScore;
  return t / runs;
};
assert.strictEqual(avgWith(150, {}), 0, 'at $150 with the default WTP nothing should sell');
assert.ok(avgWith(150, { wtpRange: [100, 300] }) > 5, 'persona.wtpRange debe afectar el resultado');
const viaConfig = runAbsSimulation({ price: 150, wtpRange: [100, 300], persona: { wtpRange: [1, 2] }, seed: 9 });
const viaOnlyConfig = runAbsSimulation({ price: 150, wtpRange: [100, 300], seed: 9 });
assert.deepStrictEqual(viaConfig, viaOnlyConfig, 'config.wtpRange tiene prioridad sobre persona.wtpRange');
assert.throws(() => quickValidate(49, 15, { wtpRange: [80, 30] }), RangeError);
assert.throws(() => quickValidate(49, 15, { wtpRange: [5, 5] }), RangeError);

// A range may come as "100,300" or "100 300": PowerShell joins an unquoted 100,300 with a space
{
  const withComma = cli('sweep', '80', '120', '--step', '20', '--wtp', '100,300', '--cost', '60', '--seed', '1', '--format', 'json');
  const withSpace = cli('sweep', '80', '120', '--step', '20', '--wtp', '100 300', '--cost', '60', '--seed', '1', '--format', 'json');
  assert.strictEqual(withSpace, withComma, '--wtp "100 300" equals --wtp 100,300');
  assert.throws(() => cli('sweep', '80', '120', '--wtp', '100 300 500'), /--wtp must be MIN,MAX/);
  const creditCli = (...x) => execFileSync(process.execPath, [require('path').join(__dirname, '..', 'src', 'credit-cli.js'), ...x], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const rc = creditCli('15', '30', '--step', '5', '--funding', '8', '--lgd', '0.6', '--rmax', '20,60', '--agents', '200', '--runs', '2', '--seed', '1', '--format', 'json');
  const rs = creditCli('15', '30', '--step', '5', '--funding', '8', '--lgd', '0.6', '--rmax', '20 60', '--agents', '200', '--runs', '2', '--seed', '1', '--format', 'json');
  assert.strictEqual(rs, rc, '--rmax "20 60" equals --rmax 20,60');
  const lc = cli('learn', '--observed', '3:30/100,5:20/100', '--wtp', '3,8', '--seed', '1', '--format', 'json');
  const ls = cli('learn', '--observed', '3:30/100 5:20/100', '--wtp', '3,8', '--seed', '1', '--format', 'json');
  assert.strictEqual(ls, lc, '--observed accepts a space between observations');
  const ec = cli('experiment', '3', '8', '--wtp', '3,8', '--strategies', 'thompson,ab-test', '--visitors', '300', '--seed', '1', '--format', 'json');
  const es = cli('experiment', '3', '8', '--wtp', '3,8', '--strategies', 'thompson ab-test', '--visitors', '300', '--seed', '1', '--format', 'json');
  assert.strictEqual(es, ec, '--strategies accepts a space');
  const sc = creditCli('stress', '15', '30', '--step', '5', '--agents', '100', '--runs', '1', '--scenarios', 'adverse,severe', '--seed', '1', '--format', 'json');
  const ss = creditCli('stress', '15', '30', '--step', '5', '--agents', '100', '--runs', '1', '--scenarios', 'adverse severe', '--seed', '1', '--format', 'json');
  assert.strictEqual(ss, sc, '--scenarios accepts a space');
}

console.log(`OK (Mean PMF at $50: ${mid.toFixed(1)}%)`);
