#!/usr/bin/env node
/** 
 * Example: testing features using the ABM simulation `abs`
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

console.log('=== Feature Testing with the ABM Simulation `abs` ===\n');

// Result A
console.log('📊 Scenario A: 3 features offered');
console.log(`   PMF Score: ${resultA.pmfScore}%`);
console.log(`   Features deviation (abs): ${resultA.avgFeaturesDeviation.toFixed(1)}`);
console.log(`   ✅ Buy: ${resultA.buyCount} agents`);

// Result B
console.log('\n📊 Scenario B: only 1 feature offered (limited)');
console.log(`   PMF Score: ${resultB.pmfScore}%`);
console.log(`   Features deviation (abs): ${resultB.avgFeaturesDeviation.toFixed(1)}`);
console.log(`   ✅ Buy: ${resultB.buyCount} agents`);

// Result C
console.log('\n📊 Scenario C: 5 premium features, price $99');
console.log(`   PMF Score: ${resultC.pmfScore}%`);
console.log(`   Features deviation (abs): ${resultC.avgFeaturesDeviation.toFixed(1)}`);
console.log(`   ✅ Buy: ${resultC.buyCount} agents`);

// Analysis
console.log('\n📝 Analysis:');
console.log('   - More features (Scenario C) does not guarantee a higher PMF if the price is outside the WTP');
console.log('   - Few features (Scenario B) claramente reduce el PMF Score');
console.log('   - The features/price balance is key (Scenario A has the best balance)');