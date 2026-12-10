#!/usr/bin/env node
'use strict';
// Turns a file of observed shelf prices (JSON or CSV, e.g. an export from a price tracker) into inputs for abs:
// either the price of the alternative customers pay today (--use incumbent) or WTP-range scenarios for
// `abs sweep --wtp-grid` (--use wtp-grid). Offline and dependency-free: it never touches the network.
//
// Shelf prices are what sellers charge where products sell, not what buyers are willing to pay: they anchor the
// assumptions, they do not calibrate the model. See the README section "Anchors from shelf prices".

const fs = require('fs');

const USAGE = `Usage: node tools/anchors/anchors.js FILE --unit g|ml|each --use incumbent|wtp-grid [options]

FILE is JSON (an array, or {"data": [...]} / {"results": [...]}) or CSV with a header. Columns used:
name, price, and optionally list_price, store, currency, category, line, product_id, queried_at.

  --unit g|ml|each        price per weight, per volume (read from the product name: "410g", "1 L", "6 x 200 ml") or per item
  --use incumbent|wtp-grid   what to produce (they are alternatives: using both would count the alternative twice)
  --match "words"         keep products whose name contains all these words (accents and case ignored)
  --exclude "a,b"         drop products whose name contains any of these words
  --category TEXT  --line TEXT  --store TEXT   keep rows whose field contains TEXT
  --currency CODE         required when the rows mix currencies
  --per N                 price per N grams or ml (default 100; ignored with --unit each)
  --price-field price|list   price actually charged (default) or the list price before discounts
  --max-age-days N        ignore snapshots older than N days (relative to --now, default today)
  --now YYYY-MM-DD        reference date for --max-age-days (default today)
  --out FILE.json         write an abs --config file (keys starting with _ are notes)
`;

const norm = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---- CSV (quote-aware) ----
function parseCsv(text) {
  const rows = [];
  let row = [], cell = '', q = false;
  const t = text.replace(/^﻿/, '');
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && t[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x !== '')) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.some(x => x !== '')) rows.push(row);
  if (rows.length < 2) throw new Error('the CSV needs a header and at least one row');
  const head = rows[0].map(h => h.trim());
  return rows.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])));
}

function readRows(file) {
  const text = fs.readFileSync(file, 'utf8');
  const first = text.replace(/^﻿/, '').trimStart()[0];
  if (first === '[' || first === '{') {
    const j = JSON.parse(text);
    const rows = Array.isArray(j) ? j : Array.isArray(j.data) ? j.data : Array.isArray(j.results) ? j.results : null;
    if (!rows) throw new Error('the JSON must be an array of rows, or an object with "data" or "results"');
    return rows;
  }
  return parseCsv(text);
}

// ---- Size in the product name: "410g", "x 120 g.", "1 L", "6 x 200 ml" ----
const UNITS = { kg: ['g', 1000], kilo: ['g', 1000], kilos: ['g', 1000], g: ['g', 1], gr: ['g', 1], grs: ['g', 1], gramo: ['g', 1], gramos: ['g', 1],
  l: ['ml', 1000], lt: ['ml', 1000], lts: ['ml', 1000], litro: ['ml', 1000], litros: ['ml', 1000], ml: ['ml', 1], cc: ['ml', 1] };
const UNIT_RE = '(kg|kilos?|gramos?|grs?|gr|g|litros?|lts?|lt|l|ml|cc)';
const MULTI = new RegExp(`(?<![\\d.,])(\\d+)\\s*[x×]\\s*(\\d+(?:[.,]\\d+)?)\\s*${UNIT_RE}(?![a-z])`);
const SINGLE = new RegExp(`(?<![\\d.,])(\\d+(?:[.,]\\d+)?)\\s*${UNIT_RE}(?![a-z])`);

/** { kind: 'g'|'ml', amount } in grams or milliliters, or null when the name has no readable (or an ambiguous) size. */
function parseSize(name) {
  const s = norm(name);
  const num = x => Number(String(x).replace(',', '.'));
  let m = MULTI.exec(s);
  if (m) { const [kind, mult] = UNITS[m[3]]; return { kind, amount: num(m[1]) * num(m[2]) * mult }; }
  // a pack without a readable multiplier ("Sixpack Lata 410 g") would be read as one unit: ambiguous, so no size
  if (/\b(pack|sixpack|six pack|combo|docena|display)\b|\bx\s*\d+\s*(un|und|unid|unidades)\b/.test(s)) return null;
  m = SINGLE.exec(s);
  if (m) { const [kind, mult] = UNITS[m[2]]; const amount = num(m[1]) * mult; return amount > 0 ? { kind, amount } : null; }
  return null;
}

