const { quickValidate } = require('./src/simulation');

// Test quickValidate - super fast validation
const r1 = quickValidate(49);
console.log('Quick validate $49:');
console.log('  PMF Score:', r1.pmfScore + '%');
console.log('  Buy:', r1.buyCount, '/', r1.totalAgents);

const r2 = quickValidate(29);
console.log('\nQuick validate $29:');
console.log('  PMF Score:', r2.pmfScore + '%');
console.log('  Buy:', r2.buyCount, '/', r2.totalAgents);

const r3 = quickValidate(79);
console.log('\nQuick validate $79:');
console.log('  PMF Score:', r3.pmfScore + '%');
console.log('  Buy:', r3.buyCount, '/', r3.totalAgents);