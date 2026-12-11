// The MCP server (stdio): protocol, results that match the engine, and the rule that assumptions are required.
const assert = require('assert');
const path = require('path');
const { spawn } = require('child_process');
const { sweepPrices } = require('../src/simulation');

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
  assert.deepStrictEqual(list.map(t => t.name).sort(), ['price_check', 'price_sweep', 'rate_sweep']);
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

  // The assumptions are required: nothing is invented
  for (const [name, bad] of [['price_sweep', { min_price: 3, max_price: 8 }], ['price_check', { price: 5 }], ['rate_sweep', { min_rate_pct: 15, max_rate_pct: 70 }]]) {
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