/** Linear-interpolation quantile (q in 0-1) of a sorted array. */
function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q, lo = Math.floor(pos), hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * The comparable-products pipeline. Returns { stats, counts, config }; throws Error with a readable message.
 * `opts`: unit, use, match, exclude, category, line, store, currency, per, priceField, maxAgeDays, now, source.
 */
function buildAnchors(rows, opts) {
  const { unit, use } = opts;
  if (!['g', 'ml', 'each'].includes(unit)) throw new Error('--unit must be g, ml or each');
  if (!['incumbent', 'wtp-grid'].includes(use)) throw new Error('--use must be incumbent or wtp-grid');
  const per = opts.per ?? 100;
  if (!Number.isFinite(per) || per <= 0) throw new Error('--per must be a number greater than 0');
  const field = opts.priceField === 'list' ? 'list_price' : 'price';
  const counts = { read: rows.length };
  const has = (v, t) => norm(v).includes(norm(t));
  const words = String(opts.match ?? '').split(/\s+/).filter(Boolean).map(norm);
  const bad = String(opts.exclude ?? '').split(',').map(x => x.trim()).filter(Boolean).map(norm);
  let kept = rows.filter(r => {
    const n = norm(r.name);
    return words.every(w => n.includes(w)) && !bad.some(w => n.includes(w))
      && (!opts.category || has(r.category, opts.category)) && (!opts.line || has(r.line, opts.line)) && (!opts.store || has(r.store, opts.store) || has(r.store_name, opts.store))
      && (!opts.currency || String(r.currency ?? '').toUpperCase() === String(opts.currency).toUpperCase());
  });
  counts.matched = kept.length;
  if (opts.maxAgeDays !== undefined) {
    const now = opts.now ? Date.parse(opts.now) : Date.now();
    if (!Number.isFinite(now)) throw new Error('--now must be a date like 2026-12-10');
    kept = kept.filter(r => r.queried_at && now - Date.parse(r.queried_at) <= opts.maxAgeDays * 864e5);
  }
  counts.recent = kept.length;
  // latest snapshot per product and store
  const latest = new Map();
  for (const r of kept) {
    const key = `${r.product_id || norm(r.name)}|${r.store || r.store_name || ''}`;
    const old = latest.get(key);
    if (!old || String(r.queried_at ?? '') >= String(old.queried_at ?? '')) latest.set(key, r);
  }
  kept = [...latest.values()];
  counts.distinct = kept.length;
  const currencies = [...new Set(kept.map(r => String(r.currency ?? '').toUpperCase()))];
  if (currencies.length > 1) throw new Error(`the rows mix currencies (${currencies.join(', ')}): pick one with --currency`);
  const values = [], stores = new Set();
  counts.noSize = 0; counts.noPrice = 0;
  for (const r of kept) {
    const price = Number(r[field]);
    if (!Number.isFinite(price) || price <= 0) { counts.noPrice++; continue; }
    if (unit === 'each') { values.push(price); stores.add(r.store || r.store_name); continue; }
    const size = parseSize(r.name);
    if (!size || size.kind !== unit) { counts.noSize++; continue; }
    values.push(price / size.amount * per); stores.add(r.store || r.store_name);
  }
  counts.used = values.length;
  if (values.length < 3) throw new Error(`only ${values.length} comparable product${values.length === 1 ? '' : 's'} left after filtering (${JSON.stringify(counts)}): loosen --match/--exclude, widen --max-age-days, or check --unit`);
  values.sort((a, b) => a - b);
  const r2 = x => Math.round(x * 100) / 100;
  const stats = { n: values.length, stores: stores.size, currency: currencies[0] || null, unit: unit === 'each' ? 'item' : `${per} ${unit}`,
    min: r2(values[0]), p10: r2(quantile(values, 0.1)), p25: r2(quantile(values, 0.25)), p50: r2(quantile(values, 0.5)), p75: r2(quantile(values, 0.75)), p90: r2(quantile(values, 0.9)), max: r2(values[values.length - 1]) };
  const config = { _source: opts.source ?? null, _comparables: stats, _note: 'Shelf prices anchor your assumptions; they are what sellers charge, not what buyers are willing to pay. Verify with real customers.' };
  if (use === 'incumbent') {
    config.incumbentPrice = stats.p50;
  } else {
    const grid = [[stats.p10, stats.p90], [stats.p25, stats.p75], [stats.p50, stats.p90]].filter(([a, b]) => a < b)
      .filter((g, i, all) => all.findIndex(h => h[0] === g[0] && h[1] === g[1]) === i); // distinct scenarios only
    if (grid.length < 2) throw new Error('the prices are too similar to build WTP scenarios (P10, P25, P50, P75 and P90 barely differ)');
    config.wtpGrid = grid;
  }
  return { stats, counts, config };
}

