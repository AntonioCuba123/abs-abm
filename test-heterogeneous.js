// Heterogeneous agents simulation for abs-abm
// Tipos de usuarios con diferentes perfiles de WTP y tolerancia

const types = [
  { name: 'Early Adopter', minWTP: 70, maxWTP: 100, tolerance: 20, count: 30 }, // Arriesgado, quiere lo nuevo
  { name: 'Price Sensitive', minWTP: 20, maxWTP: 40, tolerance: 5, count: 30 }, // Solo precio
  { name: 'Feature Lover', minWTP: 40, maxWTP: 70, tolerance: 15, count: 30 } // Quiere features
];

const price = 49; // Precio a validar
let totalBuyers = 0;
let totalAgents = 0;

types.forEach(type => {
  for (let i = 0; i < type.count; i++) {
    // WTP aleatorio dentro del rango de este tipo de usuario
    const wtp = Math.random() * (type.maxWTP - type.minWTP) + type.minWTP;
    const deviation = Math.abs(wtp - price);
    
    totalAgents++;
    if (deviation <= type.tolerance) {
      totalBuyers++;
    }
  }
});

const pmfScore = (totalBuyers / totalAgents) * 100;

console.log('=== Heterogeneous Agents Simulation ===');
console.log('Precio validado: $49');
console.log('');
types.forEach(type => {
  console.log(`- ${type.name}: WTP [${type.minWTP}, ${type.maxWTP}], Tolerancia: $${type.tolerance}`);
});
console.log('');
console.log(`PMF Score general: ${pmfScore.toFixed(1)}%`);
console.log(`Compradores: ${totalBuyers} de ${totalAgents} agentes`);
console.log('');
console.log('Interpretation:');
if (pmfScore >= 60) console.log('✅ PMF acceptable - Precio aceptable para este mix de mercado');
else if (pmfScore >= 40) console.log('⚠️ Medium PMF - Opportunity to adjust price or features');
else console.log('❌ Low PMF - Consider a pivot or redesigning the product');