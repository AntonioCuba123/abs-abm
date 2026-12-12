#!/usr/bin/env node
// CLI: abs-credit <min%> <max%> [options]   sweep annual rates and mark the most profitable one
//      abs-credit stress <min%> <max%> [options]   the same under worse assumptions: which rate holds up?
//      abs-credit losses <min%> <max%> [options]   simulated defaults: the spread of the profit, with defaults that move together
//      abs-credit calibrate <file.csv> [options]   fit the model to your portfolio by rate band
const { sweepRates, stressRates, simulateSweep, STRESS_PRESETS, DEFAULTS } = require('./credit');
const { calibrate, parseCreditCsv } = require('./credit-calibrate');
const fs = require('fs');
const style = require('./style');
style.install();

const USAGE = `Usage: abs-credit <min> <max> [options]      rates in % per year, e.g. abs-credit 15 70
       abs-credit stress <min> <max> [options]   the same under worse assumptions: which rate holds up?
       abs-credit losses <min> <max> [options]   simulated defaults: how wide is the profit, if defaults move together?
       abs-credit calibrate <file.csv> [options] fit rmax range, median default and rho to your portfolio
Defaults are ASSUMPTIONS: replace them with your portfolio.

THE LOAN
  --amount N            loan principal (default ${DEFAULTS.amount})
  --term N              months (default ${DEFAULTS.termMonths})
  --funding N           annual cost of funds, % (default ${DEFAULTS.fundingCost * 100})
  --opex N              cost per loan granted (default ${DEFAULTS.opexPerLoan})
  --lgd N               loss given default, 0-1 (default ${DEFAULTS.lgd})

THE APPLICANTS
  --rmax MIN,MAX        annual rates (%) applicants would accept (default ${DEFAULTS.rmaxRange.map(x => x * 100)})
  --pd N                median 12-month default probability, % (default ${DEFAULTS.pdMedian * 100})
  --pd-sigma N          dispersion of risk across applicants (default ${DEFAULTS.pdSigma})
  --rho N               0-1: risky applicants tolerate higher rates (adverse selection; default ${DEFAULTS.rho})
  --pd-sensitivity N    relative rise of PD per +10pp of rate (default ${DEFAULTS.pdSensitivity})

CREDIT POLICY
  --max-pd N            policy: reject applicants with PD above this, % (default: approve all)
  --cap N               legal maximum rate, % (the sweep stops there)

STRESS (abs-credit stress)
  --scenarios A,B       preset scenarios: adverse, severe (default when no --scenario is given)
  --scenario NAME:CHANGES  your own, repeatable: funding=+3 (points), pd=x2 (times), lgd=+0.15, rho=+0.2; no sign = set the value

LOSSES (abs-credit losses)
  --default-corr N      0-0.99: how much defaults move together through a common shock (default 0 = independent)
  --sim-runs N          simulated portfolios (default 300, at most 2000)

CALIBRATION (abs-credit calibrate FILE.csv)
  FILE.csv              one row per rate band you really offered: rate (%), applicants, booked, defaulted (12 months)
  --pd-sigma N          ASSUMED dispersion of risk (default ${DEFAULTS.pdSigma}); aggregates cannot estimate it
  --pd-sensitivity N    ASSUMED rise of PD per +10pp of rate (default ${DEFAULTS.pdSensitivity}); rho is estimated given it
  --max-pd N            your policy: applicants above this PD % are rejected (default: approve all)

RUN AND OUTPUT
  --step N              step in percentage points (default 1)
  --market-size N       applicants per period: adds total profit
  --agents N            applicants per simulated pool (default ${DEFAULTS.numAgents})
  --runs N              independent pools to average (default 20)
  --seed N              reproducible result
  --format table|json   output (default table)

  --no-color            plain text, no green (also: NO_COLOR=1; already plain when piped or with --format json)`;

