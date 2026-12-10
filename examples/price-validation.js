#!/usr/bin/env node
/** 
 * Ejemplo rápido: Validación de precio usando simulación ABM `abs`
 * 
 * Ejecutar: node examples/price-validation.js
 */

const { runAbsSimulation } = require('../src/simulation');

// Ejemplo: Precio $75, con 3 features básicas
const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B', 'Feature C'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});

console.log('=== Resultado Simulación ABM `abs` ===\n');
console.log(`📊 PMF Score: ${result.pmfScore}%`);
console.log(`🎯 Quality Score: ${result.qualityScore}%`);
console.log(`📈 Targeting Efficiency: ${result.targetingEfficiency}%`);
console.log(`\n💰 Desviación promedio precio (abs): $${result.avgPriceDeviation}`);
console.log(`📋 Desviación promedio features (abs): ${result.avgFeaturesDeviation}`);
console.log(`\n📊 Decisiones de ${result.totalAgents} agentes:`);
console.log(`   ✅ Buy: ${result.buyCount} (${(result.buyCount / result.totalAgents * 100).toFixed(1)}%)`);
console.log(`   ⚠️ Maybe: ${result.maybeCount} (${(result.maybeCount / result.totalAgents * 100).toFixed(1)}%)`);
console.log(`   ❌ No-buy: ${result.noBuyCount} (${(result.noBuyCount / result.totalAgents * 100).toFixed(1)}%)`);

// Interpretación PMF
console.log('\n📝 Interpretación:');
if (result.pmfScore >= 60) {
  console.log('   ✅ ¡Buen ajuste de producto-mercado! PMF confirmado.');
  console.log('   🚀 Recomendación: Estrategia de crecimiento y escalamiento.');
} else if (result.pmfScore >= 40) {
  console.log('   ⚠️ PMF en curso. Ajustar precio o features antes de escalar.');
  console.log('   📝 Recomendación: Validar qué abs está más alto y mejorar ese aspecto.');
} else {
  console.log('   ❌ Sin PMF confirmado. Considerar pivot o redefinir problema/solución.');
  console.log('   💡 Recomendación: Más entrevistas con usuarios tipo, validar problema.');
}