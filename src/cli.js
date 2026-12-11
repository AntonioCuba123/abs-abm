#!/usr/bin/env node
// CLI:
//   abs <price> [tolerance] [options]
//   abs sweep <min> <max> [--step N] [--runs N] [options]
const fs = require('fs');
const path = require('path');
const { quickValidate, runMonteCarlo, sweepPrices, sensitivitySweep, featureImpact, learnWtpScale, runPriceExperiment, checkObserved, summarizeWtp } = require('./simulation');
const { parseWtpCsv, parseGaborGranger, parseVanWestendorp } = require('./data');
const style = require('./style');
style.install();

const USAGE = `Usage: abs <price> | abs <command> [options]

COMMANDS
  abs <price> [tolerance] [options]            Evaluate one price
  abs sweep <min> <max> [--step N] [--runs N]  Sweep a price range and mark the optimum
  abs check <price> --buyers N --total M       Does the simulation agree with what really happened?
  abs impact <price> --features "A,B"          Which feature would add (or lose) the most buyers?
  abs learn [min max] --observed "49:31/200"   Learn how much customers really pay from real results (Bayesian)
  abs experiment <min> <max>                   How many visitors does it take to find the best price by testing it?

THE CUSTOMERS: WHAT THEY WOULD PAY
  --wtp MIN,MAX                      range of what your customers would pay (default 30,80)
  --wtp-file FILE.csv                observed WTP responses (one number per line, or a CSV column)
  --wtp-col NAME|N                   which CSV column holds the WTP (name or 1-based index)
  --smooth                           smooth the observed WTP distribution (helps with small samples)
  --distribution uniform|lognormal|segmented   shape of the WTP distribution (default: uniform)
  --wtp-grid "MIN,MAX;MIN,MAX;..."   (sweep) run the sweep under several WTP ranges and find the price that holds up
  --survey gabor-granger|van-westendorp   (with --wtp-file) the file is a pricing survey, not a list of WTP answers

FEATURES
  --features "Feature A,Feature B"   features you offer (if omitted, only price is evaluated)
  --feature-weights "Feature A=3,Feature B=1"   how much each feature matters (default 1 each); coverage is weighted
  --must-have "Feature A,Feature B"   deal-breakers: whoever needs one you do not offer never buys (needs --features)
  --tolerance-pct N                  "maybe" band as a % over each customer's WTP (15 = they hesitate up to 15% above it); replaces [tolerance]
  --wtp-by-coverage                  value the product at WTP x coverage: covering half of what they need makes it worth half (needs --features)

COMPETITION
  --switching-cost N                 cost for someone who uses an alternative today to move to yours (adds to the price they face)
  --incumbent-share S                fraction (0-1) who use an alternative today (default 1 once --switching-cost is set)
  --incumbent-price N                what they stop paying for the alternative if they switch (lowers the price they face)

YOUR BUSINESS
  --cost N                           unit cost: shows expected profit
  --fixed-cost N                     fixed launch/operating cost: adds break-even units
  --market-size N                    number of potential customers: adds expected buyers and net profit
  --churn R                          monthly share of customers lost (0-1): turns on the lifetime model (LTV, payback)
  --horizon MONTHS                   months counted for the lifetime value (default 12; needs --churn)
  --discount R                       monthly discount rate for the lifetime value (default 0; needs --churn)
  --cac N                            acquisition cost per buyer: adds LTV/CAC and the payback period (needs --churn)

FOR ONE COMMAND
  --buyers N --total M   (check) real result at <price>: N bought out of M who were offered it
  --observed "P:BUYERS/TOTAL,..."    (learn) real results: at price P, BUYERS of TOTAL people bought
  --prior-sd S                       (learn) how unsure you are about your WTP assumption: standard deviation of its log (default 0.5)
  --visitors N                       (experiment) people who see one price each (default 2000)
  --strategies a,b                   (experiment) thompson, epsilon-greedy, ab-test (default: all three)
  --epsilon E  --test-share S        (experiment) random share of epsilon-greedy (0.1); share of visitors in the A/B test phase (0.25)

RUN AND OUTPUT
  --seed N                           seed (reproducible result)
  --runs N                           simulation runs: with N > 1 reports P10/P50/P90 (default: 1; sweep: 100)
  --agents N                         agents per simulated cohort (default: 30; more agents = steadier results, slower)
  --config FILE.json                 read options (and market segments) from a JSON file; flags override it
  --format table|json|csv            output format (default: table)

  --no-color                         plain text, no green (also: NO_COLOR=1; it is already plain when piped or with --format json/csv)

EXAMPLES
  abs 49
  abs 49 20
  abs 150 --wtp 100,300        # customers who would pay between $100 and $300
  abs 49 --cost 20             # with a $20 unit cost: shows expected profit
  abs 49 --features "Feature A,Feature B" --seed 42
  abs 49 --features "Feature A,Feature B" --must-have "Feature A" --feature-weights "Feature B=3"   # weigh the features
  abs sweep 20 100 --cost 20   # price curve and optimal price by revenue and by profit
  abs sweep 5 15 --wtp-file survey.csv --cost 3   # use real survey answers instead of an assumed range
  abs 49 --runs 200 --cost 20 --seed 1            # P10/P50/P90 across 200 simulated cohorts
  abs 49 --cost 20 --fixed-cost 5000 --market-size 1000   # break-even units and net profit
  abs sweep 20 100 --cost 20 --format csv > sweep.csv
  abs 49 --distribution lognormal --wtp 20,100    # right-skewed WTP: --wtp is the 5th-95th percentile
  abs sweep 4 18 --cost 3 --wtp-grid "6,12;5,15;4,18"   # which price survives a wrong WTP assumption?
  abs survey van-westendorp answers.csv         # classic price points from a Van Westendorp survey
  abs sweep 20 80 --wtp-file gg.csv --survey gabor-granger --cost 5   # simulate from a Gabor-Granger survey
  abs 29 --cost 6 --churn 0.05 --cac 80 --market-size 5000 --fixed-cost 20000   # subscription: LTV, payback, net profit over 12 months
  abs 49 --switching-cost 20 --incumbent-share 0.6   # 60% use an alternative and pay $20 to switch
  abs learn 30 100 --wtp 30,80 --observed "49:184/200,69:116/200" --cost 10   # what do real results say about demand and the best price?
  abs experiment 30 80 --wtp 30,80 --visitors 2000   # compare a bandit, epsilon-greedy and an A/B test at finding the best price
  abs impact 40 --features "Feature A,Feature B" --wtp 30,80   # rank every feature by the buyers it would add or remove
  abs sweep 20 100 --config market.json           # segments (price-sensitive, standard, premium) from a file`;

function fail(msg) {
  if (msg) console.error(process.stderr.isTTY || style.colorFor(process.stderr) ? style.red(msg) : msg);
  console.error(USAGE);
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
const args = style.consume(process.argv.slice(2));
const positional = [];
const opts = {};
const WITH_VALUE = new Set(['--features', '--seed', '--wtp', '--cost', '--step', '--runs', '--wtp-file', '--wtp-col', '--format', '--fixed-cost', '--market-size', '--agents', '--distribution', '--config', '--wtp-grid', '--buyers', '--total', '--survey', '--switching-cost', '--incumbent-share', '--incumbent-price', '--feature-weights', '--must-have', '--tolerance-pct', '--churn', '--horizon', '--discount', '--cac', '--observed', '--prior-sd', '--visitors', '--strategies', '--epsilon', '--test-share']);

for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (WITH_VALUE.has(a)) {
    const v = args[++i];
    if (v === undefined) fail(`Missing value for ${a}`);
    opts[a.slice(2)] = v;
  } else if (a === '--smooth') {
    opts.smooth = true;
  } else if (a === '--wtp-by-coverage') {
    opts['wtp-by-coverage'] = true;
  } else if (a === '-h' || a === '--help') {
    console.log(style.helpText(USAGE));
    process.exit(0);
  } else if (a.startsWith('--')) {
    fail(`Unknown option: ${a}`);
  } else {
    positional.push(a);
  }
}

