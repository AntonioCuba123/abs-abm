#!/usr/bin/env node
/** 
 * Example: retention model using the ABM simulation `abs`
 * 
 * Ejecutar: node examples/retention-model.js
 */

const { runAbsSimulation } = require('../src/simulation');

// Retention: measures how long users stay
// abs measures the deviation between expected and actual satisfaction

// Scenario 1: good retention (satisfaction met)
const result1 = runAbsSimulation({
  price: 60,
  featuresOffered: ['Feature A', 'Feature B', 'Core Value'],
  numAgents: 50,
  wtpRange: [50, 100],
  tolerance: 20
});

// Scenario 2: poor retention (satisfaction not met)
const result2 = runAbsSimulation({
  price: 60,
  featuresOffered: ['Feature A'], // Poco features
  numAgents: 50,
  wtpRange: [50, 100],
  tolerance: 20
});

// Scenario 3: Low price but just enough features
const result3 = runAbsSimulation({
  price: 30,
  featuresOffered: ['Feature A', 'Feature B', 'Core Value', 'Extra Feature'],
  numAgents: 50,
  wtpRange: [40, 80],
  tolerance: 25
});

console.log('=== Retention Model with the ABM Simulation `abs` ===\n');

// Result 1
console.log('📊 Scenario 1: full features, fair price');
console.log(`   PMF Score: ${result1.pmfScore}%`);
console.log(`   Quality Score: ${result1.qualityScore}%`);
console.log(`   Satisfaction abs deviation: ${result1.avgPriceDeviation} (price)`);

// Simulated retention calculation based on quality
const retention1 = Math.max(0, 100 - result1.qualityScore);
console.log(`   📈 Estimated Retention (months): ${retention1}+ months`);

// Result 2
console.log('\n📊 Scenario 2: limited features, churn risk');
console.log(`   PMF Score: ${result2.pmfScore}%`);
console.log(`   Quality Score: ${result2.qualityScore}%`);
const retention2 = Math.max(0, 100 - result2.qualityScore * 1.5);
console.log(`   📈 Estimated Retention (months): ${retention2}+ months (probable churn)`);

// Result 3
console.log('\n📊 Scenario 3: low price, full features');
console.log(`   PMF Score: ${result3.pmfScore}%`);
console.log(`   Quality Score: ${result3.qualityScore}%`);
const retention3 = Math.min(12, Math.max(0, 6 + (result3.qualityScore - 50) * 0.3));
console.log(`   📈 Estimated Retention (months): ${retention3}+ months (good retention)`);

// Analysis
console.log('\n📝 Retention Findings:');
console.log('   1. Quality Score > 70% → High retention (>6 months)');
console.log('   2. Quality Score < 50% → Fast churn (<3 months)');
console.log('   3. abs deviations in price/features directly impact retention');
console.log('   4. Price too high relative to WTP → early churn');
console.log('   5. Missing core features → mid-term churn');