#!/usr/bin/env node
/** 
 * Quick example: price validation using the ABM simulation `abs`
 * 
 * Ejecutar: node examples/price-validation.js
 */

const { runAbsSimulation } = require('../src/simulation');

// Example: price $75, with 3 basic features
const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B', 'Feature C'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});

console.log('=== ABM Simulation Result `abs` ===\n');
console.log(`📊 PMF Score: ${result.pmfScore}%`);
console.log(`🎯 Quality Score: ${result.qualityScore}%`);
console.log(`📈 Targeting Efficiency: ${result.targetingEfficiency}%`);
console.log(`\n💰 Average price deviation (abs): $${result.avgPriceDeviation}`);
console.log(`📋 Average features deviation (abs): ${result.avgFeaturesDeviation}`);
console.log(`\n📊 Decisions of ${result.totalAgents} agents:`);
console.log(`   ✅ Buy: ${result.buyCount} (${(result.buyCount / result.totalAgents * 100).toFixed(1)}%)`);
console.log(`   ⚠️ Maybe: ${result.maybeCount} (${(result.maybeCount / result.totalAgents * 100).toFixed(1)}%)`);
console.log(`   ❌ No-buy: ${result.noBuyCount} (${(result.noBuyCount / result.totalAgents * 100).toFixed(1)}%)`);

// PMF interpretation
console.log('\n📝 Interpretation:');
if (result.pmfScore >= 60) {
  console.log('   ✅ Good product-market fit! PMF confirmed.');
  console.log('   🚀 Recommendation: growth and scaling strategy.');
} else if (result.pmfScore >= 40) {
  console.log('   ⚠️ PMF in progress. Adjust price or features before scaling.');
  console.log('   📝 Recommendation: check which abs is highest and improve that aspect.');
} else {
  console.log('   ❌ No confirmed PMF. Consider a pivot or redefining the problem/solution.');
  console.log('   💡 Recommendation: more interviews with typical users, validate the problem.');
}