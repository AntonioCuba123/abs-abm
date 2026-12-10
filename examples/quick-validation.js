const { quickValidate } = require('../src/simulation');

// Test quickValidate - super fast validation
// Usage: node examples/quick-validation.js

// Test different price points
const r1 = quickValidate(29);
console.log('Quick validate $29 (low price):');
console.log('  PMF Score:', r1.pmfScore + '%');
console.log('  Buy:', r1.buyCount, '/', r1.totalAgents, '\n');

const r2 = quickValidate(49);
console.log('Quick validate $49 (mid price):');
console.log('  PMF Score:', r2.pmfScore + '%');
console.log('  Buy:', r2.buyCount, '/', r2.totalAgents, '\n');

const r3 = quickValidate(79);
console.log('Quick validate $79 (high price):');
console.log('  PMF Score:', r3.pmfScore + '%');
console.log('  Buy:', r3.buyCount, '/', r3.totalAgents, '\n');

// Interpretation
console.log('Interpretation:');
if (r2.pmfScore >= 60) console.log('✅ Good PMF - Price is acceptable');
else if (r2.pmfScore >= 40) console.log('⚠️ Fair PMF - Test different price points');
else console.log('❌ Poor PMF - Consider pivot or price adjustment');