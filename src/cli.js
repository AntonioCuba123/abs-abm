#!/usr/bin/env node
// CLI: abs <precio> [tolerancia] [--features "A,B"] [--wtp MIN,MAX] [--cost N] [--seed N]
const { quickValidate } = require('./simulation');

const USAGE = `Uso: abs <precio> [tolerancia] [--features "Feature A,Feature B"] [--wtp MIN,MAX] [--cost N] [--seed N]
Ejemplos:
  abs 49
  abs 49 20
  abs 150 --wtp 100,300        # cliente que paga entre $100 y $300
  abs 49 --cost 20             # con costo unitario de $20: muestra la ganancia esperada
  abs 49 --features "Feature A,Feature B" --seed 42`;

function fail(msg) {
  console.error((msg ? msg + '\n' : '') + USAGE);
  process.exit(1);
}

const args = process.argv.slice(2);
const positional = [];
let features;
let seed;
let wtpRange;
let unitCost;

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '--features' || a === '--seed' || a === '--wtp' || a === '--cost') {
    const v = args[++i];
    if (v === undefined) fail(`Falta el valor de ${a}`);
    if (a === '--features') {
      features = v.split(',').map(f => f.trim()).filter(Boolean);
      if (features.length === 0) fail('--features necesita al menos una feature');
    } else if (a === '--cost') {
      unitCost = Number(v);
      if (!Number.isFinite(unitCost) || unitCost < 0) fail('--cost debe ser un número >= 0 (ej. --cost 20)');
    } else if (a === '--wtp') {
      wtpRange = v.split(',').map(Number);
      if (wtpRange.length !== 2 || !wtpRange.every(Number.isFinite) || wtpRange[0] < 0 || wtpRange[0] >= wtpRange[1]) {
        fail('--wtp debe ser MIN,MAX con 0 <= MIN < MAX (ej. --wtp 100,300)');
      }
    } else {
      seed = Number(v);
      if (!Number.isInteger(seed)) fail('--seed debe ser un número entero');
    }
  } else if (a === '-h' || a === '--help') {
    console.log(USAGE);
    process.exit(0);
  } else if (a.startsWith('--')) {
    fail(`Opción desconocida: ${a}`);
  } else {
    positional.push(a);
  }
}

const price = Number(positional[0]);
const tolerance = positional[1] !== undefined ? Number(positional[1]) : 15;

if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(tolerance) || tolerance <= 0) {
  fail();
}

const money = x => (x < 0 ? '-' : '') + '$' + Math.abs(x).toFixed(2);

const r = quickValidate(price, tolerance, wtpRange ? { wtpRange } : {}, { featuresOffered: features, unitCost, seed });
console.log(`Precio: $${price}`);
if (features) console.log(`Features: ${features.join(', ')}`);
if (wtpRange) console.log(`WTP simulado: $${wtpRange[0]}–$${wtpRange[1]}`);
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
