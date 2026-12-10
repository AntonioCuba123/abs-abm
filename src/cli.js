#!/usr/bin/env node
// CLI:
//   abs <precio> [tolerancia] [opciones]
//   abs sweep <min> <max> [--step N] [--runs N] [opciones]
const fs = require('fs');
const { quickValidate, sweepPrices, summarizeWtp } = require('./simulation');
const { parseWtpCsv } = require('./data');

const USAGE = `Uso:
  abs <precio> [tolerancia] [opciones]            Evalúa un precio
  abs sweep <min> <max> [--step N] [--runs N]     Barre un rango de precios y marca el óptimo

Opciones:
  --features "Feature A,Feature B"   features que ofreces (si no, solo se evalúa el precio)
  --wtp MIN,MAX                      rango de lo que paga tu cliente (por defecto 30,80)
  --wtp-file FILE.csv                observed WTP responses (one number per line, or a CSV column)
  --wtp-col NAME|N                   which CSV column holds the WTP (name or 1-based index)
  --smooth                           smooth the observed WTP distribution (helps with small samples)
  --cost N                           costo unitario: muestra ganancia esperada
  --seed N                           semilla (resultado reproducible)

Ejemplos:
  abs 49
  abs 49 20
  abs 150 --wtp 100,300        # cliente que paga entre $100 y $300
  abs 49 --cost 20             # con costo unitario de $20: muestra la ganancia esperada
  abs 49 --features "Feature A,Feature B" --seed 42
  abs sweep 20 100 --cost 20   # curva de precios y precio óptimo por ingreso y por ganancia
  abs sweep 5 15 --wtp-file survey.csv --cost 3   # usa respuestas reales en vez de un rango supuesto`;

function fail(msg) {
  console.error((msg ? msg + '\n' : '') + USAGE);
  process.exit(1);
}

const money = x => (x < 0 ? '-' : '') + '$' + Math.abs(x).toFixed(2);
const num = (v, name, { integer = false, min = 0, exclusive = true } = {}) => {
  const n = Number(v);
  const okMin = exclusive ? n > min : n >= min;
  if (!Number.isFinite(n) || !okMin || (integer && !Number.isInteger(n))) {
    fail(`${name} debe ser un número ${integer ? 'entero ' : ''}${exclusive ? 'mayor que' : 'mayor o igual que'} ${min}`);
  }
  return n;
};

// ---- Parseo de argumentos --------------------------------------------------
const args = process.argv.slice(2);
const positional = [];
const opts = {};
const WITH_VALUE = new Set(['--features', '--seed', '--wtp', '--cost', '--step', '--runs', '--wtp-file', '--wtp-col']);

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (WITH_VALUE.has(a)) {
    const v = args[++i];
    if (v === undefined) fail(`Falta el valor de ${a}`);
    opts[a.slice(2)] = v;
  } else if (a === '--smooth') {
    opts.smooth = true;
  } else if (a === '-h' || a === '--help') {
    console.log(USAGE);
    process.exit(0);
  } else if (a.startsWith('--')) {
    fail(`Opción desconocida: ${a}`);
  } else {
    positional.push(a);
  }
}

let features;
if (opts.features !== undefined) {
  features = opts.features.split(',').map(f => f.trim()).filter(Boolean);
  if (features.length === 0) fail('--features necesita al menos una feature');
}
let wtpRange;
if (opts.wtp !== undefined) {
  wtpRange = opts.wtp.split(',').map(Number);
  if (wtpRange.length !== 2 || !wtpRange.every(Number.isFinite) || wtpRange[0] < 0 || wtpRange[0] >= wtpRange[1]) {
    fail('--wtp debe ser MIN,MAX con 0 <= MIN < MAX (ej. --wtp 100,300)');
  }
}
const unitCost = opts.cost !== undefined ? num(opts.cost, '--cost', { exclusive: false }) : undefined;
// Observed WTP data (calibration)
let wtpSamples;
let wtpInfo;
if (opts['wtp-file'] !== undefined) {
  if (wtpRange) fail('Use either --wtp (assumed range) or --wtp-file (observed data), not both');
  let text;
  try {
    text = fs.readFileSync(opts['wtp-file'], 'utf8');
  } catch (e) {
    fail(`Cannot read ${opts['wtp-file']}: ${e.message}`);
  }
  try {
    const parsed = parseWtpCsv(text, { column: opts['wtp-col'] });
    wtpSamples = parsed.values;
    wtpInfo = { ...summarizeWtp(wtpSamples), skipped: parsed.skipped, column: parsed.column };
  } catch (e) {
    fail(`${opts['wtp-file']}: ${e.message}`);
  }
} else if (opts['wtp-col'] !== undefined || opts.smooth) {
  fail('--wtp-col and --smooth require --wtp-file');
}
const wtpSmoothing = Boolean(opts.smooth);

function printWtpInfo() {
  if (!wtpInfo) return;
  console.log(`WTP data: ${opts['wtp-file']} · column "${wtpInfo.column}" · n=${wtpInfo.n} · median ${money(wtpInfo.median)} · 10th–90th percentile ${money(wtpInfo.p10)}–${money(wtpInfo.p90)}` + (wtpSmoothing ? ' · smoothed' : ''));
  if (wtpInfo.skipped) console.log(`ℹ ${wtpInfo.skipped} row(s) skipped (not a positive number).`);
  if (wtpInfo.n < 20) console.log(`⚠ Only ${wtpInfo.n} responses: the demand curve will be coarse. Collect more data or try --smooth.`);
}

