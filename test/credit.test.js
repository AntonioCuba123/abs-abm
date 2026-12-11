const assert = require('assert');
const { sweepRates, evaluateRate, loanEconomics, createApplicants } = require('../src/credit');

// Reproducible with a seed
const a = sweepRates(0.1, 0.7, { seed: 1, runs: 3 });
const b = sweepRates(0.1, 0.7, { seed: 1, runs: 3 });
assert.deepStrictEqual(a, b);

// Take-up never rises with the rate (same applicants at every point)
for (let i = 1; i < a.rows.length; i++) assert.ok(a.rows[i].takeUp <= a.rows[i - 1].takeUp + 1e-12, 'take-up must not rise with the rate');

// Adverse selection: the risk of booked loans rises with the rate
const pool = createApplicants({ seed: 2, numAgents: 5000, pdSensitivity: 0 });
assert.ok(evaluateRate(0.55, pool, { pdSensitivity: 0 }).avgPd > evaluateRate(0.25, pool, { pdSensitivity: 0 }).avgPd, 'high rates must book riskier loans');
// ... and without correlation it does not
const flat = createApplicants({ seed: 2, numAgents: 5000, rho: 0, pdSensitivity: 0 });
const d = evaluateRate(0.55, flat, { rho: 0, pdSensitivity: 0 }).avgPd - evaluateRate(0.25, flat, { rho: 0, pdSensitivity: 0 }).avgPd;
assert.ok(Math.abs(d) < 0.01, `rho=0 should show no selection effect: ${d}`);

// Interior optimum with the defaults (not at an edge), and profit is not maximal at the highest rate
assert.ok(!a.optimumAtEdge && a.optimalByProfit.rate < a.rows[a.rows.length - 1].rate, 'default optimum should be interior');

// Zero risk, zero funding cost, zero opex: profit is just interest, so a positive rate earns > 0
const clean = loanEconomics(0.3, 0.0005, { fundingCost: 0, opexPerLoan: 0, pdSensitivity: 0 });
assert.ok(clean.profit > 0 && clean.loss < 5 && Math.abs(clean.interest - (clean.payment * 24 - 5000)) < 5);
// Lending below funding cost loses money
assert.ok(loanEconomics(0.05, 0.0005, { fundingCost: 0.2, opexPerLoan: 0, pdSensitivity: 0 }).profit < 0);
// Higher LGD never helps
assert.ok(loanEconomics(0.4, 0.1, { lgd: 0.9 }).profit < loanEconomics(0.4, 0.1, { lgd: 0.3 }).profit);

// Legal cap truncates the sweep
const capped = sweepRates(0.1, 0.9, { seed: 1, rateCap: 0.35 });
assert.strictEqual(capped.rows[capped.rows.length - 1].rate, 0.35);
assert.strictEqual(capped.cappedAt, 0.35);

// Credit policy: rejecting risky applicants lowers approval and the average PD of booked loans
const poolP = createApplicants({ seed: 3, numAgents: 5000 });
const open = evaluateRate(0.3, poolP);
const strict = evaluateRate(0.3, poolP, { maxPd: 0.08 });
assert.ok(strict.approvalRate < open.approvalRate && strict.avgPd < open.avgPd);

// Validation
assert.throws(() => sweepRates(0.5, 0.2), RangeError);
assert.throws(() => sweepRates(0.1, 0.5, { lgd: 2 }), RangeError);
assert.throws(() => sweepRates(0.1, 0.5, { rmaxRange: [0.5, 0.2] }), RangeError);
assert.throws(() => sweepRates(0.5, 0.9, { rateCap: 0.3 }), RangeError);

console.log('OK (credit)');
