#!/usr/bin/env node
// CLI:
//   abs <price> [tolerance] [options]
//   abs sweep <min> <max> [--step N] [--runs N] [options]
const fs = require('fs');
const { quickValidate, runMonteCarlo, sweepPrices, summarizeWtp } = require('./simulation');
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
  --fixed-cost N                     fixed launch/operating cost: adds break-even units
  --market-size N                    number of potential customers: adds expected buyers and net profit
  --seed N                           seed (reproducible result)
  --runs N                           simulation runs: with N > 1 reports P10/P50/P90 (default: 1; sweep: 100)
  --agents N                         agents per simulated cohort (default: 30; more agents = steadier results, slower)
  --format table|json|csv            output format (default: table)

Examples:
  abs 49
  abs 49 20
  abs 150 --wtp 100,300        # customers who would pay between $100 and $300
  abs 49 --cost 20             # with a $20 unit cost: shows expected profit
  abs 49 --features "Feature A,Feature B" --seed 42
  abs sweep 20 100 --cost 20   # price curve and optimal price by revenue and by profit
  abs sweep 5 15 --wtp-file survey.csv --cost 3   # use real survey answers instead of an assumed range
  abs 49 --runs 200 --cost 20 --seed 1            # P10/P50/P90 across 200 simulated cohorts
  abs 49 --cost 20 --fixed-cost 5000 --market-size 1000   # break-even units and net profit
  abs sweep 20 100 --cost 20 --format csv > sweep.csv`;

function fail(msg) {
  console.error((msg ? msg + '\n' : '') + USAGE);
  process.exit(1);
}

const money = x => (x < 0 ? '-' : '') + '$' + Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const int = x => Math.round(x).toLocaleString('en-US');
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
const WITH_VALUE = new Set(['--features', '--seed', '--wtp', '--cost', '--step', '--runs', '--wtp-file', '--wtp-col', '--format', '--fixed-cost', '--market-size', '--agents']);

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
const fixedCost = opts['fixed-cost'] !== undefined ? num(opts['fixed-cost'], '--fixed-cost', { exclusive: false }) : undefined;
const MAX_AGENTS = 1000000;
const numAgents = opts.agents !== undefined ? num(opts.agents, '--agents', { integer: true }) : 30;
if (numAgents > MAX_AGENTS) fail(`--agents must be at most ${MAX_AGENTS}`);
const marketSize = opts['market-size'] !== undefined ? num(opts['market-size'], '--market-size', { integer: true }) : undefined;
const hasNet = marketSize !== undefined && (unitCost !== undefined || fixedCost !== undefined);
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
  note(`WTP data: ${opts['wtp-file']} · column "${wtpInfo.column}" · n=${wtpInfo.n} · median ${money(wtpInfo.median)} · 10th–90th percentile ${money(wtpInfo.p10)}–${money(wtpInfo.p90)}` + (wtpSmoothing ? ' · smoothed' : ''));
  if (wtpInfo.skipped) note(`ℹ ${wtpInfo.skipped} row(s) skipped (not a positive number).`);
  if (wtpInfo.n < 20) note(`⚠ Only ${wtpInfo.n} responses: the demand curve will be coarse. Collect more data or try --smooth.`);
}

let seed;
if (opts.seed !== undefined) {
  seed = Number(opts.seed);
  if (!Number.isInteger(seed)) fail('--seed must be an integer');
}
const format = opts.format === undefined ? 'table' : opts.format;
if (!['table', 'json', 'csv'].includes(format)) fail('--format must be table, json or csv');
const machine = format !== 'table';
// In json/csv modes stdout carries only data; notes and warnings go to stderr
const note = msg => (machine ? console.error(msg) : console.log(msg));
const csvCell = v => (v === undefined ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
const persona = wtpRange ? { wtpRange } : {};

// ---- Subcommand: sweep -------------------------------------------------------
const breakEvenLine = (units, margin) => units === null
  ? 'Break-even: never (the price does not cover the unit cost)'
  : `Break-even: ${int(units)} units (unit margin ${money(margin)}, fixed cost ${money(fixedCost)})`;
const band = (b, f) => `P10 ${f(b.p10)} · P50 ${f(b.p50)} · P90 ${f(b.p90)}`;
const pct = x => x.toFixed(1) + '%';

// Everything runs inside main() and returns normally (no process.exit) so stdout is flushed
// even when piped; process.exit() could truncate large json/csv output.
function main() {
  if (positional[0] === 'sweep') {
    if (positional.length !== 3) fail('sweep needs <min> and <max>');
    const minPrice = num(positional[1], '<min>');
    const maxPrice = num(positional[2], '<max>');
    if (maxPrice <= minPrice) fail('<max> must be greater than <min>');
    const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : 100;
    const step = opts.step !== undefined ? num(opts.step, '--step') : undefined;

    let res;
    try {
      res = sweepPrices({ minPrice, maxPrice, step, runs, numAgents, seed, unitCost, fixedCost, marketSize, persona, featuresOffered: features, wtpSamples, wtpSmoothing });
    } catch (e) {
      fail(e.message);
    }

    const hasCost = unitCost !== undefined;
    const metric = hasCost ? 'expectedProfit' : 'expectedRevenue';
    const bestRev = res.best.revenue.price;
    const bestProfit = hasCost ? res.best.profit.price : undefined;
    const firstPrice = res.points[0].price;
    const lastPrice = res.points[res.points.length - 1].price;
    const endNotes = [];
    if (lastPrice < maxPrice) {
      endNotes.push(`ℹ With --step ${step ?? 'auto'} the last price evaluated is $${lastPrice} (you asked for up to $${maxPrice}).`);
    }
    if ([bestRev, bestProfit].some(p => p !== undefined && (p === firstPrice || p === lastPrice))) {
      endNotes.push('⚠ The optimum is at an end of the evaluated range: widen it to confirm there is no better price outside.');
    }
    const noProfit = hasCost && !(res.best.profit.expectedProfit > 0);

    if (machine) printWtpInfo();
    if (format === 'json') {
      console.log(JSON.stringify({ ...res, wtp: wtpInfo, notes: endNotes.concat(noProfit ? ['No price in this range yields a positive profit.'] : []) }, null, 2));
      endNotes.forEach(n => console.error(n));
      return;
    }
    if (format === 'csv') {
      const cols = ['price', 'pmf_score', 'pmf_p10', 'pmf_p50', 'pmf_p90', 'expected_revenue', 'revenue_p10', 'revenue_p50', 'revenue_p90']
        .concat(hasCost ? ['expected_profit', 'profit_p10', 'profit_p50', 'profit_p90'] : [],
        fixedCost !== undefined ? ['break_even_units'] : [],
        marketSize !== undefined ? ['expected_buyers'] : [],
        hasNet ? ['expected_net_profit', 'prob_break_even'] : [],
        ['best_revenue'], hasCost ? ['best_profit'] : []);
      console.log(cols.join(','));
      for (const p of res.points) {
        const g = p.range;
        const row = [p.price, p.pmfScore, g.pmfScore.p10, g.pmfScore.p50, g.pmfScore.p90, p.expectedRevenue, g.expectedRevenue.p10, g.expectedRevenue.p50, g.expectedRevenue.p90]
          .concat(hasCost ? [p.expectedProfit, g.expectedProfit.p10, g.expectedProfit.p50, g.expectedProfit.p90] : [],
          fixedCost !== undefined ? [p.breakEvenUnits ?? ''] : [],
          marketSize !== undefined ? [p.expectedBuyers] : [],
          hasNet ? [p.expectedNetProfit, p.probBreakEven] : [],
          [p.price === bestRev], hasCost ? [p.price === bestProfit] : []);
        console.log(row.map(csvCell).join(','));
      }
      endNotes.forEach(n => console.error(n));
      return;
    }

    const maxVal = Math.max(...res.points.map(p => p[metric]), 0);
    const BAR = 24;

    const w = wtpRange || [30, 80];
    console.log(`Price sweep $${minPrice}–$${maxPrice} · ${res.points.length} prices · ${runs} runs × ${numAgents} agents · ${wtpInfo ? 'observed WTP' : `WTP $${w[0]}–$${w[1]}`}` +
      (hasCost ? ` · cost ${money(unitCost)}` : '') + (features ? ` · features: ${features.join(', ')}` : ''));
    printWtpInfo();
    console.log('');
    console.log(`${'Price'.padStart(8)} ${'PMF'.padStart(7)} ${'Revenue'.padStart(9)}` + (hasCost ? ` ${'Profit'.padStart(9)}` : '') + (fixedCost !== undefined ? ` ${'BE units'.padStart(9)}` : '') + (hasNet ? ` ${'Net profit'.padStart(12)} ${'P(BE)'.padStart(6)}` : '') + `  Bar: ${hasCost ? 'profit' : 'revenue'}`);
    for (const p of res.points) {
      const bar = '█'.repeat(maxVal > 0 ? Math.round(Math.max(p[metric], 0) / maxVal * BAR) : 0);
      const marks = [p.price === bestRev ? 'max revenue' : '', hasCost && p.price === bestProfit ? 'max profit' : ''].filter(Boolean).join(', ');
      console.log(`${('$' + p.price).padStart(8)} ${(p.pmfScore.toFixed(1) + '%').padStart(7)} ${money(p.expectedRevenue).padStart(9)}` +
        (hasCost ? ` ${money(p.expectedProfit).padStart(9)}` : '') +
      (fixedCost !== undefined ? ` ${(p.breakEvenUnits === null ? 'never' : int(p.breakEvenUnits)).padStart(9)}` : '') +
      (hasNet ? ` ${money(p.expectedNetProfit).padStart(12)} ${(Math.round(p.probBreakEven * 100) + '%').padStart(6)}` : '') + `  ${bar.padEnd(BAR)}${marks ? ' ◀ ' + marks : ''}`);
    }
    console.log('');
    console.log(`Price that maximizes revenue:  $${bestRev}  (${money(res.best.revenue.expectedRevenue)} per potential customer)`);
    if (hasCost) {
      if (!noProfit) {
        console.log(`Price that maximizes profit:   $${bestProfit}  (${money(res.best.profit.expectedProfit)} per potential customer)`);
      } else {
        console.log('⚠ No price in this range yields a positive profit with that cost and WTP.');
      }
    }
    if (res.plateau.min !== null) {
      console.log(`Near-optimal zone (≥98% of max ${hasCost ? 'profit' : 'revenue'}): $${res.plateau.min}–$${res.plateau.max}`);
    }
    const bestPoint = hasCost && !noProfit ? res.best.profit : res.best.revenue;
    if (hasNet) {
      const anyCovers = res.points.some(p => p.breaksEven);
      if (!anyCovers) console.log(`⚠ No price in this range covers the fixed cost with ${int(marketSize)} potential customers.`);
      else console.log(`At $${bestPoint.price}: ${int(bestPoint.expectedBuyers)} expected buyers of ${int(marketSize)} → net profit ${money(bestPoint.expectedNetProfit)} (covers the fixed cost in ${Math.round(bestPoint.probBreakEven * 100)}% of simulated cohorts).`);
    } else if (fixedCost !== undefined) {
      console.log(`Break-even at $${bestPoint.price}: ${bestPoint.breakEvenUnits === null ? 'never' : int(bestPoint.breakEvenUnits) + ' units'}. Add --market-size to compare with expected buyers.`);
    }
    if (runs > 1) {
      const g = bestPoint.range[metric];
      console.log(`Spread at $${bestPoint.price} (${metric === 'expectedProfit' ? 'profit' : 'revenue'} per potential customer): ${band(g, money)}`);
      console.log(`  ↳ varies across ${runs} simulated cohorts of ${numAgents} agents; it does not include uncertainty in your WTP assumption.`);
    }
    endNotes.forEach(n => console.log(n));
    console.log(`(Base seed ${seed === undefined ? 1 : seed}: the sweep is reproducible)`);
    return;
  }

  // ---- Single price --------------------------------------------------------------
  const price = Number(positional[0]);
  const tolerance = positional[1] !== undefined ? Number(positional[1]) : 15;

  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(tolerance) || tolerance <= 0) {
    fail();
  }
  const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : 1;

  if (runs > 1) {
    const mc = runMonteCarlo({ price, tolerance, persona, featuresOffered: features, unitCost, fixedCost, marketSize, seed, wtpSamples, wtpSmoothing, runs, numAgents });
    if (machine) printWtpInfo();
    if (format === 'json') {
      console.log(JSON.stringify({ ...mc, wtp: wtpInfo }, null, 2));
    } else if (format === 'csv') {
      const metrics = ['pmfScore', 'expectedRevenue'].concat(unitCost !== undefined ? ['expectedProfit'] : [], marketSize !== undefined ? ['expectedBuyers'] : [], hasNet ? ['expectedNetProfit'] : []);
      const names = { pmfScore: 'pmf', expectedRevenue: 'revenue', expectedProfit: 'profit', expectedBuyers: 'buyers', expectedNetProfit: 'net_profit' };
      const extra = (fixedCost !== undefined ? [['break_even_units', mc.breakEvenUnits ?? '']] : []).concat(hasNet ? [['prob_break_even', mc.probBreakEven]] : []);
      console.log(['price', 'runs'].concat(...metrics.map(m => ['mean', 'p10', 'p50', 'p90'].map(k => `${names[m]}_${k}`)), extra.map(e => e[0])).join(','));
      console.log([price, runs].concat(...metrics.map(m => [mc[m].mean, mc[m].p10, mc[m].p50, mc[m].p90]), extra.map(e => e[1])).map(csvCell).join(','));
    } else {
      console.log(`Price: $${price}`);
      if (features) console.log(`Features: ${features.join(', ')}`);
      if (wtpRange) console.log(`Simulated WTP: $${wtpRange[0]}–$${wtpRange[1]}`);
      printWtpInfo();
      console.log(`Runs: ${runs} × ${mc.numAgents} agents`);
      console.log(`PMF Score: ${pct(mc.pmfScore.mean)} mean (${band(mc.pmfScore, pct)})`);
      console.log(`Expected revenue per potential customer: ${money(mc.expectedRevenue.mean)} mean (${band(mc.expectedRevenue, money)})`);
      if (unitCost !== undefined) {
        console.log(`Expected profit per potential customer: ${money(mc.expectedProfit.mean)} mean (${band(mc.expectedProfit, money)})`);
        if (price < unitCost) console.log('⚠ The price is below the cost: every sale loses money.');
      }
      if (fixedCost !== undefined) console.log(breakEvenLine(mc.breakEvenUnits, price - (unitCost ?? 0)));
    if (marketSize !== undefined) console.log(`Expected buyers: ${int(mc.expectedBuyers.mean)} of ${int(marketSize)} mean (${band(mc.expectedBuyers, int)})`);
    if (hasNet) {
      console.log(`Expected net profit: ${money(mc.expectedNetProfit.mean)} mean (${band(mc.expectedNetProfit, money)})`);
      console.log(`Probability of covering the fixed cost: ${Math.round(mc.probBreakEven * 100)}% of simulated cohorts`);
    } else if (fixedCost !== undefined) {
      console.log('  Add --market-size to compare break-even units with expected buyers.');
    }
    console.log('  ↳ P10–P90 varies across simulated cohorts; it does not include uncertainty in your WTP assumption.');
      console.log(seed !== undefined
        ? `(Base seed ${seed}: the result is reproducible)`
        : '(Stochastic result: varies between runs; use --seed N to fix it)');
    }
    return;
  }

  const r = quickValidate(price, tolerance, persona, { featuresOffered: features, unitCost, fixedCost, marketSize, seed, wtpSamples, wtpSmoothing, numAgents });
  if (machine) printWtpInfo();
  if (format === 'json') {
    const { agentDetails, ...summary } = r;
    console.log(JSON.stringify({ price, seed, wtp: wtpInfo, ...summary }, null, 2));
    if (unitCost !== undefined && price < unitCost) console.error('⚠ The price is below the cost: every sale loses money.');
    return;
  }
  if (format === 'csv') {
    const cols = ['price', 'pmf_score', 'buy', 'maybe', 'no_buy', 'total_agents', 'quality_score', 'expected_revenue'].concat(unitCost !== undefined ? ['expected_profit'] : [], fixedCost !== undefined ? ['break_even_units'] : [], marketSize !== undefined ? ['expected_buyers'] : [], hasNet ? ['expected_net_profit', 'breaks_even'] : []);
    const row = [price, r.pmfScore, r.buyCount, r.maybeCount, r.noBuyCount, r.totalAgents, r.qualityScore, r.expectedRevenue].concat(unitCost !== undefined ? [r.expectedProfit] : [], fixedCost !== undefined ? [r.breakEvenUnits ?? ''] : [], marketSize !== undefined ? [r.expectedBuyers] : [], hasNet ? [r.expectedNetProfit, r.breaksEven] : []);
    console.log(cols.join(','));
    console.log(row.map(csvCell).join(','));
    if (unitCost !== undefined && price < unitCost) console.error('⚠ The price is below the cost: every sale loses money.');
    return;
  }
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
  if (fixedCost !== undefined) console.log(breakEvenLine(r.breakEvenUnits, price - (unitCost ?? 0)));
  if (marketSize !== undefined) console.log(`Expected buyers: ${int(r.expectedBuyers)} of ${int(marketSize)} potential customers`);
  if (hasNet) console.log(`Expected net profit: ${money(r.expectedNetProfit)}` + (fixedCost !== undefined ? (r.breaksEven ? ' → covers the fixed cost' : ' → does NOT cover the fixed cost') : ''));
  else if (fixedCost !== undefined) console.log('  Add --market-size to compare break-even units with expected buyers.');
  console.log(seed !== undefined
    ? `(Seed ${seed}: the result is reproducible)`
    : '(Stochastic result: varies between runs; use --seed N to fix it)');
}

main();