function fail(msg) { if (msg) console.error(style.colorFor(process.stderr) ? style.red(msg) : msg); console.error(USAGE); process.exit(1); }

const WITH_VALUE = new Set(['--step', '--amount', '--term', '--funding', '--opex', '--lgd', '--rmax', '--pd', '--pd-sigma', '--rho', '--pd-sensitivity', '--max-pd', '--cap', '--market-size', '--scenarios', '--agents', '--runs', '--seed', '--format', '--default-corr', '--sim-runs']);
const args = style.consume(process.argv.slice(2)), pos = [], o = {};
for (let i = 0; i < args.length; i++) {
  const a = args[i];
  if (a === '-h' || a === '--help') { console.log(style.helpText(USAGE)); process.exit(0); }
  if (a === '--scenario') { if (args[i + 1] === undefined) fail('Missing value for --scenario'); (o.scenarioList = o.scenarioList || []).push(args[++i]); continue; }
  if (WITH_VALUE.has(a)) { if (args[i + 1] === undefined) fail(`Missing value for ${a}`); o[a.slice(2)] = args[++i]; }
  else if (a.startsWith('--')) fail(`Unknown option: ${a}`);
  else pos.push(a);
}
if (pos[0] === 'calibrate') { runCalibrate(); return; }
const stress = pos[0] === 'stress', losses = pos[0] === 'losses';
if (stress || losses) pos.shift();
if (pos.length !== 2) fail('Give the minimum and maximum annual rate in %');
if (!stress && (o.scenarios !== undefined || o.scenarioList)) fail('--scenarios and --scenario belong to: abs-credit stress <min> <max>');
if (!losses && (o['default-corr'] !== undefined || o['sim-runs'] !== undefined)) fail('--default-corr and --sim-runs belong to: abs-credit losses <min> <max>');
const n = (v, name) => { const x = Number(v); if (!Number.isFinite(x)) fail(`${name} must be a number`); return x; };
const pct = (v, name) => n(v, name) / 100;

const min = pct(pos[0], 'min'), max = pct(pos[1], 'max');
const opts = { step: o.step !== undefined ? pct(o.step, '--step') : 0.01, runs: o.runs !== undefined ? n(o.runs, '--runs') : 20 };
if (o.amount !== undefined) opts.amount = n(o.amount, '--amount');
if (o.term !== undefined) opts.termMonths = n(o.term, '--term');
if (o.funding !== undefined) opts.fundingCost = pct(o.funding, '--funding');
if (o.opex !== undefined) opts.opexPerLoan = n(o.opex, '--opex');
if (o.lgd !== undefined) opts.lgd = n(o.lgd, '--lgd');
if (o.rmax !== undefined) { const p = o.rmax.trim().split(/[,\s]+/).map(x => Number(x) / 100); if (p.length !== 2) fail('--rmax needs MIN,MAX'); opts.rmaxRange = p; }
if (o.pd !== undefined) opts.pdMedian = pct(o.pd, '--pd');
if (o['pd-sigma'] !== undefined) opts.pdSigma = n(o['pd-sigma'], '--pd-sigma');
if (o.rho !== undefined) opts.rho = n(o.rho, '--rho');
if (o['pd-sensitivity'] !== undefined) opts.pdSensitivity = n(o['pd-sensitivity'], '--pd-sensitivity');
if (o['max-pd'] !== undefined) opts.maxPd = pct(o['max-pd'], '--max-pd');
if (o.cap !== undefined) opts.rateCap = pct(o.cap, '--cap');
if (o['market-size'] !== undefined) opts.marketSize = n(o['market-size'], '--market-size');
if (o.agents !== undefined) opts.numAgents = n(o.agents, '--agents');
if (o.seed !== undefined) opts.seed = n(o.seed, '--seed');
if (o['default-corr'] !== undefined) opts.defaultCorrelation = n(o['default-corr'], '--default-corr');
if (o['sim-runs'] !== undefined) opts.simRuns = n(o['sim-runs'], '--sim-runs');
if (o.format === 'json') style.setPlain(true); // machine output: never color

