// Parsing of observed willingness-to-pay (WTP) responses from CSV / plain text.

const DELIMITERS = [',', ';', '\t'];

/** Splits a line on `delimiter`, ignoring delimiters inside "quoted" fields ("" is an escaped quote). */
function splitQuoted(line, delimiter) {
  const cells = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') inQuotes = false;
      else cur += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      cells.push(cur); cur = '';
    } else {
      cur += ch;
    }
  }
  cells.push(cur);
  return cells;
}

function detectDelimiter(line) {
  let best = null;
  let bestCount = 0;
  for (const d of DELIMITERS) {
    const count = splitQuoted(line, d).length - 1;
    if (count > bestCount) { best = d; bestCount = count; }
  }
  return best; // null => single column
}

function splitRow(line, delimiter) {
  const cells = delimiter ? splitQuoted(line, delimiter) : [line.replace(/^"(.*)"$/, '$1')];
  return cells.map(c => c.trim());
}

/** Converts "$1,200.50", "€ 9", "12" ... to a number; NaN if it is not numeric. */
function toNumber(cell, delimiter) {
  let t = cell.replace(/[$€£¥\s]/g, '');
  if (delimiter !== ',') t = t.replace(/,/g, ''); // comma is a thousands separator unless it delimits columns
  if (t === '' || !/^[+-]?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number(t);
}

/**
 * Parses WTP responses ("what is the most you would pay?") from CSV or plain text.
 *
 * - One value per line, or several columns (comma, semicolon or tab separated).
 * - An optional header row is detected automatically.
 * - Currency symbols ($ € £ ¥) and spaces are ignored. Blank lines and `#` comments are skipped.
 *
 * @param {string} text - File contents
 * @param {object} [options]
 * @param {string|number} [options.column] - Column name (needs a header) or 1-based index.
 *   Required when the file has several columns and none is named "wtp".
 * @returns {{values: number[], column: string, skipped: number}} `skipped` counts rows that
 *   were not a positive number.
 */
function parseWtpCsv(text, options = {}) {
  if (typeof text !== 'string') throw new TypeError('parseWtpCsv expects the file contents as a string');
  const lines = text.replace(/^﻿/, '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  if (lines.length === 0) throw new Error('The file has no data');

  const delimiter = detectDelimiter(lines[0]);
  const rows = lines.map(l => splitRow(l, delimiter));
  const width = rows[0].length;

  // Header: the first row has no numeric cell at all
  const hasHeader = rows[0].every(c => Number.isNaN(toNumber(c, delimiter)));
  const header = hasHeader ? rows[0] : null;

  // Choose the column
  let index;
  const { column } = options;
  if (column !== undefined) {
    if (typeof column === 'number' || /^\d+$/.test(String(column))) {
      index = Number(column) - 1;
      if (!Number.isInteger(index) || index < 0 || index >= width) {
        throw new RangeError(`Column ${column} does not exist (the file has ${width} column${width === 1 ? '' : 's'})`);
      }
    } else {
      if (!header) throw new Error(`Cannot select column "${column}": the file has no header row`);
      index = header.findIndex(h => h.toLowerCase() === String(column).toLowerCase());
      if (index === -1) throw new Error(`Column "${column}" not found. Columns: ${header.join(', ')}`);
    }
  } else if (width === 1) {
    index = 0;
  } else {
    index = header ? header.findIndex(h => h.toLowerCase() === 'wtp') : -1;
    if (index === -1) {
      throw new Error(`The file has ${width} columns; choose one with --wtp-col (name${header ? `: ${header.join(', ')}` : ''} or 1-based index)`);
    }
  }

  const dataRows = hasHeader ? rows.slice(1) : rows;
  const values = [];
  let skipped = 0;
  for (const row of dataRows) {
    const n = toNumber(row[index] ?? '', delimiter);
    if (Number.isFinite(n) && n > 0) values.push(n); else skipped++;
  }
  if (values.length === 0) throw new Error('No positive numeric values found in the selected column');

  return { values, column: header ? header[index] : String(index + 1), skipped };
}

module.exports = { parseWtpCsv };
