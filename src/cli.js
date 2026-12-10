#!/usr/bin/env node
// CLI:
//   abs <price> [tolerance] [options]
//   abs sweep <min> <max> [--step N] [--runs N] [options]
const fs = require('fs');
const { quickValidate, sweepPrices, summarizeWtp } = require('./simulation');
const { parseWtpCsv } = require('./data');

const USAGE = `Usage:
  abs <price> [tolerance] [options]               Evaluate one price
  abs sweep <min> <max> [--step N] [--runs N]     Sweep a price range and mark the optimum

Options:
  --features "Feature A,Feature B"   features you offer (if omitted, only price is evaluated)
  --wtp MIN,MAX                      range of what your customers would pay (default 30,80)
  --wtp-file FILE.csv                observed WTP responses (one number per line, or a CSV column)
  --wtp-col NAME|N                   which CSV column holds the WTP (name or 1-based index)
  --smooth                           smooth the observed WTP distribution (helps with small samples)
  --cost N                           unit cost: shows expected profit
  --seed N                           seed (reproducible result)

Examples:
  abs 49
  abs 49 20
  abs 150 --wtp 100,300        # customers who would pay between $100 and $300
  abs 49 --cost 20             # with a $20 unit cost: shows expected profit
  abs 49 --features "Feature A,Feature B" --seed 42
  abs sweep 20 100 --cost 20   # price curve and optimal price by revenue and by profit
  abs sweep 5 15 --wtp-file survey.csv --cost 3   # use real survey answers instead of an assumed range`;

function fail(msg) {
  console.error((msg ? msg + '\n' : '') + USAGE);
  process.exit(1);
}

const money = x => (x < 0 ? '-' : '') + '$' + Math.abs(x).toFixed(2);
const num = (v, name, { integer = false, min = 0, exclusive = true } = {}) => {
  const n = Number(v);
  const okMin = exclusive ? n > min : n >= min;
  if (!Number.isFinite(n) || !okMin || (integer && !Number.isInteger(n))) {
    fail(`${name} must be ${integer ? 'an integer ' : 'a number '}${exclusive ? 'greater than' : 'greater than or equal to'} ${min}`);
  }
  return n;
};

// ---- Argument parsing --------------------------------------------------
const args = process.argv.slice(2);
const positional = [];
const opts = {};
const WITH_VALUE = new Set(['--features', '--seed', '--wtp', '--cost', '--step', '--runs', '--wtp-file', '--wtp-col']);

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (WITH_VALUE.has(a)) {
    const v = args[++i];
    if (v === undefined) fail(`Missing value for ${a}`);
    opts[a.slice(2)] = v;
  } else if (a === '--smooth') {
    opts.smooth = true;
  } else if (a === '-h' || a === '--help') {
    console.log(USAGE);
    process.exit(0);
  } else if (a.startsWith('--')) {
    fail(`Unknown option: ${a}`);
  } else {
    positional.push(a);
  }
}

let features;
if (opts.features !== undefined) {
  features = opts.features.split(',').map(f => f.trim()).filter(Boolean);
  if (features.length === 0) fail('--features needs at least one feature');
}
let wtpRange;
if (opts.wtp !== undefined) {
  wtpRange = opts.wtp.split(',').map(Number);
  if (wtpRange.length !== 2 || !wtpRange.every(Number.isFinite) || wtpRange[0] < 0 || wtpRange[0] >= wtpRange[1]) {
    fail('--wtp must be MIN,MAX with 0 <= MIN < MAX (e.g. --wtp 100,300)');
  }
}
const unitCost = opts.cost !== undefined ? num(opts.cost, '--cost', { exclusive: false }) : undefined;
// Observed WTP data (calibration)
let wtpSamples;
let wtpInfo;
if (opts['wtp-file'] !== undefined) {
  if (wtpRange) fail('Use either --wtp (assumed range) or --wtp-file (observed data), not both');
  let text;
  try {
    text = fs.readFileSync(opts['wtp-file'], 'utf8');
  } catch (e) {
    fail(`Cannot read ${opts['wtp-file']}: ${e.message}`);
  }
  try {
    const parsed = parseWtpCsv(text, { column: opts['wtp-col'] });
    wtpSamples = parsed.values;
    wtpInfo = { ...summarizeWtp(wtpSamples), skipped: parsed.skipped, column: parsed.column };
  } catch (e) {
    fail(`${opts['wtp-file']}: ${e.message}`);
  }
} else if (opts['wtp-col'] !== undefined || opts.smooth) {
  fail('--wtp-col and --smooth require --wtp-file');
}
const wtpSmoothing = Boolean(opts.smooth);

function printWtpInfo() {
  if (!wtpInfo) return;
  console.log(`WTP data: ${opts['wtp-file']} · column "${wtpInfo.column}" · n=${wtpInfo.n} · median ${money(wtpInfo.median)} · 10th–90th percentile ${money(wtpInfo.p10)}–${money(wtpInfo.p90)}` + (wtpSmoothing ? ' · smoothed' : ''));
  if (wtpInfo.skipped) console.log(`ℹ ${wtpInfo.skipped} row(s) skipped (not a positive number).`);
  if (wtpInfo.n < 20) console.log(`⚠ Only ${wtpInfo.n} responses: the demand curve will be coarse. Collect more data or try --smooth.`);
}