if (stress) { runStress(); return; }
if (losses) { runLosses(); return; }

let res;
try { res = sweepRates(min, max, opts); } catch (e) { fail(e.message); }
if (o.format === 'json') { console.log(JSON.stringify(res, null, 2)); return; }

const p = x => (x * 100).toFixed(1).padStart(5) + '%';
const m = x => (x < 0 ? '-' : ' ') + Math.abs(x).toFixed(2).padStart(8);
const bestP = res.optimalByProfit.rate, bestV = res.optimalByVolume.rate;
console.log('  rate  take-up  avg PD   interest   funding      loss      opex    profit/applicant');
for (const r of res.rows) {
  const mark = r.rate === bestP ? '  <- max profit' : r.rate === bestV ? '  <- max volume' : '';
  console.log(`${p(r.rate)}  ${p(r.takeUp)}  ${p(r.avgPd)}  ${m(r.interestPerApplicant)} ${m(-r.fundingPerApplicant)} ${m(-r.lossPerApplicant)} ${m(-r.opexPerApplicant)}   ${m(r.profitPerApplicant)}${mark}`);
}
const o1 = res.optimalByProfit;
console.log(`\nBest rate by profit: ${(o1.rate * 100).toFixed(1)}% -> ${o1.profitPerApplicant.toFixed(2)} per applicant, take-up ${(o1.takeUp * 100).toFixed(1)}%, avg PD of booked loans ${(o1.avgPd * 100).toFixed(1)}%`);
if (o1.totalProfit !== undefined) console.log(`Total profit at that rate (market ${opts.marketSize}): ${o1.totalProfit.toFixed(0)}`);
if (!res.profitable) console.log('WARNING: no rate in this range is profitable. Check funding cost, LGD, PD or the range.');
if (res.optimumAtEdge) console.log('WARNING: the optimum is at the edge of the range' + (res.cappedAt ? ` (legal cap ${res.cappedAt * 100}%)` : ': widen the range') + '.');
console.log('\nAssumptions, not measurements: tolerance to the rate, risk and the PD-vs-rate slope are inputs. Calibrate with your real portfolio.');

// ---- abs-credit stress ---------------------------------------------------------------------------------
function parseScenario(text) {
  const i = text.indexOf(':');
  if (i < 1) fail(`--scenario "${text}": use NAME:CHANGES, e.g. "bad:funding=+3,pd=x2"`);
  const sc = { name: text.slice(0, i).trim() };
  const KEYS = { funding: ['fundingCost', 100], pd: ['pdMedian', 100], lgd: ['lgd', 1], rho: ['rho', 1] };
  for (const part of text.slice(i + 1).split(',').map(x => x.trim()).filter(Boolean)) {
    const [k, v] = part.split('=').map(x => x.trim());
    if (!KEYS[k] || !v) fail(`--scenario "${text}": "${part}" is not funding=, pd=, lgd= or rho= followed by a change`);
    const [key, div] = KEYS[k];
    const spec = /^x/i.test(v) ? { mul: Number(v.slice(1)) } : /^[+-]/.test(v) ? { add: Number(v) / div } : { set: Number(v) / div };
    if (!Number.isFinite(Object.values(spec)[0])) fail(`--scenario "${text}": "${v}" is not a number (use +3, -2, x2 or a plain value)`);
    sc[key] = spec;
  }
  if (Object.keys(sc).length === 1) fail(`--scenario "${text}": it changes nothing`);
  return sc;
}

