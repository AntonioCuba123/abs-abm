// Credit-rate simulator: which annual rate maximizes the expected profit of a loan product?
//
// Same idea as the pricing simulator (synthetic customers, a sweep, an optimum), with the two things
// that make a rate different from a price:
//   1. ADVERSE SELECTION: the borrowers with the fewest alternatives (highest risk) tolerate the highest
//      rates, so raising the rate loses the good payers first (`rho` links tolerance and risk).
//   2. DEFAULT LOSS: each loan can fail; the lender loses LGD * the outstanding balance.
//
// Every default below is an ASSUMPTION, not measured data. Calibrate with your own portfolio
// (approval rate, take-up, observed default) before trusting the numbers.
const { createRng } = require('./simulation');

const DEFAULTS = {
  amount: 5000,          // loan principal
  termMonths: 24,        // term (monthly annuity)
  fundingCost: 0.08,     // annual cost of the money you lend
  opexPerLoan: 80,       // origination + servicing cost per loan granted
  lgd: 0.6,              // share of the outstanding balance lost at default (1 - recovery)
  rmaxRange: [0.20, 0.60], // annual rate each applicant is willing to accept: uniform between these
  pdMedian: 0.06,        // median 12-month probability of default of applicants
  pdSigma: 0.8,          // dispersion (log scale) of that probability across applicants
  rho: 0.5,              // 0..1: how strongly higher risk goes with higher tolerance to the rate (adverse selection)
  defaultCorrelation: 0, // 0..0.99: only for simulated defaults (simulateSweep): how much defaults move together (0 = independent)
  pdSensitivity: 0.15,   // relative rise of PD per +10 percentage points of rate (heavier payments, moral hazard)
  rateRef: 0.30,         // rate at which `pdMedian` is observed
  maxPd: 1,              // credit policy: reject applicants whose PD is above this (1 = approve everyone)
  rateCap: undefined,    // legal maximum rate (the sweep never goes above it)
  numAgents: 2000,
  marketSize: undefined  // applicants per period: scales to total profit
};

