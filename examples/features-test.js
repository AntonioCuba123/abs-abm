#!/usr/bin/env node
/** 
 * Ejemplo: Testing de features usando simulación ABM `abs`
 * 
 * Ejecutar: node examples/features-test.js
 */

const { runAbsSimulation } = require('../src/simulation');

// Scenario A: Good features match
const resultA = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B', 'Feature C'],
  numAgents: 100,
  wtpRange: [50, 120],
  tolerance: 25
});

// Scenario B: Missing features
const resultB = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A'], // Only 1 feature
  numAgents: 100,
  wtpRange: [50, 120],
  tolerance: 25
});

// Scenario C: Premium features
const resultC = runAbsSimulation({
  price: 99,
  featuresOffered: ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'],
  numAgents: 100,
  wtpRange: [80, 150],
  tolerance: 30
});

console.log('=== Testing de Features con Simulación ABM `abs` ===\n');

// Result A
console.log('📊 Escenario A: 3 features ofrecidas');
console.log(`   PMF Score: ${resultA.pmfScore}%`);
console.log(`   Desviación features (abs): ${resultA.avgFeaturesDeviation.toFixed(1)}`);
console.log(`   ✅ Buy: ${resultA.buyCount} agents`);

// Result B
console.log('\n📊 Escenario B: Solo 1 feature ofrecida (limitado)');
console.log(`   PMF Score: ${resultB.pmfScore}%`);
console.log(`   Desviación features (abs): ${resultB.avgFeaturesDeviation.toFixed(1)}`);
console.log(`   ✅ Buy: ${resultB.buyCount} agents`);

// Result C
console.log('\n📊 Escenario C: 5 features premium, precio $99');
console.log(`   PMF Score: ${resultC.pmfScore}%`);
console.log(`   Desviación features (abs): ${resultC.avgFeaturesDeviation.toFixed(1)}`);
console.log(`   ✅ Buy: ${resultC.buyCount} agents`);

// Analysis
console.log('\n📝 Análisis:');
console.log('   - More features (Scenario C) no garantiza mayor PMF si el precio está fuera de WTP');
console.log('   - Few features (Scenario B) claramente reduce el PMF Score');
console.log('   - El balance features/precio es clave (Scenario A tiene mejor equilibrio)');