function runStress() {
  const names = o.scenarios !== undefined ? o.scenarios.trim().split(/[,\s]+/).map(x => x.trim()).filter(Boolean) : [];
  const custom = (o.scenarioList || []).map(parseScenario);
  const scenarios = [...names, ...custom];
  if (!scenarios.length) scenarios.push('adverse', 'severe');
  let res;
  try { res = stressRates(min, max, opts, scenarios); } catch (e) { fail(e.message); }
  if (o.format === 'json') { console.log(JSON.stringify(res, null, 2)); return; }

  const usedPresets = res.scenarios.filter(s => STRESS_PRESETS[s.name] && scenarios.includes(s.name));
  const w = Math.max(8, ...res.scenarios.map(s => s.name.length));
  const money = x => (x < 0 ? '-' : '') + Math.abs(Math.round(x)).toLocaleString('en-US');
  const pc = x => (x * 100).toFixed(1) + '%';
  console.log(`Stress test: rates ${pc(min)}-${pc(max)} · base + ${res.scenarios.length - 1} scenario(s) · ${opts.runs} runs\n`);
  console.log(`${'Scenario'.padEnd(w)}  funding      PD    LGD    rho   best rate  take-up  PD booked  profit/applicant`);
  for (const sc of res.scenarios) {
    const p = sc.params, ob = sc.sweep.optimalByProfit;
    const head = `${sc.name.padEnd(w)}  ${pc(p.fundingCost).padStart(7)} ${pc(p.pdMedian).padStart(7)} ${p.lgd.toFixed(2).padStart(6)} ${p.rho.toFixed(2).padStart(6)}`;
    console.log(sc.sweep.profitable
      ? `${head}  ${(Math.round(ob.rate * 1000) / 10 + '%').padStart(9)}  ${pc(ob.takeUp).padStart(7)}  ${pc(ob.avgPd).padStart(9)}  ${money(ob.profitPerApplicant).padStart(16)}`
      : `${head}  no rate in the range is profitable`);
  }
  console.log(`\nProfit per applicant by rate:`);
  console.log(`  rate  ${res.scenarios.map(s => s.name.padStart(Math.max(w, 9))).join(' ')}      worst  max regret`);
  const rb = res.robust, best = rb.maximin && rb.maximin.rate, reg = rb.minRegret.rate;
  res.rates.forEach((rate, j) => {
    const c = res.columns[j];
    const tag = (best !== null && rate === best ? '  <- best worst case' : '') + (rate === reg ? '  <- least regret' : '');
    console.log(`${pc(rate).padStart(6)}  ${res.scenarios.map(s => money(s.sweep.rows[j].profitPerApplicant).padStart(Math.max(w, 9))).join(' ')}  ${money(c.worst).padStart(9)}  ${money(c.regret).padStart(10)}${tag}`);
  });
  console.log('');
  if (rb.holdsUp) console.log(`Best worst case: ${pc(rb.maximin.rate)} (profit at least ${money(rb.maximin.worstProfit)} per applicant in every scenario; the worst is "${rb.maximin.scenario}")`);
  else console.log('No rate in this range earns money in every scenario: there is no rate that holds up. Do not read the least-regret rate as a recommendation to lend.');
  console.log(`Least regret:    ${pc(reg)} (never more than ${money(rb.minRegret.maxRegret)} below the best rate of any scenario)`);
  if (res.unprofitableIn.length) console.log(`No rate is profitable in: ${res.unprofitableIn.join(', ')}.`);
  const clamped = res.scenarios.filter(s => s.clamped.length);
  if (clamped.length) console.log(`Note: ${clamped.map(s => `${s.name} (${s.clamped.join(', ')})`).join('; ')} hit the allowed limit of the parameter and was capped.`);
  if (usedPresets.length) console.log(`\nThe preset scenarios are illustrative shifts of YOUR base assumptions: adverse = funding +3 points, PD x2, LGD +0.15, rho +0.2; severe = funding +6 points, PD x3.75, LGD +0.30, rho +0.4. Replace them with the scenarios you fear (--scenario).`);
  console.log('\nAssumptions, not measurements: a stress test shows how much the answer moves, not what will happen. It changes funding, risk, loss and adverse selection together; it does not model sectors, revenue or defaults that move together.');
}