// ---- math helpers -------------------------------------------------------------------
const normCdf = z => {            // Abramowitz-Stegun 26.2.17, error < 1e-7
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
};
const normal = rng => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()); // Box-Muller
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const normInv = p => {            // Acklam's rational approximation of the inverse normal CDF, relative error < 1.2e-9
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239];
  const b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572];
  const c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783];
  const d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const tail = q => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  if (p < 0.02425) return tail(Math.sqrt(-2 * Math.log(p)));
  if (p > 0.97575) return -tail(Math.sqrt(-2 * Math.log(1 - p)));
  const q = p - 0.5, r = q * q;
  return (((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1);
};

function resolve(options) {
  const c = { ...DEFAULTS, ...options };
  const pos = (v, n) => { if (!Number.isFinite(v) || v <= 0) throw new RangeError(`invalid ${n}: ${v}. Must be a number greater than 0`); };
  pos(c.amount, 'amount'); pos(c.termMonths, 'termMonths'); pos(c.numAgents, 'numAgents'); pos(c.pdMedian, 'pdMedian'); pos(c.rateRef, 'rateRef');
  if (!Number.isInteger(c.termMonths)) throw new RangeError(`invalid termMonths: ${c.termMonths}. Must be an integer`);
  for (const [k, lo, hi] of [['lgd', 0, 1], ['rho', 0, 1], ['maxPd', 0, 1], ['fundingCost', 0, 5], ['pdSigma', 0, 5], ['defaultCorrelation', 0, 0.99]]) {
    if (!Number.isFinite(c[k]) || c[k] < lo || c[k] > hi) throw new RangeError(`invalid ${k}: ${c[k]}. Must be between ${lo} and ${hi}`);
  }
  if (!Array.isArray(c.rmaxRange) || c.rmaxRange.length !== 2 || !(c.rmaxRange[0] < c.rmaxRange[1]) || c.rmaxRange[0] < 0) {
    throw new RangeError(`invalid rmaxRange: ${c.rmaxRange}. Must be [min, max] with 0 <= min < max`);
  }
  return c;
}

/**
 * A pool of synthetic applicants. Each has `rmax` (highest annual rate they would accept) and `pd`
 * (12-month default probability at the reference rate). Generated once and reused for every rate in a
 * sweep, so the curve compares rates on the SAME people (no sampling noise between points).
 */
function createApplicants(options = {}) {
  const c = resolve(options);
  const rng = options.seed !== undefined ? createRng(options.seed) : Math.random;
  const [lo, hi] = c.rmaxRange;
  const out = [];
  for (let i = 0; i < c.numAgents; i++) {
    const zRisk = normal(rng);
    const zTol = c.rho * zRisk + Math.sqrt(1 - c.rho * c.rho) * normal(rng);
    out.push({
      pd: clamp(c.pdMedian * Math.exp(c.pdSigma * zRisk), 0.0005, 0.95),
      rmax: lo + (hi - lo) * normCdf(zTol)
    });
  }
  return out;
}

/**
 * Expected profit of ONE loan to a borrower with 12-month default probability `pd`, at annual `rate`.
 * Month by month: the borrower pays interest and principal unless they default (monthly hazard from `pd`),
 * in which case the lender loses LGD * outstanding balance and stops receiving interest.
 */
function loanEconomics(rate, pd, options = {}) {
  const c = resolve(options);
  const n = c.termMonths, i = rate / 12, f = c.fundingCost / 12;
  // Higher rate -> heavier payments -> more defaults (assumption, see pdSensitivity)
  const pdEff = clamp(pd * (1 + c.pdSensitivity * ((rate - c.rateRef) / 0.10)), 0.0005, 0.99);
  const h = 1 - Math.pow(1 - pdEff, 1 / 12);
  const pay = i === 0 ? c.amount / n : c.amount * i / (1 - Math.pow(1 + i, -n));
  let bal = c.amount, alive = 1, interest = 0, funding = 0, loss = 0, lifeMonths = 0;
  for (let t = 1; t <= n; t++) {
    const interestDue = bal * i;
    funding += alive * bal * f;
    interest += alive * (1 - h) * interestDue;
    loss += alive * h * c.lgd * bal;
    lifeMonths += alive;
    bal = bal - (pay - interestDue);
    alive *= 1 - h;
  }
  return { interest, funding, loss, opex: c.opexPerLoan, profit: interest - funding - loss - c.opexPerLoan, payment: pay, pdEff, survival: alive };
}

/** What happens at one annual `rate` for a pool of applicants. */
function evaluateRate(rate, applicants, options = {}) {
  const c = resolve(options);
  let applied = 0, approved = 0, taken = 0, interest = 0, funding = 0, loss = 0, opex = 0, profit = 0, pdSum = 0;
  for (const a of applicants) {
    applied++;
    if (a.pd > c.maxPd) continue;       // credit policy rejects
    approved++;
    if (a.rmax < rate) continue;        // approved, but the rate is above what they accept
    const e = loanEconomics(rate, a.pd, c);
    taken++; interest += e.interest; funding += e.funding; loss += e.loss; opex += e.opex; profit += e.profit; pdSum += e.pdEff;
  }
  const per = x => x / applied;
  return {
    rate, applicants: applied,
    approvalRate: approved / applied,
    takeUp: taken / applied,                          // share of ALL applicants that end with a loan
    takeUpOfApproved: approved ? taken / approved : 0,
    avgPd: taken ? pdSum / taken : 0,                 // risk of the loans actually booked (adverse selection shows here)
    interestPerApplicant: per(interest), fundingPerApplicant: per(funding), lossPerApplicant: per(loss), opexPerApplicant: per(opex),
    profitPerApplicant: per(profit),
    volumePerApplicant: per(taken * c.amount),
    totalProfit: c.marketSize !== undefined ? per(profit) * c.marketSize : undefined
  };
}

/** The rates of a sweep: from `min` to `max` (or the legal cap, if lower) in steps of `step`. */
function rateGrid(min, max, step, c) {
  const top = c.rateCap !== undefined ? Math.min(max, c.rateCap) : max;
  if (top < min) throw new RangeError(`rateCap ${c.rateCap} is below the sweep minimum ${min}`);
  const rates = [];
  for (let r = min; r <= top + 1e-9; r += step) rates.push(Math.round(r * 1e6) / 1e6);
  return rates;
}

/**
 * Sweep annual rates from `min` to `max` and mark the optimum by expected profit and by volume.
 * With `runs` > 1 it repeats over independent pools and averages (seed + r per run).
 */
function sweepRates(min, max, options = {}) {
  const c = resolve(options);
  const { step = 0.01, runs = 1 } = options;
  if (!(min >= 0) || !(max > min)) throw new RangeError(`invalid range: ${min}-${max}. Need 0 <= min < max`);
  if (!(step > 0)) throw new RangeError(`invalid step: ${step}`);
  if (!Number.isInteger(runs) || runs < 1) throw new RangeError(`invalid runs: ${runs}`);
  const rates = rateGrid(min, max, step, c);

  const rows = rates.map(rate => ({ rate }));
  const keys = ['approvalRate', 'takeUp', 'takeUpOfApproved', 'avgPd', 'interestPerApplicant', 'fundingPerApplicant', 'lossPerApplicant', 'opexPerApplicant', 'profitPerApplicant', 'volumePerApplicant', 'totalProfit'];
  for (let k = 0; k < runs; k++) {
    const pool = createApplicants({ ...options, seed: options.seed !== undefined ? options.seed + k : undefined });
    rates.forEach((rate, j) => {
      const ev = evaluateRate(rate, pool, c);
      for (const key of keys) if (ev[key] !== undefined) rows[j][key] = (rows[j][key] || 0) + ev[key] / runs;
    });
  }
  const best = by => rows.reduce((b, r) => (r[by] > b[by] ? r : b), rows[0]);
  const optimalProfit = best('profitPerApplicant');
  return {
    rows,
    optimalByProfit: optimalProfit,
    optimalByVolume: best('volumePerApplicant'),
    profitable: optimalProfit.profitPerApplicant > 0,
    cappedAt: c.rateCap !== undefined && c.rateCap < max ? c.rateCap : undefined,
    // The optimum sitting on the edge of the sweep means the range is too narrow (or the cap binds)
    optimumAtEdge: optimalProfit.rate === rows[0].rate || optimalProfit.rate === rows[rows.length - 1].rate
  };
}

// ---- Simulated defaults: a distribution of outcomes, with defaults that can move together ------------------
// `evaluateRate` returns EXPECTED values: every loan is charged its probability of default. Here each loan either defaults
// or does not, in many simulated portfolios, so you get a distribution (mean, spread, bad years) and not one number.
//
// Defaults can move together through ONE common factor (Vasicek one-factor model): each simulated portfolio draws a
// shared shock M ~ N(0,1) (a good or a bad year) and every loan defaults with the probability conditional on it:
//   P(default over the term | M) = Phi((Phi^-1(PDterm) - sqrt(corr) * M) / sqrt(1 - corr))
// `corr` is `defaultCorrelation`. Its average over M is the loan's own PDterm, so the expected loss does not change with
// the correlation: only the SPREAD does (the bad years get worse and the good ones better). With corr = 0 the defaults are
// independent and the mean converges to what `evaluateRate` returns. WHEN in the term a loan defaults follows the same
// monthly hazard as `loanEconomics`; it is not tied to the factor, which is a simplification.
// The correlation is an ASSUMPTION: a snapshot of a portfolio does not identify it.

/** Cash flows of the annuity at `rate`: balance at the start of each month and the cumulative interest and funding. */
function schedule(rate, c) {
  const n = c.termMonths, i = rate / 12, f = c.fundingCost / 12;
  const pay = i === 0 ? c.amount / n : c.amount * i / (1 - Math.pow(1 + i, -n));
  const bal = new Float64Array(n + 1), cumInterest = new Float64Array(n + 1), cumFunding = new Float64Array(n + 1);
  let b = c.amount;
  for (let t = 1; t <= n; t++) {
    bal[t] = b;
    cumInterest[t] = cumInterest[t - 1] + b * i;
    cumFunding[t] = cumFunding[t - 1] + b * f;
    b -= pay - b * i;
  }
  return { bal, cumInterest, cumFunding };
}

const quantile = (sorted, q) => {
  const x = (sorted.length - 1) * q, lo = Math.floor(x), hi = Math.ceil(x);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (x - lo);
};
const summarize = values => {
  const sorted = Float64Array.from(values).sort();
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(values.reduce((a, b) => a + (b - mean) * (b - mean), 0) / Math.max(1, values.length - 1));
  return { mean, sd, p5: quantile(sorted, 0.05), p50: quantile(sorted, 0.5), p95: quantile(sorted, 0.95) };
};

/**
 * Simulated defaults over a sweep of annual rates. Same applicants and the same random draws at every rate (so the
 * curves are comparable and smooth). Per applicant, like `sweepRates`. Options: `defaultCorrelation` (0..0.99),
 * `simRuns` (simulated portfolios, default 300, at most 2000), plus every option of `sweepRates` (`runs` is not used).
 */
function simulateSweep(min, max, options = {}) {
  const c = resolve(options);
  const { step = 0.01, simRuns = 300 } = options;
  if (!(min >= 0) || !(max > min)) throw new RangeError(`invalid range: ${min}-${max}. Need 0 <= min < max`);
  if (!(step > 0)) throw new RangeError(`invalid step: ${step}`);
  if (!Number.isInteger(simRuns) || simRuns < 1 || simRuns > 2000) throw new RangeError(`invalid simRuns: ${simRuns}. Must be an integer between 1 and 2000`);
  const rates = rateGrid(min, max, step, c);
  const pool = createApplicants(options);
  const rng = options.seed !== undefined ? createRng(options.seed + 0x9E3779B1) : Math.random;
  const N = pool.length, corr = c.defaultCorrelation, sc = Math.sqrt(corr), sq = Math.sqrt(1 - corr);
  const M = new Float64Array(simRuns), U = new Float64Array(simRuns * N);
  // Antithetic pairs for the common shock (M and -M): the shock averages exactly 0 in the sample, which removes most of the noise in the mean
  for (let k = 0; k < simRuns; k++) { M[k] = k % 2 === 1 ? -M[k - 1] : normal(rng); for (let i = 0; i < N; i++) U[k * N + i] = rng(); }

  const rows = rates.map(rate => {
    const { bal, cumInterest, cumFunding } = schedule(rate, c);
    const n = c.termMonths, idx = [], pdTerm = [], z = [], h = [];
    for (let i = 0; i < N; i++) {
      const a = pool[i];
      if (a.pd > c.maxPd || a.rmax < rate) continue;
      const pdEff = clamp(a.pd * (1 + c.pdSensitivity * ((rate - c.rateRef) / 0.10)), 0.0005, 0.99);
      const pt = 1 - Math.pow(1 - pdEff, n / 12);
      idx.push(i); pdTerm.push(pt); z.push(normInv(pt)); h.push(1 - Math.pow(1 - pdEff, 1 / 12));
    }
    const okProfit = cumInterest[n] - cumFunding[n] - c.opexPerLoan;
    const profit = new Array(simRuns), loss = new Array(simRuns), share = new Array(simRuns);
    for (let k = 0; k < simRuns; k++) {
      let pr = 0, ls = 0, defaults = 0;
      for (let j = 0; j < idx.length; j++) {
        const u = U[k * N + idx[j]];
        const pc = corr === 0 ? pdTerm[j] : clamp(normCdf((z[j] - sc * M[k]) / sq), 1e-12, 1 - 1e-12);
        if (u < pc) {
          // defaults: the month follows the loan's own (truncated geometric) timing
          const T = Math.min(n, Math.max(1, Math.ceil(Math.log(1 - (u / pc) * pdTerm[j]) / Math.log(1 - h[j]))));
          const l = c.lgd * bal[T];
          pr += cumInterest[T - 1] - cumFunding[T] - l - c.opexPerLoan; ls += l; defaults++;
        } else pr += okProfit;
      }
      profit[k] = pr / N; loss[k] = ls / N; share[k] = idx.length ? defaults / idx.length : 0;
    }
    const expected = evaluateRate(rate, pool, c);
    return {
      rate, takeUp: idx.length / N, loans: idx.length,
      expectedProfitPerApplicant: expected.profitPerApplicant, expectedLossPerApplicant: expected.lossPerApplicant,
      profitPerApplicant: summarize(profit), lossPerApplicant: summarize(loss), defaultShare: summarize(share),
      probLoss: profit.filter(x => x < 0).length / simRuns
    };
  });
  const best = f => rows.reduce((b, r) => (f(r) > f(b) ? r : b), rows[0]);
  const optimalByMean = best(r => r.profitPerApplicant.mean), optimalByP5 = best(r => r.profitPerApplicant.p5);
  return {
    rows, optimalByMean, optimalByP5,
    profitable: optimalByMean.profitPerApplicant.mean > 0,
    tailChangesTheRate: optimalByMean.rate !== optimalByP5.rate,
    cappedAt: c.rateCap !== undefined && c.rateCap < max ? c.rateCap : undefined,
    defaultCorrelation: corr, simRuns
  };
}

// ---- Stress: the same sweep under worse assumptions, and the rate that holds up ----------------------------
// A scenario is a SHIFT of your own assumptions, not a set of invented values: { fundingCost: { add: 0.03 }, pdMedian: { mul: 2 } }.
// Each shift is { add } (percentage points / fractions), { mul } or { set }. The presets below are ILLUSTRATIVE (they are the
// shifts of docs/credit-b2b-vehicle.md): replace them with the scenarios you actually fear.
const STRESS_PRESETS = {
  adverse: { fundingCost: { add: 0.03 }, pdMedian: { mul: 2 }, lgd: { add: 0.15 }, rho: { add: 0.2 } },
  severe: { fundingCost: { add: 0.06 }, pdMedian: { mul: 3.75 }, lgd: { add: 0.30 }, rho: { add: 0.4 } }
};
const STRESS_BOUNDS = { fundingCost: [0, 5], pdMedian: [1e-6, 0.99], lgd: [0, 1], rho: [0, 1] };

function shiftValue(key, value, spec) {
  const kinds = ['add', 'mul', 'set'].filter(k => spec[k] !== undefined);
  if (kinds.length !== 1 || !Number.isFinite(spec[kinds[0]])) throw new RangeError(`invalid shift for ${key}: use exactly one of add, mul, set (a number)`);
  const raw = kinds[0] === 'add' ? value + spec.add : kinds[0] === 'mul' ? value * spec.mul : spec.set;
  const [lo, hi] = STRESS_BOUNDS[key];
  return { value: Math.round(Math.min(hi, Math.max(lo, raw)) * 1e9) / 1e9, clamped: raw < lo || raw > hi };
}

/**
 * The sweep under the base assumptions and under each scenario, plus the rates that hold up across all of them.
 * `scenarios`: preset names ('adverse', 'severe') and/or { name, fundingCost?, pdMedian?, lgd?, rho? } shifts.
 */
function stressRates(min, max, options = {}, scenarios = ['adverse', 'severe']) {
  const base = resolve(options);
  const list = [{ name: 'base' }, ...scenarios.map(sc => {
    if (typeof sc === 'string') {
      if (!STRESS_PRESETS[sc]) throw new RangeError(`unknown scenario "${sc}". Presets: ${Object.keys(STRESS_PRESETS).join(', ')}; or define your own`);
      return { name: sc, ...STRESS_PRESETS[sc] };
    }
    if (!sc || typeof sc.name !== 'string' || !sc.name) throw new RangeError('a custom scenario needs a name');
    return sc;
  })];
  const names = list.map(x => x.name);
  if (new Set(names).size !== names.length) throw new RangeError(`scenario names must be different: ${names.join(', ')}`);

  const results = list.map(sc => {
    const params = {}, clamped = [];
    for (const key of Object.keys(STRESS_BOUNDS)) {
      if (sc[key] === undefined) { params[key] = base[key]; continue; }
      const r = shiftValue(key, base[key], sc[key]);
      params[key] = r.value;
      if (r.clamped) clamped.push(key);
    }
    return { name: sc.name, params, clamped, sweep: sweepRates(min, max, { ...options, ...params }) };
  });

  // Which rate holds up? Profit per applicant of each rate in each scenario (all sweeps share the same rates).
  const rates = results[0].sweep.rows.map(r => r.rate);
  const profit = results.map(r => r.sweep.rows.map(x => x.profitPerApplicant));
  const bestPer = profit.map(row => Math.max(...row));
  const cols = rates.map((rate, j) => {
    const col = profit.map(row => row[j]);
    return { rate, worst: Math.min(...col), worstScenario: names[col.indexOf(Math.min(...col))], regret: Math.max(...col.map((v, i) => bestPer[i] - v)) };
  });
  const maximin = cols.reduce((b, c) => (c.worst > b.worst ? c : b), cols[0]);
  const minRegret = cols.reduce((b, c) => (c.regret < b.regret ? c : b), cols[0]);
  return {
    scenarios: results,
    rates,
    robust: {
      // Only a rate that earns something in EVERY scenario "holds up". If none does, there is no best worst case:
      // the rate with a worst profit of 0 is just the one nobody accepts (not lending).
      holdsUp: maximin.worst > 0,
      maximin: maximin.worst > 0 ? { rate: maximin.rate, worstProfit: maximin.worst, scenario: maximin.worstScenario } : null,
      minRegret: { rate: minRegret.rate, maxRegret: minRegret.regret }
    },
    unprofitableIn: results.filter(r => !r.sweep.profitable).map(r => r.name),
    columns: cols
  };
}

module.exports = { sweepRates, evaluateRate, loanEconomics, createApplicants, stressRates, simulateSweep, STRESS_PRESETS, DEFAULTS, _normInv: normInv, _normCdf: normCdf };
