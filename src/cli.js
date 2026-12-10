#!/usr/bin/env node
// CLI: abs <precio> [tolerancia]
const { quickValidate } = require('./simulation');

const price = Number(process.argv[2]);
const tolerance = process.argv[3] !== undefined ? Number(process.argv[3]) : 15;

if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(tolerance) || tolerance <= 0) {
  console.error('Uso: abs <precio> [tolerancia]\nEjemplo: abs 49');
  process.exit(1);
}

const r = quickValidate(price, tolerance);
console.log(`Precio: $${price}`);
console.log(`PMF Score: ${r.pmfScore}%`);
console.log(`Buy: ${r.buyCount} de ${r.totalAgents} agentes (maybe: ${r.maybeCount}, no-buy: ${r.noBuyCount})`);
console.log(`Quality Score: ${r.qualityScore}%`);
console.log('(Resultado estocástico: varía entre corridas)');