function runCalibrate() {
  if (pos.length !== 2) fail('Give the CSV file: abs-credit calibrate portfolio.csv');
  const num = (v, name) => { const x = Number(v); if (!Number.isFinite(x)) fail(`${name} must be a number`); return x; };
  const copt = {};
  if (o['pd-sigma'] !== undefined) copt.pdSigma = num(o['pd-sigma'], '--pd-sigma');
  if (o['pd-sensitivity'] !== undefined) copt.pdSensitivity = num(o['pd-sensitivity'], '--pd-sensitivity');
  if (o['max-pd'] !== undefined) copt.maxPd = num(o['max-pd'], '--max-pd') / 100;
  let data, res;
  try {
    data = parseCreditCsv(fs.readFileSync(pos[1], 'utf8'));
    if (data.length && Math.max(...data.map(d => d.rate)) < 0.01) fail('The rates look like fractions (0.14): the file takes them in % (14 for 14%)');
    res = calibrate(data, copt);
  } catch (e) { fail(e.code === 'ENOENT' ? `Cannot read ${pos[1]}` : e.message); }
  if (o.format === 'json') { console.log(JSON.stringify(res, null, 2)); return; }
  const pc = (x, d = 1) => (x * 100).toFixed(d) + '%';
  const P = res.params, se = (k, f) => (P[k].se === null ? 'not identified' : `se ${f(P[k].se)}`);
  const tot = k => data.reduce((s, d) => s + d[k], 0);
  console.log(`Calibration from ${data.length} rate bands: ${tot('applicants').toLocaleString('en-US')} applicants, ${tot('booked').toLocaleString('en-US')} booked, ${tot('defaulted').toLocaleString('en-US')} defaulted within 12 months\n`);
  console.log(`Assumed, NOT estimated: pd-sigma ${res.pdSigma}, pd-sensitivity ${res.pdSensitivity}${copt.maxPd !== undefined ? `, max-pd ${pc(copt.maxPd)}` : ', approve everyone'}\n`);
  console.log('Estimated:');
  console.log(`  rmax range      ${pc(P.rmaxLo.value)} - ${pc(P.rmaxHi.value)}    (${se('rmaxLo', x => pc(x, 2))} / ${se('rmaxHi', x => pc(x, 2))})`);
  console.log(`  median PD       ${pc(P.pdMedian.value, 2)}    (${se('pdMedian', x => pc(x, 2))})${P.pdMedian.weak ? '  WEAK' : ''}`);
  console.log(`  rho             ${P.rho.value.toFixed(2)}    (${se('rho', x => x.toFixed(2))})${P.rho.weak ? '  WEAK' : ''}\n`);
  console.log('  rate   applicants   take-up obs / fit     default obs / fit');
  for (const b of res.fitByBand) console.log(`${pc(b.rate).padStart(6)}  ${String(b.applicants).padStart(10)}   ${pc(b.observedTakeUp).padStart(7)} / ${pc(b.fittedTakeUp).padStart(6)}     ${(b.observedDefault === null ? 'n/a' : pc(b.observedDefault, 2)).padStart(7)} / ${pc(b.fittedDefault, 2).padStart(6)}`);
  const fits = res.deviance <= res.df + 3 * Math.sqrt(2 * res.df);
  console.log(`\nDeviance ${res.deviance.toFixed(1)} on ${res.df} degrees of freedom (${fits ? 'near the degrees of freedom or below: the model reproduces the bands' : 'WELL ABOVE the degrees of freedom: the model does NOT reproduce these bands, so do not use the estimates'}).\n`);
  console.log('If you change what is assumed, the fit stays about as good and the estimates move:');
  console.log('  pd-sigma  pd-sensitivity   median PD     rho    deviance');
  for (const r of res.profile) console.log(`${String(r.pdSigma).padStart(9)} ${String(r.pdSensitivity).padStart(15)}   ${pc(r.pdMedian, 2).padStart(9)}  ${r.rho.toFixed(2).padStart(6)}  ${r.deviance.toFixed(1).padStart(8)}`);
  console.log(`\nUse it:  abs-credit ${Math.floor(Math.min(...data.map(d => d.rate)) * 100)} ${Math.ceil(Math.max(...data.map(d => d.rate)) * 100)} --rmax ${(P.rmaxLo.value * 100).toFixed(1)},${(P.rmaxHi.value * 100).toFixed(1)} --pd ${(P.pdMedian.value * 100).toFixed(2)} --rho ${P.rho.value.toFixed(2)} --pd-sigma ${res.pdSigma} --pd-sensitivity ${res.pdSensitivity}`);
  console.log('\nWhat aggregates can and cannot tell you: take-up by rate identifies the acceptance range well. The default rates identify only the average level of default and how it rises with the rate, so the median, the dispersion and rho are not separable: they depend on the two assumptions above, and the table shows by how much.');
  console.log('It also assumes the applicants in each rate band are comparable (rates assigned at random, or the same population). If you price by risk, a high rate goes to risky applicants anyway and the bands are not comparable: do not trust rho.');
}

