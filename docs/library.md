# Using abs-abm as a library

Everything the command line does is available from Node.js. Installed with `npm install abs-abm`, load it with `require('abs-abm')`; in the examples below, `./src/simulation` is the same module as seen from a clone of the repository.

## From code

![Terminal: calling quickValidate from Node and reading the result](quickstart-code.gif)

```js
const { quickValidate, runAbsSimulation } = require('./src/simulation');

// Quick validation: 30 agents. quickValidate(price, tolerance, persona, options)
const r = quickValidate(49);
console.log(r.pmfScore, r.buyCount, r.qualityScore);

// With your features and a seed for reproducible results
quickValidate(49, 15, {}, { featuresOffered: ['Feature A', 'Feature B'], seed: 42 });

// With your customers' WTP range (default $30–$80)
quickValidate(150, 15, { wtpRange: [100, 300] });

// With your unit cost: adds expectedProfit (profit per potential customer)
quickValidate(49, 15, {}, { unitCost: 20, seed: 8 }).expectedProfit; // 18.37

// Price sweep: average curve and optimal price by revenue and by profit
const { sweepPrices } = require('./src/simulation');
const { points, best, plateau } = sweepPrices({ minPrice: 20, maxPrice: 100, step: 10, unitCost: 20 });
best.profit.price; // 50

// Full control: sample size and ideal customer profile (ICP)
runAbsSimulation({
  price: 49,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  tolerance: 15,
  seed: 42,                       // optional
  persona: {
    wtpRange: [30, 80],
    featuresNeeded: ['Feature A'],
    toleranceMultiplier: 1.0
  }
});
```

> **Features:** if you don't pass `featuresOffered`, only price is evaluated. If you do, they count: an agent only buys if, besides being able to pay, your product **covers at least 50%** of the features they need (`minFeatureCoverage`, between 0 and 1). Agents need features named `Feature A` … `Feature E` (or those in `persona.featuresNeeded`), so use those names so they match. `featuresOffered: []` means you offer none: with the default minimum coverage (0.5) the PMF is 0 (with `minFeatureCoverage: 0` features are ignored and it depends on price alone again).