let seed;
if (opts.seed !== undefined) {
  seed = Number(opts.seed);
  if (!Number.isInteger(seed)) fail('--seed must be an integer');
}
const persona = wtpRange ? { wtpRange } : {};

// ---- Subcommand: sweep -------------------------------------------------------
if (positional[0] === 'sweep') {
  if (positional.length !== 3) fail('sweep needs <min> and <max>');
  const minPrice = num(positional[1], '<min>');
  const maxPrice = num(positional[2], '<max>');
  if (maxPrice <= minPrice) fail('<max> must be greater than <min>');
  const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : 100;
  const step = opts.step !== undefined ? num(opts.step, '--step') : undefined;

  let res;
  try {
    res = sweepPrices({ minPrice, maxPrice, step, runs, seed, unitCost, persona, featuresOffered: features, wtpSamples, wtpSmoothing });
  } catch (e) {
    fail(e.message);
  }

  const hasCost = unitCost !== undefined;
  const metric = hasCost ? 'expectedProfit' : 'expectedRevenue';
  const bestRev = res.best.revenue.price;
  const bestProfit = hasCost ? res.best.profit.price : undefined;
  const maxVal = Math.max(...res.points.map(p => p[metric]), 0);
  const BAR = 24;

  const w = wtpRange || [30, 80];
  console.log(`Price sweep $${minPrice}–$${maxPrice} · ${res.points.length} prices · ${runs} runs × 30 agents · ${wtpInfo ? 'observed WTP' : `WTP $${w[0]}–$${w[1]}`}` +
    (hasCost ? ` · cost ${money(unitCost)}` : '') + (features ? ` · features: ${features.join(', ')}` : ''));
  printWtpInfo();
  console.log('');
  console.log(`${'Price'.padStart(8)} ${'PMF'.padStart(7)} ${'Revenue'.padStart(9)}` + (hasCost ? ` ${'Profit'.padStart(9)}` : '') + `  Bar: ${hasCost ? 'profit' : 'revenue'}`);
  for (const p of res.points) {
    const bar = '█'.repeat(maxVal > 0 ? Math.round(Math.max(p[metric], 0) / maxVal * BAR) : 0);
    const marks = [p.price === bestRev ? 'max revenue' : '', hasCost && p.price === bestProfit ? 'max profit' : ''].filter(Boolean).join(', ');
    console.log(`${('$' + p.price).padStart(8)} ${(p.pmfScore.toFixed(1) + '%').padStart(7)} ${money(p.expectedRevenue).padStart(9)}` +
      (hasCost ? ` ${money(p.expectedProfit).padStart(9)}` : '') + `  ${bar.padEnd(BAR)}${marks ? ' ◀ ' + marks : ''}`);
  }
  console.log('');
  console.log(`Price that maximizes revenue:  $${bestRev}  (${money(res.best.revenue.expectedRevenue)} per potential customer)`);
  if (hasCost) {
    if (res.best.profit.expectedProfit > 0) {
      console.log(`Price that maximizes profit:   $${bestProfit}  (${money(res.best.profit.expectedProfit)} per potential customer)`);
    } else {
      console.log('⚠ No price in this range yields a positive profit with that cost and WTP.');
    }
  }
  if (res.plateau.min !== null) {
    console.log(`Near-optimal zone (≥98% of max ${hasCost ? 'profit' : 'revenue'}): $${res.plateau.min}–$${res.plateau.max}`);
  }
  const firstPrice = res.points[0].price;
  const lastPrice = res.points[res.points.length - 1].price;
  if (lastPrice < maxPrice) {
    console.log(`ℹ With --step ${step ?? 'auto'} the last price evaluated is $${lastPrice} (you asked for up to $${maxPrice}).`);
  }
  if ([bestRev, bestProfit].some(p => p !== undefined && (p === firstPrice || p === lastPrice))) {
    console.log('⚠ The optimum is at an end of the evaluated range: widen it to confirm there is no better price outside.');
  }
  console.log(`(Base seed ${seed === undefined ? 1 : seed}: the sweep is reproducible)`);
  process.exit(0);
}

// ---- Single price --------------------------------------------------------------
const price = Number(positional[0]);
const tolerance = positional[1] !== undefined ? Number(positional[1]) : 15;

if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(tolerance) || tolerance <= 0) {
  fail();
}

const r = quickValidate(price, tolerance, persona, { featuresOffered: features, unitCost, seed, wtpSamples, wtpSmoothing });
console.log(`Price: $${price}`);
if (features) console.log(`Features: ${features.join(', ')}`);
if (wtpRange) console.log(`Simulated WTP: $${wtpRange[0]}–$${wtpRange[1]}`);
printWtpInfo();
console.log(`PMF Score: ${r.pmfScore}%`);
console.log(`Buy: ${r.buyCount} of ${r.totalAgents} agents (maybe: ${r.maybeCount}, no-buy: ${r.noBuyCount})`);
console.log(`Quality Score: ${r.qualityScore}%`);
console.log(`Expected revenue per potential customer: ${money(r.expectedRevenue)}`);
if (unitCost !== undefined) {
  console.log(`Expected profit per potential customer: ${money(r.expectedProfit)} (unit margin ${money(price - unitCost)})`);
  if (price < unitCost) console.log('⚠ The price is below the cost: every sale loses money.');
}
console.log(seed !== undefined
  ? `(Seed ${seed}: the result is reproducible)`
  : '(Stochastic result: varies between runs; use --seed N to fix it)');