let seed;
if (opts.seed !== undefined) {
  seed = Number(opts.seed);
  if (!Number.isInteger(seed)) fail('--seed debe ser un número entero');
}
const persona = wtpRange ? { wtpRange } : {};

// ---- Subcomando: sweep -------------------------------------------------------
if (positional[0] === 'sweep') {
  if (positional.length !== 3) fail('sweep necesita <min> y <max>');
  const minPrice = num(positional[1], '<min>');
  const maxPrice = num(positional[2], '<max>');
  if (maxPrice <= minPrice) fail('<max> debe ser mayor que <min>');
  const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : 100;
  const step = opts.step !== undefined ? num(opts.step, '--step') : undefined;

  let res;
  try {
    res = sweepPrices({ minPrice, maxPrice, step, runs, seed, unitCost, persona, featuresOffered: features, wtpSamples, wtpSmoothing });
  } catch (e) {
    fail(e.message);
  }

  const hasCost = unitCost !== undefined;
  const metric = hasCost ? 'expectedProfit' : 'expectedRevenue';
  const bestRev = res.best.revenue.price;
  const bestProfit = hasCost ? res.best.profit.price : undefined;
  const maxVal = Math.max(...res.points.map(p => p[metric]), 0);
  const BAR = 24;

  const w = wtpRange || [30, 80];
  console.log(`Barrido de precios $${minPrice}–$${maxPrice} · ${res.points.length} precios · ${runs} corridas × 30 agentes · ${wtpInfo ? 'WTP observado' : `WTP $${w[0]}–$${w[1]}`}` +
    (hasCost ? ` · costo ${money(unitCost)}` : '') + (features ? ` · features: ${features.join(', ')}` : ''));
  printWtpInfo();
  console.log('');
  console.log(`${'Precio'.padStart(8)} ${'PMF'.padStart(7)} ${'Ingreso'.padStart(9)}` + (hasCost ? ` ${'Ganancia'.padStart(9)}` : '') + `  Barra: ${hasCost ? 'ganancia' : 'ingreso'}`);
  for (const p of res.points) {
    const bar = '█'.repeat(maxVal > 0 ? Math.round(Math.max(p[metric], 0) / maxVal * BAR) : 0);
    const marks = [p.price === bestRev ? 'ingreso máx' : '', hasCost && p.price === bestProfit ? 'ganancia máx' : ''].filter(Boolean).join(', ');
    console.log(`${('$' + p.price).padStart(8)} ${(p.pmfScore.toFixed(1) + '%').padStart(7)} ${money(p.expectedRevenue).padStart(9)}` +
      (hasCost ? ` ${money(p.expectedProfit).padStart(9)}` : '') + `  ${bar.padEnd(BAR)}${marks ? ' ◀ ' + marks : ''}`);
  }
  console.log('');
  console.log(`Precio que maximiza el ingreso:  $${bestRev}  (${money(res.best.revenue.expectedRevenue)} por cliente potencial)`);
  if (hasCost) {
    if (res.best.profit.expectedProfit > 0) {
      console.log(`Precio que maximiza la ganancia: $${bestProfit}  (${money(res.best.profit.expectedProfit)} por cliente potencial)`);
    } else {
      console.log('⚠ Ningún precio de este rango deja ganancia positiva con ese costo y ese WTP.');
    }
  }
  if (res.plateau.min !== null) {
    console.log(`Zona casi óptima (≥98% del máximo de ${hasCost ? 'ganancia' : 'ingreso'}): $${res.plateau.min}–$${res.plateau.max}`);
  }
  const firstPrice = res.points[0].price;
  const lastPrice = res.points[res.points.length - 1].price;
  if (lastPrice < maxPrice) {
    console.log(`ℹ Con --step ${step ?? 'automático'} el último precio evaluado es $${lastPrice} (pediste hasta $${maxPrice}).`);
  }
  if ([bestRev, bestProfit].some(p => p !== undefined && (p === firstPrice || p === lastPrice))) {
    console.log('⚠ El óptimo cae en un extremo del rango evaluado: amplíalo para confirmar que no hay uno mejor fuera.');
  }
  console.log(`(Semilla base ${seed === undefined ? 1 : seed}: el barrido es reproducible)`);
  process.exit(0);
}

// ---- Precio único --------------------------------------------------------------
const price = Number(positional[0]);
const tolerance = positional[1] !== undefined ? Number(positional[1]) : 15;

if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(tolerance) || tolerance <= 0) {
  fail();
}

const r = quickValidate(price, tolerance, persona, { featuresOffered: features, unitCost, seed, wtpSamples, wtpSmoothing });
console.log(`Precio: $${price}`);
if (features) console.log(`Features: ${features.join(', ')}`);
if (wtpRange) console.log(`WTP simulado: $${wtpRange[0]}–$${wtpRange[1]}`);
printWtpInfo();
console.log(`PMF Score: ${r.pmfScore}%`);
console.log(`Buy: ${r.buyCount} de ${r.totalAgents} agentes (maybe: ${r.maybeCount}, no-buy: ${r.noBuyCount})`);
console.log(`Quality Score: ${r.qualityScore}%`);
console.log(`Ingreso esperado por cliente potencial: ${money(r.expectedRevenue)}`);
if (unitCost !== undefined) {
  console.log(`Ganancia esperada por cliente potencial: ${money(r.expectedProfit)} (margen unitario ${money(price - unitCost)})`);
  if (price < unitCost) console.log('⚠ El precio es menor que el costo: cada venta pierde dinero.');
}
console.log(seed !== undefined
  ? `(Semilla ${seed}: el resultado es reproducible)`
  : '(Resultado estocástico: varía entre corridas; usa --seed N para fijarlo)');