// ---- --config: a JSON file with the same options; explicit flags win -----------------
let segments;
if (opts.config !== undefined) {
  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(opts.config, 'utf8'));
  } catch (e) {
    fail(`Cannot read config ${opts.config}: ${e.message}`);
  }
  if (cfg === null || typeof cfg !== 'object' || Array.isArray(cfg)) fail(`${opts.config}: the config must be a JSON object`);
  const KEYS = { features: 'features', wtp: 'wtp', cost: 'cost', fixedCost: 'fixed-cost', marketSize: 'market-size', seed: 'seed', runs: 'runs',
    step: 'step', format: 'format', distribution: 'distribution', smooth: 'smooth', wtpFile: 'wtp-file', wtpCol: 'wtp-col', agents: 'agents', buyers: 'buyers', total: 'total', survey: 'survey', switchingCost: 'switching-cost', incumbentShare: 'incumbent-share', incumbentPrice: 'incumbent-price', featureWeights: 'feature-weights', mustHave: 'must-have', tolerancePct: 'tolerance-pct', wtpByCoverage: 'wtp-by-coverage', churn: 'churn', horizon: 'horizon', discount: 'discount', cac: 'cac', observed: 'observed', priorSd: 'prior-sd', visitors: 'visitors', strategies: 'strategies', epsilon: 'epsilon', testShare: 'test-share' };
  for (const [k, v] of Object.entries(cfg)) {
    if (k === 'segments') { segments = v; continue; }
    if (k === 'wtpGrid') {
      if (!Array.isArray(v) || v.some(r => !Array.isArray(r))) fail(`${opts.config}: "wtpGrid" must be a list of [min, max] pairs`);
      if (opts['wtp-grid'] === undefined) opts['wtp-grid'] = v.map(r => r.join(',')).join(';');
      continue;
    }
    if (k.startsWith('_') || k === 'price' || k === 'tolerance' || k === 'sweep') continue; // keys starting with _ are notes
    if (!(k in KEYS)) fail(`${opts.config}: unknown key "${k}". Allowed: price, tolerance, sweep, segments, wtpGrid, ${Object.keys(KEYS).join(', ')}`);
    const flag = KEYS[k];
    if (k === 'observed' && Array.isArray(v) && v.every(o => o && typeof o === 'object')) {
      if (opts[flag] === undefined) opts[flag] = v.map(o => `${o.price}:${o.buyers}/${o.total}`).join(',');
      continue;
    }
    if (k === 'featureWeights' && v !== null && typeof v === 'object' && !Array.isArray(v)) {
      if (opts[flag] === undefined) opts[flag] = Object.entries(v).map(([n, w]) => `${n}=${w}`).join(',');
      continue;
    }
    if (opts[flag] === undefined) opts[flag] = Array.isArray(v) ? v.join(',') : flag === 'smooth' ? (v === true ? true : undefined) : String(v);
  }
  if (positional.length === 0) {
    if (cfg.sweep) {
      if (cfg.sweep.min === undefined || cfg.sweep.max === undefined) fail(`${opts.config}: "sweep" needs min and max`);
      positional.push('sweep', String(cfg.sweep.min), String(cfg.sweep.max));
      if (cfg.sweep.step !== undefined && opts.step === undefined) opts.step = String(cfg.sweep.step);
    } else if (cfg.price !== undefined) {
      positional.push(String(cfg.price));
    }
  }
  // The configured tolerance applies whenever the command line gives none (even if it overrides the price)
  if (positional.length === 1 && positional[0] !== 'sweep' && cfg.tolerance !== undefined) positional.push(String(cfg.tolerance));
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
const switchingCost = opts['switching-cost'] !== undefined ? num(opts['switching-cost'], '--switching-cost', { exclusive: false }) : undefined;
const incumbentShare = opts['incumbent-share'] !== undefined ? num(opts['incumbent-share'], '--incumbent-share', { exclusive: false }) : undefined;
const incumbentPrice = opts['incumbent-price'] !== undefined ? num(opts['incumbent-price'], '--incumbent-price', { exclusive: false }) : undefined;
let featureWeights;
if (opts['feature-weights'] !== undefined) {
  featureWeights = {};
  for (const pair of String(opts['feature-weights']).split(',').map(x => x.trim()).filter(Boolean)) {
    const i = pair.lastIndexOf('=');
    const w = i === -1 ? NaN : Number(pair.slice(i + 1));
    if (i < 1 || !Number.isFinite(w)) fail(`--feature-weights: "${pair}" is not NAME=WEIGHT (e.g. "Feature A=3,Feature B=1")`);
    featureWeights[pair.slice(0, i).trim()] = w;
  }
  if (Object.keys(featureWeights).length === 0) fail('--feature-weights needs at least one NAME=WEIGHT');
}
let mustHave;
if (opts['must-have'] !== undefined) {
  mustHave = String(opts['must-have']).split(',').map(x => x.trim()).filter(Boolean);
  if (mustHave.length === 0) fail('--must-have needs at least one feature');
}
const tolerancePct = opts['tolerance-pct'] !== undefined ? num(opts['tolerance-pct'], '--tolerance-pct') : undefined;
const coverageScalesWtp = opts['wtp-by-coverage'] ? true : undefined;
if (coverageScalesWtp && !features) fail('--wtp-by-coverage needs --features: without declared features there is no coverage to scale by');
if ((featureWeights || mustHave) && !features) fail('--feature-weights and --must-have need --features: without declared features they are not evaluated');
const churn = opts.churn !== undefined ? num(opts.churn, '--churn', { exclusive: false }) : undefined;
if (churn !== undefined && churn > 1) fail('--churn must be between 0 and 1 (monthly share of customers lost, e.g. 0.05 for 5%)');
const horizon = opts.horizon !== undefined ? num(opts.horizon, '--horizon', { integer: true }) : undefined;
if (horizon !== undefined && horizon > 600) fail('--horizon must be at most 600 months');
const discount = opts.discount !== undefined ? num(opts.discount, '--discount', { exclusive: false }) : undefined;
const cac = opts.cac !== undefined ? num(opts.cac, '--cac', { exclusive: false }) : undefined;
if (churn === undefined && (horizon !== undefined || discount !== undefined || cac !== undefined)) fail('--horizon, --discount and --cac need --churn: the lifetime model starts from the monthly churn rate');
const marketOpts = { switchingCost, incumbentShare, incumbentPrice, featureWeights, mustHave, tolerancePct, coverageScalesWtp, churn, horizon, discount, cac };
const hasSwitching = switchingCost !== undefined || incumbentShare !== undefined || incumbentPrice !== undefined;
const MAX_AGENTS = 1000000;
const numAgents = opts.agents !== undefined ? num(opts.agents, '--agents', { integer: true }) : 30;
if (numAgents > MAX_AGENTS) fail(`--agents must be at most ${MAX_AGENTS}`);
const marketSize = opts['market-size'] !== undefined ? num(opts['market-size'], '--market-size', { integer: true }) : undefined;
const hasNet = marketSize !== undefined && (unitCost !== undefined || fixedCost !== undefined);
const lifeLines = lt => {
  const lines = [`Lifetime (churn ${Math.round(lt.churn * 1000) / 10}% a month, ${lt.horizon} months${lt.discount ? `, discount ${Math.round(lt.discount * 1000) / 10}% a month` : ''}): ${money(lt.ltv)} per buyer, ${lt.expectedMonths} months on average`];
  if (lt.cac !== undefined) lines.push(`  CAC ${money(lt.cac)}: ` + (lt.ltvToCac === null ? 'free acquisition' : `LTV/CAC ${lt.ltvToCac.toFixed(1)}`) + (lt.paybackMonths === null ? ', never pays back within the horizon' : lt.paybackMonths === 0 ? '' : `, pays back in ${lt.paybackMonths} month${lt.paybackMonths === 1 ? '' : 's'}`) + (lt.ltvToCac !== null && lt.ltvToCac < 1 ? '  ⚠ each buyer costs more than they return' : ''));
  return lines;
};
// Observed WTP data (calibration)
const SURVEY_TYPES = { 'gabor-granger': 'gabor-granger', gg: 'gabor-granger', 'van-westendorp': 'van-westendorp', vw: 'van-westendorp' };
const surveyType = opts.survey === undefined ? undefined : SURVEY_TYPES[String(opts.survey).toLowerCase()];
if (opts.survey !== undefined && !surveyType) fail('--survey must be gabor-granger or van-westendorp');
let wtpSamples;
let wtpInfo;
let surveyResult;
if (opts['wtp-file'] !== undefined) {
  if (wtpRange) fail('Use either --wtp (assumed range) or --wtp-file (observed data), not both');
  let text;
  try {
    text = fs.readFileSync(opts['wtp-file'], 'utf8');
  } catch (e) {
    fail(`Cannot read ${opts['wtp-file']}: ${e.message}`);
  }
  try {
    if (surveyType) {
      if (opts['wtp-col'] !== undefined) fail('--wtp-col does not apply to --survey: the columns are the survey questions');
      surveyResult = surveyType === 'gabor-granger' ? parseGaborGranger(text) : parseVanWestendorp(text);
      wtpSamples = surveyResult.values;
      wtpInfo = { ...summarizeWtp(wtpSamples), skipped: surveyResult.skipped, inconsistent: surveyResult.inconsistent, survey: surveyType };
      if (surveyType === 'van-westendorp') wtpInfo.priceRange = surveyResult.range;
    } else {
      const parsed = parseWtpCsv(text, { column: opts['wtp-col'] });
      wtpSamples = parsed.values;
      wtpInfo = { ...summarizeWtp(wtpSamples), skipped: parsed.skipped, column: parsed.column };
    }
  } catch (e) {
    fail(`${opts['wtp-file']}: ${e.message}`);
  }
} else if (opts['wtp-col'] !== undefined || opts.smooth || opts.survey !== undefined) {
  fail('--wtp-col, --smooth and --survey require --wtp-file');
}
const wtpSmoothing = Boolean(opts.smooth);

