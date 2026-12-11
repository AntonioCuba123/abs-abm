// The MCP server (stdio): protocol, results that match the engine, and the rule that assumptions are required.
const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');
const { sweepPrices } = require('../src/simulation');
const { stressRates, simulateSweep } = require('../src/credit');
const { calibrate, parseCreditCsv } = require('../src/credit-calibrate');
const fs = require('fs');

const server = spawn(process.execPath, [path.join(__dirname, '..', 'src', 'mcp.js')], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = ''; const waiting = new Map(); const lines = [];
server.stdout.setEncoding('utf8');
server.stdout.on('data', d => {
  buf += d; let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    lines.push(line);
    const m = JSON.parse(line); // every stdout line must be valid JSON: nothing else may be printed there
    if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  }
});
let nextId = 1;
const call = (method, params) => new Promise(res => { const id = nextId++; waiting.set(id, res); server.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n'); });
const tool = async (name, args) => { const r = await call('tools/call', { name, arguments: args }); return r.result; };
const text = r => JSON.parse(r.content[0].text);

(async () => {
  const init = await call('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } });
  assert.strictEqual(init.result.protocolVersion, '2025-06-18');
  assert.strictEqual(init.result.serverInfo.name, 'prezzio');
  server.stdin.write(JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }) + '\n'); // a notification gets no answer
  assert.strictEqual((await call('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-06-18', 'unknown versions fall back to a supported one');

  const list = (await call('tools/list')).result.tools;
  assert.deepStrictEqual(list.map(t => t.name).sort(), ['price_check', 'price_sweep', 'rate_calibrate', 'rate_losses', 'rate_stress', 'rate_sweep']);
  for (const t of list) assert.ok(t.inputSchema.required.length >= 3, `${t.name} must require the user's assumptions`);

  // Same numbers as the engine
  const args = { wtp_min: 3, wtp_max: 8, min_price: 3, max_price: 8, step: 1, unit_cost: 1.5, runs: 20, agents: 300, seed: 1 };
  const s = text(await tool('price_sweep', args));
  const e = sweepPrices({ minPrice: 3, maxPrice: 8, step: 1, runs: 20, numAgents: 300, seed: 1, unitCost: 1.5, wtpRange: [3, 8] });
  assert.strictEqual(s.best_for_profit.price, e.best.profit.price);
  assert.strictEqual(s.best_for_revenue.price, e.best.revenue.price);
  assert.deepStrictEqual(s.assumptions.wtp_range, [3, 8], 'the assumptions are echoed back');
  assert.ok(s.caveat);

  const c = text(await tool('price_check', { price: 5, wtp_min: 3, wtp_max: 8 }));
  assert.ok(c.share_who_buy_pct.mean > 30 && c.share_who_buy_pct.mean < 70, `price 5 over WTP 3-8: ${c.share_who_buy_pct.mean}`);

  const r = text(await tool('rate_sweep', { min_rate_pct: 15, max_rate_pct: 70, funding_cost_pct: 8, lgd_pct: 60, rmax_min_pct: 20, rmax_max_pct: 60, step_pct: 5, agents: 500, runs: 3 }));
  assert.ok(r.best_for_profit.rate_pct > 15 && r.best_for_profit.rate_pct < 70, `interior optimum expected: ${r.best_for_profit.rate_pct}`);
  assert.ok(r.assumptions.provided_by_user && r.assumptions.defaults_in_effect_check_them, 'user assumptions are separated from defaults');

  // rate_stress: same numbers as the engine, same required assumptions, honest when nothing holds up
  const base = { min_rate_pct: 10, max_rate_pct: 35, step_pct: 1, funding_cost_pct: 8, lgd_pct: 35, rmax_min_pct: 12, rmax_max_pct: 35, pd_median_pct: 4, rho: 0.5, amount: 160000, term_months: 48, opex_per_loan: 2500, agents: 1000, runs: 20, seed: 42 };
  const engine = stressRates(0.10, 0.35, { step: 0.01, amount: 160000, termMonths: 48, fundingCost: 0.08, pdMedian: 0.04, lgd: 0.35, opexPerLoan: 2500, rmaxRange: [0.12, 0.35], rho: 0.5, numAgents: 1000, runs: 20, seed: 42 });
  const st = text(await tool('rate_stress', base));
  assert.deepStrictEqual(st.scenarios.map(x => x.name), ['base', 'adverse', 'severe'], 'default: base + the two illustrative presets');
  assert.strictEqual(st.scenarios[1].best_for_profit.rate_pct, Math.round(engine.scenarios[1].sweep.optimalByProfit.rate * 1e4) / 100, 'adverse matches the engine');
  assert.strictEqual(st.scenarios[2].profitable, false);
  assert.strictEqual(st.holds_up, false);
  assert.strictEqual(st.best_worst_case, null, 'nothing holds up: no best worst case');
  assert.ok(st.warnings.some(w => /no rate that holds up/.test(w)) && st.warnings.some(w => /illustrative presets/.test(w)));
  assert.ok(st.assumptions.provided_by_user && st.assumptions.defaults_in_effect_check_them && st.caveat);
  assert.strictEqual(st.by_rate.length, 26);
  const own = text(await tool('rate_stress', { ...base, scenarios: [{ name: 'mine', funding_cost_pct: { add: 3 }, pd_median_pct: { mul: 2 }, lgd_pct: { add: 15 }, rho: { add: 0.2 } }] }));
  assert.deepStrictEqual(own.scenarios.map(x => x.name), ['base', 'mine'], 'a custom scenario replaces the default presets');
  assert.deepStrictEqual(own.scenarios[1].applied, st.scenarios[1].applied, 'the same shifts written by hand = the preset adverse');
  assert.strictEqual(own.holds_up, true);
  assert.strictEqual(own.best_worst_case.rate_pct, 25);
  assert.ok(!own.warnings.some(w => /illustrative presets/.test(w)), 'no note about presets when none was used');
  for (const bad of [{ ...base, presets: ['nope'] }, { ...base, scenarios: [{ name: 'x' }] }, { ...base, scenarios: [{ funding_cost_pct: { add: 1 } }] }, { ...base, scenarios: [{ name: 'x', lgd_pct: { add: 1, mul: 2 } }] }, { ...base, scenarios: [{ name: 'x', lgd_pct: { plus: 1 } }] }, { ...base, scenarios: 'x' }, { ...base, presets: [], scenarios: [] }]) {
    assert.strictEqual((await tool('rate_stress', bad)).isError, true, JSON.stringify(bad).slice(60, 140));
  }

  // rate_losses: same numbers as the engine, the correlation is a required assumption, the tail is reported
  const lbase = { ...base, default_correlation: 0.3, sim_runs: 50, agents: 300 };
  const lo = text(await tool('rate_losses', lbase));
  const engL = simulateSweep(0.10, 0.35, { step: 0.01, amount: 160000, termMonths: 48, fundingCost: 0.08, pdMedian: 0.04, lgd: 0.35, opexPerLoan: 2500, rmaxRange: [0.12, 0.35], rho: 0.5, numAgents: 300, seed: 42, simRuns: 50, defaultCorrelation: 0.3 });
  assert.strictEqual(lo.best_by_mean.rate_pct, Math.round(engL.optimalByMean.rate * 1e4) / 100, 'best by mean matches the engine');
  assert.strictEqual(lo.best_by_p5_a_bad_year.rate_pct, Math.round(engL.optimalByP5.rate * 1e4) / 100);
  assert.strictEqual(lo.rows.length, engL.rows.length);
  assert.strictEqual(lo.rows[5].p5_profit_per_applicant, Math.round(engL.rows[5].profitPerApplicant.p5 * 100) / 100);
  assert.strictEqual(lo.assumptions.provided_by_user.default_correlation, 0.3);
  assert.ok(lo.assumptions.defaults_in_effect_check_them && lo.caveat && lo.warnings.some(w => /does not measure it/.test(w)));
  const l0 = text(await tool('rate_losses', { ...lbase, default_correlation: 0 }));
  assert.ok(lo.rows[5].p5_profit_per_applicant < l0.rows[5].p5_profit_per_applicant, 'correlation widens the bad year');
  for (const bad of [{ ...lbase, default_correlation: 1 }, { ...lbase, default_correlation: -0.1 }, { ...lbase, sim_runs: 5000 }, { ...lbase, sim_runs: 1.5 }, { ...lbase, agents: 20000, sim_runs: 2000 }]) {
    assert.strictEqual((await tool('rate_losses', bad)).isError, true, JSON.stringify(bad).slice(-60));
  }

  // rate_calibrate: same numbers as the engine, honest about what aggregates cannot tell
  const csv = parseCreditCsv(fs.readFileSync(path.join(__dirname, '..', 'examples', 'credit-portfolio-synthetic.csv'), 'utf8'));
  const bands = csv.map(d => ({ rate_pct: Math.round(d.rate * 100), applicants: d.applicants, booked: d.booked, defaulted: d.defaulted }));
  const cal = text(await tool('rate_calibrate', { bands, pd_sigma: 0.8, pd_sensitivity: 0.15 }));
  const engC = calibrate(csv, { pdSigma: 0.8, pdSensitivity: 0.15 });
  assert.strictEqual(cal.estimated.pd_median_pct.value, Math.round(engC.params.pdMedian.value * 1e4) / 100);
  assert.strictEqual(cal.estimated.rho.value, Math.round(engC.params.rho.value * 100) / 100);
  assert.strictEqual(cal.fit_ok, true);
  assert.deepStrictEqual(Object.keys(cal.inputs_for_rate_tools), ['rmax_min_pct', 'rmax_max_pct', 'pd_median_pct', 'rho']);
  assert.ok(cal.sensitivity_to_assumptions.length >= 4 && cal.warnings.some(w => /do not separate/.test(w)) && cal.caveat.includes('not a forecast'));
  assert.ok(cal.assumptions.provided_by_user.pd_sigma === 0.8);
  // its own output feeds the sweep
  const sw = await tool('rate_sweep', { min_rate_pct: 14, max_rate_pct: 42, funding_cost_pct: 8, lgd_pct: 60, ...cal.inputs_for_rate_tools, agents: 300, runs: 2 });
  assert.ok(!sw.isError, 'inputs_for_rate_tools is accepted by rate_sweep');
  // a poor fit is reported as one and gives no inputs
  const poor = text(await tool('rate_calibrate', { bands: [[14, 300, 100], [18, 100, 100], [22, 400, 50], [26, 50, 350], [30, 350, 0]].map(([r, d, x]) => ({ rate_pct: r, applicants: 4000, booked: 3000, defaulted: d === 100 ? x : d })), pd_sigma: 0.8, pd_sensitivity: 0.15 }));
  assert.strictEqual(poor.fit_ok, false);
  assert.strictEqual(poor.inputs_for_rate_tools, null);
  assert.ok(poor.warnings.some(w => /does NOT reproduce/.test(w)));
  for (const bad of [{ bands, pd_sigma: 0.8 }, { bands, pd_sensitivity: 0.15 }, { pd_sigma: 0.8, pd_sensitivity: 0.15 }, { bands: bands.slice(0, 3), pd_sigma: 0.8, pd_sensitivity: 0.15 }, { bands: bands.map(b => ({ ...b, rate_pct: b.rate_pct / 100 })), pd_sigma: 0.8, pd_sensitivity: 0.15 }, { bands: bands.map(b => ({ ...b, booked: b.applicants + 1 })), pd_sigma: 0.8, pd_sensitivity: 0.15 }, { bands: [...bands.slice(1), { rate_pct: 14, applicants: 100 }], pd_sigma: 0.8, pd_sensitivity: 0.15 }, { bands, pd_sigma: 9, pd_sensitivity: 0.15 }]) {
    assert.strictEqual((await tool('rate_calibrate', bad)).isError, true, JSON.stringify(bad).slice(0, 60));
  }

  // The assumptions are required: nothing is invented
  for (const [name, bad] of [['price_sweep', { min_price: 3, max_price: 8 }], ['price_check', { price: 5 }], ['rate_sweep', { min_rate_pct: 15, max_rate_pct: 70 }], ['rate_losses', { min_rate_pct: 15, max_rate_pct: 70, funding_cost_pct: 8, lgd_pct: 35, rmax_min_pct: 12, rmax_max_pct: 35 }], ['rate_stress', { min_rate_pct: 15, max_rate_pct: 70 }]]) {
    const res = await tool(name, bad);
    assert.strictEqual(res.isError, true, `${name} must refuse to run without the user's assumptions`);
    assert.match(res.content[0].text, /Missing required input/);
  }
  assert.strictEqual((await tool('price_check', { price: 5, wtp_min: 8, wtp_max: 3 })).isError, true, 'inverted range');
  assert.strictEqual((await tool('price_check', { price: -1, wtp_min: 3, wtp_max: 8 })).isError, true, 'negative price');
  assert.strictEqual((await tool('price_check', { price: 'cinco', wtp_min: 3, wtp_max: 8 })).isError, true, 'wrong type');
  assert.ok((await call('tools/call', { name: 'nope', arguments: {} })).error, 'unknown tool is a protocol error');
  assert.strictEqual((await call('no/such/method')).error.code, -32601);

  server.stdin.end();
  console.log(`OK (mcp, ${lines.length} responses, all valid JSON)`);
})().catch(e => { server.kill(); console.error(e); process.exit(1); });