function main(argv) {
  const WITH_VALUE = new Set(['--unit', '--use', '--match', '--exclude', '--category', '--line', '--store', '--currency', '--per', '--price-field', '--max-age-days', '--now', '--out']);
  const pos = [], o = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '-h' || a === '--help') { console.log(USAGE); return 0; }
    if (WITH_VALUE.has(a)) {
      if (argv[i + 1] === undefined) { console.error(`${a} needs a value`); return 1; }
      o[a.slice(2)] = argv[++i];
    } else if (a.startsWith('--')) { console.error(`unknown option ${a}\n\n${USAGE}`); return 1; }
    else pos.push(a);
  }
  if (pos.length !== 1) { console.error(`needs exactly one input FILE\n\n${USAGE}`); return 1; }
  const num = (v, name) => { if (v === undefined) return undefined; const n = Number(v); if (!Number.isFinite(n) || n <= 0) throw new Error(`${name} must be a number greater than 0`); return n; };
  let res;
  try {
    if (!['g', 'ml', 'each'].includes(o.unit)) throw new Error('--unit is required: g, ml or each');
    if (!['incumbent', 'wtp-grid'].includes(o.use)) throw new Error('--use is required: incumbent or wtp-grid');
    if (o['price-field'] !== undefined && !['price', 'list'].includes(o['price-field'])) throw new Error('--price-field must be price or list');
    res = buildAnchors(readRows(pos[0]), { ...o, per: num(o.per, '--per'), maxAgeDays: num(o['max-age-days'], '--max-age-days'), priceField: o['price-field'], now: o.now, source: pos[0].split(/[\\/]/).pop() });
  } catch (e) {
    console.error(`${pos[0]}: ${e.message}`);
    return 1;
  }
  const { stats: s, counts: c, config } = res;
  const money = x => `${x.toFixed(2)}${s.currency ? ' ' + s.currency : ''}`;
  console.log(`Comparable products: ${s.n} in ${s.stores} store${s.stores === 1 ? '' : 's'} (read ${c.read}, matched ${c.matched}, recent ${c.recent}, distinct ${c.distinct}; dropped ${c.noSize} without a readable size and ${c.noPrice} without a price)`);
  console.log(`Price per ${s.unit}: min ${money(s.min)} · P10 ${money(s.p10)} · P25 ${money(s.p25)} · median ${money(s.p50)} · P75 ${money(s.p75)} · P90 ${money(s.p90)} · max ${money(s.max)}`);
  if (s.n < 20) console.log('⚠ Fewer than 20 products: the quantiles are unstable. Treat them as a rough anchor.');
  if (o.use === 'incumbent') console.log(`Alternative price (median): ${money(config.incumbentPrice)} per ${s.unit}. Put your price on the same basis, and set --switching-cost and --incumbent-share yourself.`);
  else console.log(`WTP scenarios for --wtp-grid: ${config.wtpGrid.map(g => g.join('–')).join(' | ')} (per ${s.unit}). They assume your product is comparable to these.`);
  if (o.out) {
    fs.writeFileSync(o.out, JSON.stringify(config, null, 2) + '\n');
    console.log(`Wrote ${o.out}: use it with  abs ${o.use === 'wtp-grid' ? `sweep ${s.p10} ${s.p90}` : `${s.p50}`} --config ${o.out}`);
  }
  return 0;
}

if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { parseSize, quantile, parseCsv, buildAnchors };