function printWtpInfo() {
  if (!wtpInfo) return;
  const what = wtpInfo.survey ? `${wtpInfo.survey === 'gabor-granger' ? 'Gabor-Granger' : 'Van Westendorp'} survey` : `column "${wtpInfo.column}"`;
  note(`WTP data: ${opts['wtp-file']} · ${what} · n=${wtpInfo.n} · median ${money(wtpInfo.median)} · 10th–90th percentile ${money(wtpInfo.p10)}–${money(wtpInfo.p90)}` + (wtpSmoothing ? ' · smoothed' : ''));
  if (wtpInfo.skipped) note(`ℹ ${wtpInfo.skipped} row(s) skipped (${wtpInfo.survey ? 'incomplete or unreadable answers' : 'not a positive number'}).`);
  if (wtpInfo.inconsistent) note(`ℹ ${wtpInfo.inconsistent} respondent(s) ${wtpInfo.survey === 'van-westendorp' ? 'excluded: answers not in order (too cheap <= cheap <= expensive <= too expensive)' : 'answered no to a price and yes to a higher one (counted at their highest yes)'}.`);
  if (wtpInfo.n < 20) note(`⚠ Only ${wtpInfo.n} responses: the demand curve will be coarse. Collect more data or try --smooth.`);
}

let seed;
if (opts.seed !== undefined) {
  seed = Number(opts.seed);
  if (!Number.isInteger(seed)) fail('--seed must be an integer');
}
const format = opts.format === undefined ? 'table' : opts.format;
if (format !== 'table') style.setPlain(true); // json and csv are for machines: never color
if (!['table', 'json', 'csv'].includes(format)) fail('--format must be table, json or csv');
const machine = format !== 'table';
// In json/csv modes stdout carries only data; notes and warnings go to stderr
const note = msg => (machine ? console.error(msg) : console.log(msg));
const csvCell = v => (v === undefined ? '' : /[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
let wtpDistribution = opts.distribution;
if (wtpDistribution === undefined && segments !== undefined) wtpDistribution = 'segmented';
if (wtpDistribution !== undefined && !['uniform', 'lognormal', 'segmented'].includes(wtpDistribution)) fail('--distribution must be uniform, lognormal or segmented');
if (wtpDistribution === 'segmented' && segments === undefined) fail('--distribution segmented needs a "segments" array in --config');
if (wtpDistribution === 'segmented' && wtpRange) fail('--wtp cannot be combined with segments: give each segment its own wtpRange in the config');
if (segments !== undefined && wtpDistribution !== 'segmented') fail('"segments" in the config needs --distribution segmented (or omit --distribution)');
const persona = wtpRange ? { wtpRange } : {};
const switchingLine = price => {
  const share = incumbentShare ?? 1, cost = switchingCost ?? 0, saves = incumbentPrice ?? 0;
  const eff = Math.max(0, price + cost - saves);
  return `Alternative: ${Math.round(share * 100)}% of customers use one today; switching costs ${money(cost)}` + (saves ? ` and they stop paying ${money(saves)}` : '') + ` → they face an effective price of ${money(eff)} (the rest face ${money(price)})`;
};
const switchingNote = () => {
  const share = incumbentShare ?? 1, cost = switchingCost ?? 0, saves = incumbentPrice ?? 0, net = cost - saves;
  return `Alternative: ${Math.round(share * 100)}% of customers use one today; switching costs ${money(cost)}` + (saves ? ` and they stop paying ${money(saves)}` : '') + ` → they face the price ${net >= 0 ? 'plus' : 'minus'} ${money(Math.abs(net))}`;
};
const wtpLabel = () => {
  if (wtpInfo) return 'observed WTP';
  if (wtpDistribution === 'segmented') return `segmented WTP (${segments.length} segments)`;
  const w = wtpRange || [30, 80];
  return wtpDistribution === 'lognormal' ? `lognormal WTP P5–P95 $${w[0]}–$${w[1]}` : `WTP $${w[0]}–$${w[1]}`;
};
const segmentLine = g => `  ${String(g.name).padEnd(18)} ${(Math.round(g.share * 1000) / 10 + '%').padStart(6)} of market · ${g.pmfScore.toFixed(1)}% buy`;

// ---- Subcommand: sweep -------------------------------------------------------
const breakEvenLine = (units, margin) => units === null
  ? 'Break-even: never (the price does not cover the unit cost)'
  : `Break-even: ${int(units)} units (unit margin ${money(margin)}, fixed cost ${money(fixedCost)})`;
const band = (b, f) => `P10 ${f(b.p10)} · P50 ${f(b.p50)} · P90 ${f(b.p90)}`;
const pct = x => x.toFixed(1) + '%';

// ---- Sensitivity output (--wtp-grid) ---------------------------------------------------
function printSensitivity(sens, { minPrice, maxPrice, runs }) {
  const isProfit = sens.metric === 'expectedProfit';
  const what = isProfit ? 'profit' : 'revenue';
  const rows = sens.table;
  const worstPrice = sens.robust.maximin.price, regretPrice = sens.robust.minRegret.price;
  const notes = [];
  if (sens.optimaRange.min === sens.prices[0] || sens.optimaRange.max === sens.prices[sens.prices.length - 1]) {
    notes.push('⚠ An optimum is at an end of the evaluated range: widen it to confirm there is no better price outside.');
  }
  if (format === 'json') {
    console.log(JSON.stringify({ ...sens, notes }, null, 2));
    notes.forEach(n => console.error(n));
    return;
  }
  if (format === 'csv') {
    const cols = ['price'].concat(sens.scenarios.map(sc => `${what}_${sc.name}`), ['worst_case', 'max_regret', 'best_worst_case', 'least_regret']);
    console.log(cols.map(csvCell).join(','));
    for (const r of rows) console.log([r.price].concat(r.values, [r.worst, r.maxRegret, r.price === worstPrice, r.price === regretPrice]).map(csvCell).join(','));
    notes.forEach(n => console.error(n));
    return;
  }
  console.log(`Price sensitivity $${minPrice}–$${maxPrice} · ${sens.prices.length} prices · ${runs} runs × ${sens.numAgents} agents · ${sens.scenarios.length} WTP scenarios` +
    (unitCost !== undefined ? ` · cost ${money(unitCost)}` : ''));
  console.log('');
  if (sens.scenarios.length <= 6) {
    const W = Math.max(10, ...sens.scenarios.map(sc => sc.name.length)) + 2;
    console.log('   Price ' + sens.scenarios.map(sc => sc.name.padStart(W)).join('') + '     Worst  Max regret');
    for (const r of rows) {
      const mark = [r.price === worstPrice ? '◀ best worst case' : '', r.price === regretPrice ? '◀ least regret' : ''].filter(Boolean).join('  ');
      console.log(`  ${('$' + r.price).padStart(6)} ` + r.values.map(v => money(v).padStart(W)).join('') + `${money(r.worst).padStart(10)}${money(r.maxRegret).padStart(12)}  ${mark}`.trimEnd());
    }
    console.log('');
  }
  console.log(`Best ${what} price in each scenario (per potential customer):`);
  const nameW = Math.max(...sens.scenarios.map(x => x.name.length));
  for (const sc of sens.scenarios) {
    console.log(`  ${sc.name.padEnd(nameW)}  $${sc.bestPrice}  (${money(sc.bestValue)})` +
      (sc.plateau.min !== null && sc.plateau.min !== sc.plateau.max ? ` · near-optimal $${sc.plateau.min}–$${sc.plateau.max}` : ''));
  }
  console.log('');
  console.log('Price that holds up if your WTP assumption is wrong:');
  console.log(`  Best worst case: $${worstPrice} (${what} is at least ${money(sens.robust.maximin.worst)} in every scenario)`);
  console.log(`  Least regret:    $${regretPrice} (never more than ${money(sens.robust.minRegret.maxRegret)} below the best price of any scenario)`);
  const spread = sens.optimaRange;
  console.log(spread.min === spread.max
    ? `The best price is $${spread.min} in every scenario: your WTP range does not change the answer.`
    : `The best price moves from $${spread.min} to $${spread.max} depending on the WTP range: the assumption matters, so check it against real customers.`);
  notes.forEach(n => console.log(n));
}

// ---- Observed-vs-simulated output (check) ------------------------------------------------
function printImpact(r) {
  const notes = ['Each feature is changed alone, on the same simulated customers; the effects of several changes do not simply add up.'];
  if (r.features.every(f => !f.significant)) notes.push('No feature stands out from the noise: raise --runs or --agents, or the features do not matter to these customers.');
  if (format === 'json') {
    console.log(JSON.stringify({ ...r, wtp: wtpInfo, notes }, null, 2));
    notes.forEach(n => console.error(n));
    return;
  }
  if (format === 'csv') {
    console.log(['feature', 'action', 'pmf_score', 'delta_pts', 'delta_lo', 'delta_hi', 'significant', 'revenue_delta'].join(','));
    for (const f of r.features) console.log([f.feature, f.action, f.pmfScore, f.delta, f.low, f.high, f.significant, f.revenueDelta].map(csvCell).join(','));
    notes.forEach(n => console.error(n));
    return;
  }
  const sg = (x, d = 1) => (x > 0 ? '+' : x < 0 ? '-' : '') + Math.abs(x).toFixed(d);
  console.log(`Feature impact at $${r.price} (${r.runs} runs of ${int(r.numAgents)} agents on the same customers)`);
  console.log(`Baseline: ${r.baseline.featuresOffered.length ? r.baseline.featuresOffered.join(', ') : 'no features'} → PMF ${pct(r.baseline.pmfScore)}`);
  const w = Math.max(7, ...r.features.map(f => f.feature.length));
  console.log(`  ${'Feature'.padEnd(w)}  ${'Change'.padEnd(6)}  ${'Buyers (pts)'.padStart(12)}  ${'95% interval'.padEnd(17)}  Revenue/customer`);
  for (const f of r.features) {
    console.log(`  ${f.feature.padEnd(w)}  ${(f.action === 'add' ? 'add' : 'remove').padEnd(6)}  ${sg(f.delta).padStart(12)}  ${`${sg(f.low)} to ${sg(f.high)}`.padEnd(17)}  ${(f.revenueDelta < 0 ? '-' : f.revenueDelta > 0 ? '+' : '') + money(Math.abs(f.revenueDelta))}${f.significant ? '' : '  ≈ 0'}`);
  }
  const best = r.features.find(f => f.action === 'add' && f.significant && f.delta > 0);
  if (best) console.log(`Biggest gain: add ${best.feature} (${sg(best.delta)} points of buyers, PMF ${pct(best.pmfScore)}).`);
  else console.log('No missing feature adds buyers with confidence.');
  notes.forEach(n => console.log(n));
}

function printLearn(r) {
  const notes = [];
  const sc = r.posterior.scale;
  if (r.observations.length === 1) notes.push('With a single price the shape of the WTP distribution cannot be tested: add results at other prices.');
  if (r.edge) notes.push('⚠ The data push the WTP scale to the edge of what is explored (x0.1 to x10): your assumption is far from what happened. Revisit --wtp.');
  const bad = r.fit.filter(f => f.misfit);
  if (bad.length) notes.push(`⚠ The shape of the assumed WTP distribution does not fit ${bad.map(f => '$' + f.price).join(', ')}: a single scale cannot fix it. Revisit --wtp / --distribution, or the observations.`);
  if (r.observations.reduce((a, o) => a + o.total, 0) < 100) notes.push('⚠ Fewer than 100 people in total: the posterior is mostly your prior.');
  if (format === 'json') { console.log(JSON.stringify({ ...r, wtp: wtpInfo, notes }, null, 2)); notes.forEach(n => console.error(n)); return; }
  if (format === 'csv') {
    if (r.predictions) {
      console.log(['price', 'pmf_mean', 'pmf_low', 'pmf_high', `${r.metric}_mean`, `${r.metric}_low`, `${r.metric}_high`, 'prob_best'].join(','));
      for (const p of r.predictions) console.log([p.price, p.pmfScore.mean, p.pmfScore.low, p.pmfScore.high, p.expected.mean, p.expected.low, p.expected.high, p.probBest].map(csvCell).join(','));
    } else {
      console.log(['price', 'buyers', 'total', 'observed', 'predicted_mean', 'predicted_low', 'predicted_high', 'p_value', 'misfit'].join(','));
      for (const f of r.fit) console.log([f.price, f.buyers, f.total, f.observed, f.predicted.mean, f.predicted.low, f.predicted.high, f.pValue, f.misfit].map(csvCell).join(','));
    }
    notes.forEach(n => console.error(n));
    return;
  }
  const x = v => '×' + (v >= 10 ? v.toFixed(1) : v.toFixed(2));
  console.log(`Learning the WTP scale from ${r.observations.length} observation${r.observations.length === 1 ? '' : 's'}: ${r.observations.map(o => `$${o.price}: ${o.buyers}/${o.total}`).join(' · ')}`);
  console.log(`Prior:     WTP ${x(1)} (95% range ${x(r.prior.scaleLow)}–${x(r.prior.scaleHigh)}; --prior-sd ${r.prior.logSd})`);
  console.log(`Posterior: WTP ${x(sc.median)} (95% credible interval ${x(sc.low)}–${x(sc.high)})`);
  const wr = r.posterior.wtpRange;
  if (wr) console.log(`  your WTP range $${wr.assumed[0]}–$${wr.assumed[1]} becomes about $${wr.median[0]}–$${wr.median[1]} (95%: $${wr.low[0]}–$${wr.low[1]} to $${wr.high[0]}–$${wr.high[1]})`);
  console.log('Fit (what the model, after learning, says about each real result):');
  for (const f of r.fit) console.log(`  $${f.price}: observed ${pct(f.observed)} · model ${pct(f.predicted.mean)} (95% ${pct(f.predicted.low)}–${pct(f.predicted.high)})  ${f.misfit ? '✘ does not fit' : '✔ consistent'}`);
  if (r.predictions) {
    const unit = r.metric;
    console.log(`Prediction (${unit} per potential customer, 95% credible interval):`);
    console.log(`  ${'Price'.padStart(8)}  ${'Buyers'.padStart(7)}  ${'95% interval'.padEnd(13)}  ${(unit[0].toUpperCase() + unit.slice(1)).padStart(9)}  ${'95% interval'.padEnd(21)}  P(best)`);
    for (const p of r.predictions) {
      console.log(`  ${money(p.price).padStart(8)}  ${pct(p.pmfScore.mean).padStart(7)}  ${(p.pmfScore.low.toFixed(0) + '–' + p.pmfScore.high.toFixed(0) + '%').padEnd(13)}  ${money(p.expected.mean).padStart(9)}  ${(money(p.expected.low) + ' – ' + money(p.expected.high)).padEnd(21)}  ${(Math.round(p.probBest * 100) + '%').padStart(5)}${p.price === r.best.price ? ' ◀' : ''}`);
    }
    console.log(`Best tested price by expected ${unit}: ${money(r.best.price)} (it is the best one in ${Math.round(r.best.probBest * 100)}% of the posterior). Only the tested prices are known.`);
  } else {
    console.log('Add a price range to predict other prices: abs learn MIN MAX --observed "..."');
  }
  notes.forEach(n => console.log(n));
  console.log('This learns one number (how far WTP is from your assumption) and keeps the rest of your market as written.');
}

function printExperiment(r) {
  const notes = ['This measures how costly and slow it is to find the price by testing, in the market you assumed: the real market may be easier or harder.'];
  const nearPrices = r.truth.prices.filter(p => p.nearBest).map(p => '$' + p.price);
  if (r.strategies.every(x => x.found < 0.9)) notes.push('⚠ No strategy finds a near-best price with 90% confidence in this many visitors: the best prices are too close to tell apart, or you need more visitors.');
  if (format === 'json') { console.log(JSON.stringify({ ...r, wtp: wtpInfo, notes }, null, 2)); notes.forEach(n => console.error(n)); return; }
  if (format === 'csv') {
    console.log(['strategy', 'value_per_visitor', 'pct_of_best', 'lost_per_visitor', 'share_at_near_best', 'found_by_the_end', 'visitors_for_90'].join(','));
    for (const x of r.strategies) console.log([x.name, x.value, x.pctOfBest, x.lostPerVisitor, x.shareAtNearBest, x.found, x.visitorsFor90 ?? ''].map(csvCell).join(','));
    notes.forEach(n => console.error(n));
    return;
  }
  const P = x => Math.round(x * 100) + '%';
  console.log(`Price experiment: ${int(r.visitors)} visitors see one price each, ${r.prices.length} candidate prices (${money(Math.min(...r.prices))}–${money(Math.max(...r.prices))}), ${r.runs} simulated experiments`);
  console.log(`Truth (${int(r.trueAgents)} simulated customers): best price $${r.truth.best.price} → ${money(r.truth.best.value)} ${r.metric} per visitor. Within 2% of the best: ${nearPrices.join(', ')}.`);
  console.log('  ' + r.truth.prices.map(p => `$${p.price}: ${money(p.value)}${p.price === r.truth.best.price ? ' ◀' : ''}`).join(' · '));
  const w = Math.max(8, ...r.strategies.map(x => x.name.length));
  console.log(`  ${'Strategy'.padEnd(w)}  ${('Value/visitor').padStart(13)}  ${'Of the best'.padStart(11)}  ${'Lost/visitor'.padStart(12)}  ${'At a near-best price'.padStart(20)}  Found it by the end`);
  for (const x of r.strategies) {
    console.log(`  ${x.name.padEnd(w)}  ${money(x.value).padStart(13)}  ${(x.pctOfBest.toFixed(1) + '%').padStart(11)}  ${money(x.lostPerVisitor).padStart(12)}  ${P(x.shareAtNearBest).padStart(20)}  ${P(x.found)}`);
  }
  const cps = r.checkpoints.length > 9 ? r.checkpoints.filter((_, i) => i % Math.ceil(r.checkpoints.length / 9) === 0 || i === r.checkpoints.length - 1) : r.checkpoints;
  console.log('Chance of recommending a near-best price after N visitors:');
  console.log(`  ${'visitors'.padEnd(w)}  ` + cps.map(c => int(c).padStart(6)).join(''));
  for (const x of r.strategies) console.log(`  ${x.name.padEnd(w)}  ` + cps.map(c => P(x.curve.find(k => k.visitors === c).found).padStart(6)).join(''));
  console.log('Visitors needed for 90% confidence: ' + r.strategies.map(x => `${x.name} ${x.visitorsFor90 === null ? 'not reached' : int(x.visitorsFor90)}`).join(' · '));
  const top = [...r.strategies].sort((a, b) => b.value - a.value)[0];
  console.log(`Cost of experimenting: ${top.name} loses ${money(top.lostPerVisitor)} per visitor (${(100 - top.pctOfBest).toFixed(1)}%) against always charging the best price.`);
  notes.forEach(n => console.log(n));
}

function printCheck(c) {
  const { simulated: sim, observed: obs, calibration: cal } = c;
  const { rates, ...simOut } = sim;
  const notes = [];
  if (obs.total < 30) notes.push('⚠ With fewer than 30 people the observed rate is very uncertain: treat the verdict as a hint.');
  if (format === 'json') {
    console.log(JSON.stringify({ ...c, simulated: simOut, wtp: wtpInfo, notes }, null, 2));
    notes.forEach(n => console.error(n));
    return;
  }
  if (format === 'csv') {
    const cols = ['price', 'buyers', 'total', 'observed_rate', 'observed_ci_lo', 'observed_ci_hi', 'sim_mean', 'sim_p10', 'sim_p50', 'sim_p90', 'percentile', 'p_value', 'verdict', 'direction', 'wtp_scale', 'wtp_scale_lo', 'wtp_scale_hi'];
    console.log(cols.join(','));
    console.log([c.price, obs.buyers, obs.total, obs.rate, obs.ci.lo, obs.ci.hi, sim.mean, sim.p10, sim.p50, sim.p90, c.percentile, c.pValue, c.verdict, c.direction ?? '', cal.scale ?? '', cal.scaleRange.lo, cal.scaleRange.hi].map(csvCell).join(','));
    notes.forEach(n => console.error(n));
    return;
  }
  const P = x => pct(x * 100);
  console.log(`Check at $${c.price}: ${obs.buyers} of ${obs.total} bought (${P(obs.rate)}, 95% interval ${P(obs.ci.lo)}–${P(obs.ci.hi)})`);
  console.log(`Simulated: ${P(sim.mean)} on average; ${sim.runs} cohorts of ${sim.numAgents} people range ${P(sim.p10)}–${P(sim.p90)} (P10–P90) · ${wtpLabel()}`);
  console.log('');
  if (c.verdict === 'consistent') {
    console.log(`✔ Consistent: your real conversion falls inside what the simulation produces (percentile ${c.percentile}).`);
    console.log('  This does not prove the model is right, only that your WTP assumption does not contradict what you saw.');
  } else {
    const word = c.direction === 'lower' ? 'below' : 'above';
    console.log(`${c.verdict === 'mismatch' ? '✘ Mismatch' : '≈ Borderline'}: your real conversion is ${word} almost every simulated cohort (percentile ${c.percentile}, p ${c.pValue < 0.01 ? '< 0.01' : '= ' + c.pValue.toFixed(2)}).`);
    if (cal.bound) {
      console.log(`  No WTP scale reproduces ${P(obs.rate)}: at ${obs.rate === 0 ? '0%' : '100%'} the data only gives a ${cal.bound === 'lower' ? 'ceiling' : 'floor'} (the interval edge needs ${cal.scaleRange.lo.toFixed(2)}–${cal.scaleRange.hi.toFixed(2)}× your WTP).`);
    } else {
      console.log(`  To reproduce it, the willingness to pay would have to be about ${cal.scale.toFixed(2)}× your assumption (plausible ${cal.scaleRange.lo.toFixed(2)}–${cal.scaleRange.hi.toFixed(2)}×).`);
      if (cal.wtpRange) console.log(`  For example --wtp ${cal.wtpRange[0]},${cal.wtpRange[1]} instead of ${cal.assumedWtpRange[0]},${cal.assumedWtpRange[1]}.`);
    }
    console.log('  It can also be the audience (not all were real prospects), trust or timing, or features.');
  }
  console.log('');
  console.log('What to verify with real people: the WTP range (how much they would pay) and who actually saw the offer.');
  notes.forEach(n => console.log(n));
}

// ---- Survey output (survey) -----------------------------------------------------------
function printSurvey(type, res) {
  const notes = [];
  if (res.skipped) notes.push(`ℹ ${res.skipped} row(s) skipped (incomplete or unreadable answers).`);
  if (res.inconsistent) notes.push(type === 'van-westendorp'
    ? `ℹ ${res.inconsistent} respondent(s) excluded: answers not in order (too cheap <= cheap <= expensive <= too expensive).`
    : `ℹ ${res.inconsistent} respondent(s) answered no to a price and yes to a higher one (counted at their highest yes).`);
  if (res.n < 30) notes.push(`⚠ Only ${res.n} respondents: treat the result as a hint (a survey of 100+ is much steadier).`);
  const P = v => (v === null ? 'not found' : money(v));

  if (type === 'van-westendorp') {
    const pts = res.points;
    if (format === 'json') { const { values, ...rest } = res; console.log(JSON.stringify({ ...rest, notes }, null, 2)); notes.forEach(n => console.error(n)); return; }
    if (format === 'csv') {
      console.log('respondents,pmc,opp,ipp,pme');
      console.log([res.n, pts.pmc, pts.opp, pts.ipp, pts.pme].map(csvCell).join(','));
      notes.forEach(n => console.error(n));
      return;
    }
    console.log(`Van Westendorp survey · ${res.n} respondents`);
    console.log('');
    console.log(`  Point of marginal cheapness (PMC):      ${P(pts.pmc)}   below this many see quality doubts`);
    console.log(`  Optimal price point (OPP):              ${P(pts.opp)}   fewest people reject the price`);
    console.log(`  Indifference price point (IPP):         ${P(pts.ipp)}   as many call it cheap as expensive`);
    console.log(`  Point of marginal expensiveness (PME):  ${P(pts.pme)}   above this it is too expensive for most`);
    console.log('');
    console.log(res.range.min !== null && res.range.max !== null
      ? `Range of acceptable prices: ${money(res.range.min)}–${money(res.range.max)}`
      : 'Range of acceptable prices: not found (the curves do not cross: check the answers)');
    console.log('This is where people object least, not what maximises profit: to see revenue and profit, simulate it:');
    console.log('  abs sweep MIN MAX --wtp-file FILE --survey van-westendorp --cost N');
    notes.forEach(n => console.log(n));
    return;
  }

  const hasCost = unitCost !== undefined;
  const rows = res.demand.map(d => ({ price: d.price, share: d.share, revenue: d.price * d.share, profit: hasCost ? (d.price - unitCost) * d.share : undefined }));
  const key = hasCost ? 'profit' : 'revenue';
  const best = rows.reduce((b, r) => (r[key] > b[key] ? r : b), rows[0]);
  if (format === 'json') { const { values, ...rest } = res; console.log(JSON.stringify({ ...rest, rows, best: { price: best.price, metric: key }, notes }, null, 2)); notes.forEach(n => console.error(n)); return; }
  if (format === 'csv') {
    console.log(['price', 'would_buy', 'revenue'].concat(hasCost ? ['profit'] : [], ['best']).join(','));
    for (const r of rows) console.log([r.price, r.share, r.revenue].concat(hasCost ? [r.profit] : [], [r.price === best.price]).map(csvCell).join(','));
    notes.forEach(n => console.error(n));
    return;
  }
  console.log(`Gabor-Granger survey · ${res.n} respondents · ${res.levels.length} price levels` + (hasCost ? ` · cost ${money(unitCost)}` : ''));
  console.log('');
  console.log('   Price  Would buy   Revenue' + (hasCost ? '    Profit' : ''));
  for (const r of rows) {
    console.log(`  ${money(r.price).padStart(6)}  ${pct(r.share * 100).padStart(8)}  ${money(r.revenue).padStart(8)}` + (hasCost ? money(r.profit).padStart(10) : '') + (r.price === best.price ? `   ◀ max ${key}` : ''));
  }
  console.log('');
  console.log(`Best tested price by ${key}: ${money(best.price)}. Only the tested prices are known; to try prices in between: abs sweep MIN MAX --wtp-file FILE --survey gabor-granger`);
  notes.forEach(n => console.log(n));
}

// Everything runs inside main() and returns normally (no process.exit) so stdout is flushed
// even when piped; process.exit() could truncate large json/csv output.
function main() {
  // ---- Subcommand: survey (read a pricing survey on its own) ------------------------------
  if (positional[0] === 'survey') {
    if (positional.length !== 3) fail('survey needs a type and a file (e.g. abs survey van-westendorp answers.csv)');
    const type = SURVEY_TYPES[positional[1].toLowerCase()];
    if (!type) fail('survey type must be gabor-granger or van-westendorp');
    let res;
    try {
      const text = fs.readFileSync(positional[2], 'utf8');
      res = type === 'gabor-granger' ? parseGaborGranger(text) : parseVanWestendorp(text);
    } catch (e) {
      fail(`${positional[2]}: ${e.message}`);
    }
    printSurvey(type, res);
    return;
  }

  // ---- Subcommand: check (does the simulation agree with what really happened?) ----
  if (positional[0] === 'check') {
    if (positional.length !== 2) fail('check needs <price>, --buyers N and --total M (e.g. abs check 49 --buyers 31 --total 200)');
    const checkPrice = num(positional[1], '<price>');
    if (opts.buyers === undefined || opts.total === undefined) fail('check needs --buyers N (people who bought) and --total M (people who were offered the price)');
    if (opts.agents !== undefined) fail('--agents does not apply to check: the simulated cohorts have the same size as --total');
    const total = num(opts.total, '--total', { integer: true });
    const buyers = num(opts.buyers, '--buyers', { integer: true, min: 0 });
    const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : undefined;
    let chk;
    try {
      chk = checkObserved({ price: checkPrice, buyers, total, runs, seed, persona, featuresOffered: features, wtpSamples, wtpSmoothing, wtpDistribution, segments, ...marketOpts });
    } catch (e) {
      fail(e.message);
    }
    printCheck(chk);
    return;
  }

  // ---- Subcommand: impact (which feature moves the most buyers?) ----
  if (positional[0] === 'impact') {
    if (positional.length !== 2) fail('impact needs <price> (e.g. abs impact 40 --features "Feature A,Feature B")');
    const impactPrice = num(positional[1], '<price>');
    if (!features) fail('impact needs --features: the features you offer today (it ranks what adding or removing each would do)');
    const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : undefined;
    let imp;
    try {
      imp = featureImpact({ price: impactPrice, runs, numAgents: opts.agents !== undefined ? numAgents : undefined, seed, persona, featuresOffered: features, wtpSamples, wtpSmoothing, wtpDistribution, segments, ...marketOpts });
    } catch (e) {
      fail(e.message);
    }
    printImpact(imp);
    return;
  }

  // ---- Subcommand: experiment (how long does it take to find the price by testing it?) ----
  if (positional[0] === 'experiment') {
    if (positional.length !== 3) fail('experiment needs <min> and <max> (e.g. abs experiment 30 80 --visitors 2000)');
    const lo = num(positional[1], '<min>'), hi = num(positional[2], '<max>');
    if (hi <= lo) fail('<max> must be greater than <min>');
    const st = opts.step !== undefined ? num(opts.step, '--step') : (hi - lo) / 5;
    const count = Math.floor((hi - lo) / st + 1e-9) + 1;
    if (count < 2 || count > 50) fail(`experiment needs between 2 and 50 candidate prices (got ${count}): adjust --step`);
    const prices = Array.from({ length: count }, (_, i) => Number((lo + i * st).toFixed(6)));
    const visitors = opts.visitors !== undefined ? num(opts.visitors, '--visitors', { integer: true }) : undefined;
    const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : undefined;
    const strategies = opts.strategies !== undefined ? String(opts.strategies).split(',').map(x => x.trim()).filter(Boolean) : undefined;
    const epsilon = opts.epsilon !== undefined ? num(opts.epsilon, '--epsilon', { exclusive: false }) : undefined;
    const testShare = opts['test-share'] !== undefined ? num(opts['test-share'], '--test-share') : undefined;
    let exp;
    try {
      exp = runPriceExperiment({ prices, visitors, runs, strategies, epsilon, testShare, unitCost, seed, persona, featuresOffered: features, wtpSamples, wtpSmoothing, wtpDistribution, segments, ...marketOpts });
    } catch (e) {
      fail(e.message);
    }
    printExperiment(exp);
    return;
  }

  // ---- Subcommand: learn (Bayesian update of the WTP scale from real results) ----
  if (positional[0] === 'learn') {
    if (positional.length !== 1 && positional.length !== 3) fail('learn needs --observed and, to predict other prices, <min> <max> (e.g. abs learn 30 100 --observed "49:31/200")');
    if (opts.observed === undefined) fail('learn needs --observed "PRICE:BUYERS/TOTAL,..." (e.g. --observed "49:31/200,59:22/190")');
    const observations = String(opts.observed).split(',').map(x => x.trim()).filter(Boolean).map(item => {
      const m = /^(\d+(?:\.\d+)?):(\d+)\/(\d+)$/.exec(item);
      if (!m) fail(`--observed: "${item}" is not PRICE:BUYERS/TOTAL (e.g. "49:31/200")`);
      return { price: Number(m[1]), buyers: Number(m[2]), total: Number(m[3]) };
    });
    const priorSd = opts['prior-sd'] !== undefined ? num(opts['prior-sd'], '--prior-sd') : undefined;
    let predictPrices;
    if (positional.length === 3) {
      const lo = num(positional[1], '<min>'), hi = num(positional[2], '<max>');
      if (hi <= lo) fail('<max> must be greater than <min>');
      const st = opts.step !== undefined ? num(opts.step, '--step') : (hi - lo) / 10;
      const count = Math.floor((hi - lo) / st + 1e-9) + 1;
      if (count > 40) fail(`learn predicts at most 40 prices (got ${count}): increase --step`);
      predictPrices = Array.from({ length: count }, (_, i) => Number((lo + i * st).toFixed(6)));
    }
    if (opts.agents !== undefined && (numAgents < 500 || numAgents > 100000)) fail('--agents for learn is the number of simulated customers per evaluation: between 500 and 100000 (default 8000)');
    let res;
    try {
      res = learnWtpScale({ observations, priorSd, predictPrices, unitCost, seed, simAgents: opts.agents !== undefined ? numAgents : undefined, persona, featuresOffered: features, wtpSamples, wtpSmoothing, wtpDistribution, segments, ...marketOpts });
    } catch (e) {
      fail(e.message);
    }
    printLearn(res);
    return;
  }

  if (positional[0] === 'sweep') {
    if (positional.length !== 3) fail('sweep needs <min> and <max>');
    const minPrice = num(positional[1], '<min>');
    const maxPrice = num(positional[2], '<max>');
    if (maxPrice <= minPrice) fail('<max> must be greater than <min>');
    const runs = opts.runs !== undefined ? num(opts.runs, '--runs', { integer: true }) : 100;
    const step = opts.step !== undefined ? num(opts.step, '--step') : undefined;

    // ---- --wtp-grid: the same sweep under several WTP assumptions -------------------
    if (opts['wtp-grid'] !== undefined) {
      if (wtpRange || segments || wtpSamples) fail('--wtp-grid replaces --wtp, segments and --wtp-file: put the WTP scenarios in the grid');
      const scenarios = String(opts['wtp-grid']).split(';').map(x => x.trim()).filter(Boolean).map(pair => {
        const mm = pair.split(',').map(Number);
        if (mm.length !== 2 || mm.some(v => !Number.isFinite(v))) fail(`--wtp-grid: "${pair}" is not a MIN,MAX pair`);
        return { wtpRange: mm };
      });
      if (scenarios.length === 0) fail('--wtp-grid needs at least one MIN,MAX pair');
      let sens;
      try {
        sens = sensitivitySweep({ ...marketOpts, minPrice, maxPrice, step, runs, numAgents, seed, unitCost, fixedCost, marketSize, persona, featuresOffered: features, wtpDistribution, scenarios });
      } catch (e) {
        fail(e.message);
      }
      printSensitivity(sens, { minPrice, maxPrice, runs });
      return;
    }

    let res;
    try {
      res = sweepPrices({ ...marketOpts, minPrice, maxPrice, step, runs, numAgents, seed, unitCost, fixedCost, marketSize, persona, featuresOffered: features, wtpSamples, wtpSmoothing, wtpDistribution, segments });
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
        res.best.lifetime ? ['ltv', 'lifetime_profit_per_customer'] : [],
        ['best_revenue'], hasCost ? ['best_profit'] : []);
      console.log(cols.join(','));
      for (const p of res.points) {
        const g = p.range;
        const row = [p.price, p.pmfScore, g.pmfScore.p10, g.pmfScore.p50, g.pmfScore.p90, p.expectedRevenue, g.expectedRevenue.p10, g.expectedRevenue.p50, g.expectedRevenue.p90]
          .concat(hasCost ? [p.expectedProfit, g.expectedProfit.p10, g.expectedProfit.p50, g.expectedProfit.p90] : [],
          fixedCost !== undefined ? [p.breakEvenUnits ?? ''] : [],
          marketSize !== undefined ? [p.expectedBuyers] : [],
          hasNet ? [p.expectedNetProfit, p.probBreakEven] : [],
          res.best.lifetime ? [p.lifetime.ltv, p.lifetime.profitPerCustomer] : [],
          [p.price === bestRev], hasCost ? [p.price === bestProfit] : []);
        console.log(row.map(csvCell).join(','));
      }
      endNotes.forEach(n => console.error(n));
      return;
    }

    const maxVal = Math.max(...res.points.map(p => p[metric]), 0);
    const BAR = 24;

    console.log(`Price sweep $${minPrice}–$${maxPrice} · ${res.points.length} prices · ${runs} runs × ${numAgents} agents · ${wtpLabel()}` +
      (hasCost ? ` · cost ${money(unitCost)}` : '') + (features ? ` · features: ${features.join(', ')}` : ''));
    if (hasSwitching) console.log(switchingNote());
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
    if (res.best.lifetime) {
      const b = res.best.lifetime;
      console.log(`Price that maximizes lifetime profit: $${b.price}  (${money(b.lifetime.profitPerCustomer)} per potential customer over ${b.lifetime.horizon ?? horizon ?? 12} months; LTV ${money(b.lifetime.ltv)} per buyer)`);
      if (b.lifetime.profitPerCustomer <= 0) console.log('⚠ No price in this range makes money over the horizon with this churn and CAC.');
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
    if (bestPoint.segments) {
      console.log(`By segment at $${bestPoint.price}:`);
      bestPoint.segments.forEach(g => console.log(`  ${String(g.name).padEnd(18)} ${g.pmfScore.toFixed(1)}% buy`));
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
    const mc = runMonteCarlo({ ...marketOpts, price, tolerance, persona, featuresOffered: features, unitCost, fixedCost, marketSize, seed, wtpSamples, wtpSmoothing, runs, numAgents, wtpDistribution, segments });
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
      if (wtpRange || wtpDistribution) console.log(`Simulated WTP: ${wtpLabel().replace(/^WTP /, '').replace(' WTP', '')}`);
      if (hasSwitching) console.log(switchingNote());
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
    if (mc.lifetime) {
      for (const l of lifeLines(mc.lifetime)) console.log(l);
      console.log(`Profit per potential customer over the horizon: ${money(mc.lifetime.profitPerCustomer.mean)} mean (${band(mc.lifetime.profitPerCustomer, money)})`);
      if (mc.lifetime.netProfit) console.log(`Lifetime net profit: ${money(mc.lifetime.netProfit.mean)} mean (${band(mc.lifetime.netProfit, money)}); covers the fixed cost in ${Math.round(mc.lifetime.probBreakEven * 100)}% of simulated cohorts`);
    }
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

  const r = quickValidate(price, tolerance, persona, { ...marketOpts, featuresOffered: features, unitCost, fixedCost, marketSize, seed, wtpSamples, wtpSmoothing, numAgents, wtpDistribution, segments });
  if (machine) printWtpInfo();
  if (format === 'json') {
    const { agentDetails, ...summary } = r;
    console.log(JSON.stringify({ price, seed, wtp: wtpInfo, ...summary }, null, 2));
    if (unitCost !== undefined && price < unitCost) console.error('⚠ The price is below the cost: every sale loses money.');
    return;
  }
  if (format === 'csv') {
    const cols = ['price', 'pmf_score', 'buy', 'maybe', 'no_buy', 'total_agents', 'quality_score', 'expected_revenue'].concat(unitCost !== undefined ? ['expected_profit'] : [], fixedCost !== undefined ? ['break_even_units'] : [], marketSize !== undefined ? ['expected_buyers'] : [], hasNet ? ['expected_net_profit', 'breaks_even'] : [], r.lifetime ? ['ltv', 'lifetime_profit_per_customer'] : []);
    const row = [price, r.pmfScore, r.buyCount, r.maybeCount, r.noBuyCount, r.totalAgents, r.qualityScore, r.expectedRevenue].concat(unitCost !== undefined ? [r.expectedProfit] : [], fixedCost !== undefined ? [r.breakEvenUnits ?? ''] : [], marketSize !== undefined ? [r.expectedBuyers] : [], hasNet ? [r.expectedNetProfit, r.breaksEven] : [], r.lifetime ? [r.lifetime.ltv, r.lifetime.profitPerCustomer] : []);
    console.log(cols.join(','));
    console.log(row.map(csvCell).join(','));
    if (unitCost !== undefined && price < unitCost) console.error('⚠ The price is below the cost: every sale loses money.');
    return;
  }
  console.log(`Price: $${price}`);
  if (features) console.log(`Features: ${features.join(', ')}`);
  if (wtpRange || wtpDistribution) console.log(`Simulated WTP: ${wtpLabel().replace(/^WTP /, '').replace(' WTP', '')}`);
  printWtpInfo();
  console.log(`PMF Score: ${r.pmfScore}%`);
  console.log(`Buy: ${r.buyCount} of ${r.totalAgents} agents (maybe: ${r.maybeCount}, no-buy: ${r.noBuyCount})`);
  console.log(`Quality Score: ${r.qualityScore}%`);
if (r.segmentBreakdown) { console.log('By segment:'); r.segmentBreakdown.forEach(g => console.log(segmentLine(g))); }
  if (r.featureBreakdown) {
    const fb = r.featureBreakdown;
    console.log(`Must-have: ${fb.mustHave.map(m => `${m.feature} (${m.offered ? 'offered' : 'NOT offered'})`).join(', ')}`);
    if (fb.dealbreakerCount > 0) console.log(`  ${fb.dealbreakerCount} of ${r.totalAgents} agents (${pct(fb.dealbreakerCount / r.totalAgents * 100)}) need a must-have you do not offer: they never buy`);
  }
  if (r.incumbentBreakdown) {
    const ib = r.incumbentBreakdown;
    console.log(switchingLine(price));
    console.log(`  Using an alternative: ${ib.incumbentUsers.pmfScore.toFixed(1)}% buy · others: ${ib.others.agents ? ib.others.pmfScore.toFixed(1) + '% buy' : 'none'}`);
  }
  console.log(`Expected revenue per potential customer: ${money(r.expectedRevenue)}`);
  if (unitCost !== undefined) {
    console.log(`Expected profit per potential customer: ${money(r.expectedProfit)} (unit margin ${money(price - unitCost)})`);
    if (price < unitCost) console.log('⚠ The price is below the cost: every sale loses money.');
  }
  if (fixedCost !== undefined) console.log(breakEvenLine(r.breakEvenUnits, price - (unitCost ?? 0)));
  if (marketSize !== undefined) console.log(`Expected buyers: ${int(r.expectedBuyers)} of ${int(marketSize)} potential customers`);
  if (hasNet) console.log(`Expected net profit: ${money(r.expectedNetProfit)}` + (fixedCost !== undefined ? (r.breaksEven ? ' → covers the fixed cost' : ' → does NOT cover the fixed cost') : ''));
  else if (fixedCost !== undefined) console.log('  Add --market-size to compare break-even units with expected buyers.');
  if (r.lifetime) {
    for (const l of lifeLines(r.lifetime)) console.log(l);
    console.log(`Profit per potential customer over the horizon: ${money(r.lifetime.profitPerCustomer)}` + (r.lifetime.netProfit !== undefined ? `; net of the fixed cost with ${int(marketSize)} potential customers: ${money(r.lifetime.netProfit)}` + (fixedCost !== undefined ? (r.lifetime.breaksEven ? ' → covers it' : ' → does NOT cover it') : '') : ''));
    if (unitCost === undefined) console.log('  (no --cost: the lifetime value is revenue; add --cost for margin)');
  }
  console.log(seed !== undefined
    ? `(Seed ${seed}: the result is reproducible)`
    : '(Stochastic result: varies between runs; use --seed N to fix it)');
}

// One line on stderr (stdout and json/csv data stay untouched): what to verify with real people.
function verifyTip() {
  if (positional[0] === 'check' || positional[0] === 'survey' || positional[0] === 'learn' || process.env.ABS_NO_TIPS) return;
  if (wtpInfo) {
    console.error('Tip: this market comes from survey answers; after a real run, `abs check <price> --buyers N --total M` tells you whether people behaved like the survey said.');
  } else if (!wtpRange && !segments && !wtpDistribution && !opts['wtp-grid']) {
    console.error('Tip: the WTP range is the built-in default ($30–$80), not your market. Set --wtp MIN,MAX or --wtp-file before trusting the numbers, then verify with real customers.');
  } else {
    console.error('Tip: the result depends mostly on the WTP you assumed. Test other ranges with `abs sweep MIN MAX --wtp-grid "a,b;c,d"` and verify with real customers (`abs check`).');
  }
}

try {
  main();
  verifyTip();
} catch (e) {
  if (e instanceof RangeError || e instanceof TypeError) fail(e.message);
  throw e;
}