function runLosses() {
  let res;
  try { res = simulateSweep(min, max, opts); } catch (e) { fail(e.message); }
  if (o.format === 'json') { console.log(JSON.stringify(res, null, 2)); return; }
  const money = x => (x < 0 ? '-' : '') + Math.abs(Math.round(x)).toLocaleString('en-US');
  const pc = x => (x * 100).toFixed(1) + '%';
  const corr = res.defaultCorrelation;
  console.log(`Simulated defaults: rates ${pc(min)}-${pc(max)} · ${res.simRuns} simulated portfolios · defaults ${corr === 0 ? 'independent' : `move together (correlation ${corr})`}\n`);
  console.log('  rate  take-up  expected      mean        P5       P95  P(loss)  defaults mean / P95');
  for (const r of res.rows) {
    const ps = r.profitPerApplicant;
    const mark = r === res.optimalByMean ? '  <- best mean' : '';
    const mark2 = r === res.optimalByP5 ? '  <- best P5' : '';
    console.log(`${pc(r.rate).padStart(6)}  ${pc(r.takeUp).padStart(7)}  ${money(r.expectedProfitPerApplicant).padStart(8)}  ${money(ps.mean).padStart(8)}  ${money(ps.p5).padStart(8)}  ${money(ps.p95).padStart(8)}  ${pc(r.probLoss).padStart(7)}  ${(pc(r.defaultShare.mean) + ' / ' + pc(r.defaultShare.p95)).padStart(19)}${mark}${mark2}`);
  }
  const bm = res.optimalByMean, b5 = res.optimalByP5;
  console.log(`\nBest rate by mean profit: ${pc(bm.rate)} -> ${money(bm.profitPerApplicant.mean)} per applicant (P5 ${money(bm.profitPerApplicant.p5)}, P95 ${money(bm.profitPerApplicant.p95)}).`);
  console.log(`Best rate by P5 (a bad year): ${pc(b5.rate)} -> ${money(b5.profitPerApplicant.p5)} per applicant at the 5th percentile.`);
  if (res.tailChangesTheRate) console.log('The tail changes the choice: the rate that is best on average is not the one that holds up best in a bad year.');
  if (!res.profitable) console.log('WARNING: no rate in this range is profitable on average. Check funding cost, LGD, PD or the range.');
  console.log('\nP5 and P95 are the 5th and 95th percentile of the profit per applicant across the simulated portfolios; P(loss) is the share of them that lose money. "expected" is the value the plain sweep gives. The correlation is an assumption: a snapshot of a portfolio does not measure it. With --agents small, the luck of each loan matters too.');
}
