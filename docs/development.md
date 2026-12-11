# Development

# Examples

```bash
node examples/price-validation.js   # price validation
node examples/features-test.js      # feature comparison
node examples/quick-validation.js   # several prices with quickValidate
node examples/retention-model.js    # satisfaction/retention
node test-heterogeneous.js          # heterogeneous user types (standalone script)
```

# Tests

```bash
npm test
```

It checks the result shape; that the average PMF is around 60% at $50, 100% at $5 and ~0% at $99, and that it **never rises as the price rises** (averaging many runs so it does not depend on chance); that the same seed reproduces the result; that features affect the PMF (more features never lower it; requiring more coverage never raises it); that the WTP range is respected and validated; that `no-buy` grows with price; that `qualityScore` always stays between 0 and 100; that feature shuffling is uniform; that expected revenue and profit add up; that the optimal price rises with cost; that the sweep is reproducible and its PMF curve never rises with price; that survey data (CSV parsing, resampling, CLI) works; and that invalid inputs (`price`, `numAgents`, `tolerance`, `unitCost`) are rejected.
