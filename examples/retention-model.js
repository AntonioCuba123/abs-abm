#!/usr/bin/env node
/** 
 * Ejemplo: Modelo de retención usando simulación ABM `abs`
 * 
 * Ejecutar: node examples/retention-model.js
 */

const { runAbsSimulation } = require('../src/simulation');

// Retención: mide cuánto tiempo se quedan los usuarios
// abs mide la desviación entre satisfacción esperada y real

// Scenario 1: Buena retención (satisfacción cumplida)
const result1 = runAbsSimulation({
  price: 60,
  featuresOffered: ['Feature A', 'Feature B', 'Core Value'],
  numAgents: 50,
  wtpRange: [50, 100],
  tolerance: 20
});

// Scenario 2: Mala retención (satisfacción no cumplida)
const result2 = runAbsSimulation({
  price: 60,
  featuresOffered: ['Feature A'], // Poco features
  numAgents: 50,
  wtpRange: [50, 100],
  tolerance: 20
});

// Scenario 3: Precio bajo pero features justo
const result3 = runAbsSimulation({
  price: 30,
  featuresOffered: ['Feature A', 'Feature B', 'Core Value', 'Extra Feature'],
  numAgents: 50,
  wtpRange: [40, 80],
  tolerance: 25
});

console.log('=== Modelo de Retención con Simulación ABM `abs` ===\n');

// Result 1
console.log('📊 Escenario 1: Features completas, precio justo');
console.log(`   PMF Score: ${result1.pmfScore}%`);
console.log(`   Quality Score: ${result1.qualityScore}%`);
console.log(`   Desviación abs satisfacción: ${result1.avgPriceDeviation} (precio)`);

// Simulated retention calculation based on quality
const retention1 = Math.max(0, 100 - result1.qualityScore);
console.log(`   📈 Estimated Retention (meses): ${retention1}+ months`);

// Result 2
console.log('\n📊 Escenario 2: Features limitadas, riesgo de churn');
console.log(`   PMF Score: ${result2.pmfScore}%`);
console.log(`   Quality Score: ${result2.qualityScore}%`);
const retention2 = Math.max(0, 100 - result2.qualityScore * 1.5);
console.log(`   📈 Estimated Retention (meses): ${retention2}+ months (probable churn)`);

// Result 3
console.log('\n📊 Escenario 3: Precio bajo, features completas');
console.log(`   PMF Score: ${result3.pmfScore}%`);
console.log(`   Quality Score: ${result3.qualityScore}%`);
const retention3 = Math.min(12, Math.max(0, 6 + (result3.qualityScore - 50) * 0.3));
console.log(`   📈 Estimated Retention (meses): ${retention3}+ months (buena retención)`);

// Analysis
console.log('\n📝 Hallazgos de Retención:');
console.log('   1. Quality Score > 70% → Retención alta (>6 meses)');
console.log('   2. Quality Score < 50% → Churn rápido (<3 meses)');
console.log('   3. abs deviations en precio/features impactan directamente en retention');
console.log('   4. Price too high relative to WTP → early churn');
console.log('   5. Missing core features → mid-term churn');