// Calibration of the loan-rate model from portfolio AGGREGATES (no loan-level data).
//
// You give, for each rate band you really offered: how many applicants, how many took the loan, how many of those
// defaulted within 12 months. It estimates four numbers that decide the answer and are not observed directly:
//   rmaxLo, rmaxHi  the range of the highest rate each applicant would accept (take-up falls from ~1 to ~0 across it)
//   pdMedian        median 12-month default probability
//   rho             how strongly the riskiest applicants tolerate the highest rates (adverse selection)
// by making the model reproduce the observed take-up and default by rate (maximum likelihood).
//
// WHAT AGGREGATES CAN AND CANNOT TELL YOU (the output repeats it):
//   * Take-up by rate identifies the acceptance range very well.
//   * The default rates identify only TWO things: the average level of the default and how it rises with the rate. The
//     median, the dispersion (`pdSigma`) and `rho` are not separable: different combinations fit the same data exactly.
//     So `pdSigma` and `pdSensitivity` (how much a higher rate by itself raises default) are ASSUMPTIONS you provide, and
//     pdMedian and rho are estimated GIVEN them. The profile shows how much they move when those assumptions change.
//   * It assumes the applicants in each band are comparable (rates assigned at random, or the same population). If you
//     price by risk, a high rate goes to risky applicants anyway and the bands are not comparable: do not trust rho.
const { normCdf, normInv } = require('./stats');
const { DEFAULTS } = require('./credit');

const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const K = 400;                                            // quadrature points over the standard normal of risk
const Z = Array.from({ length: K }, (_, k) => normInv((k + 0.5) / K));

/**
 * What the model predicts at each rate, in closed form (no sampling noise): the share of ALL applicants that end with a
 * loan and the average 12-month default probability of the booked loans. theta = [rmaxLo, rmaxHi, pdMedian, pdSigma, rho].
 */
function predict(theta, rates, opts = {}) {
  const [lo, hi, pdMedian, sigma, rho] = theta;   // sigma is fixed by the caller when calibrating
  const sens = opts.pdSensitivity !== undefined ? opts.pdSensitivity : DEFAULTS.pdSensitivity;
  const rateRef = opts.rateRef !== undefined ? opts.rateRef : DEFAULTS.rateRef;
  const maxPd = opts.maxPd !== undefined ? opts.maxPd : DEFAULTS.maxPd;
  const sq = Math.sqrt(Math.max(1e-12, 1 - rho * rho));
  const pd = Z.map(z => clamp(pdMedian * Math.exp(sigma * z), 0.0005, 0.95));
  return rates.map(rate => {
    const q = (rate - lo) / (hi - lo), zq = q <= 0 || q >= 1 ? 0 : normInv(q);
    let take = 0, risk = 0;
    for (let k = 0; k < K; k++) {
      if (pd[k] > maxPd) continue;
      // P(rmax >= rate | risk): rmax = lo + (hi - lo) * Phi(rho * z + sq * e), e ~ N(0,1)
      const P = q <= 0 ? 1 : q >= 1 ? 0 : 1 - normCdf((zq - rho * Z[k]) / sq);
      take += P;
      risk += P * clamp(pd[k] * (1 + sens * ((rate - rateRef) / 0.10)), 0.0005, 0.99);
    }
    return { takeUp: take / K, avgPd: take > 0 ? risk / take : 0 };
  });
}

/** Negative log-likelihood of the observed counts (binomial take-up and binomial default among booked). */
function nll(theta, data, opts) {   // `theta` has the fixed sigma at index 3
  const pr = predict(theta, data.map(d => d.rate), opts);
  let s = 0;
  data.forEach((d, i) => {
    const p = clamp(pr[i].takeUp, 1e-9, 1 - 1e-9), q = clamp(pr[i].avgPd, 1e-9, 1 - 1e-9);
    s -= d.booked * Math.log(p) + (d.applicants - d.booked) * Math.log(1 - p);
    s -= d.defaulted * Math.log(q) + (d.booked - d.defaulted) * Math.log(1 - q);
  });
  return s;
}
const satNll = data => {                      // best possible fit: the observed proportions themselves
  const t = (k, n) => (k > 0 ? k * Math.log(k / n) : 0) + (n - k > 0 ? (n - k) * Math.log((n - k) / n) : 0);
  return -data.reduce((s, d) => s + t(d.booked, d.applicants) + t(d.defaulted, d.booked), 0);
};

// u (unconstrained, 4 numbers) <-> theta = [lo, hi, pdMedian, sigma (fixed), rho]
const toTheta = (u, sigma) => { const lo = Math.exp(u[0]); return [lo, lo + Math.exp(u[1]), Math.exp(u[2]), sigma, 1 / (1 + Math.exp(-u[3]))]; };
const toU = th => [Math.log(th[0]), Math.log(th[1] - th[0]), Math.log(th[2]), Math.log(th[4] / (1 - th[4]))];

function nelderMead(f, x0, { iters = 2500, tol = 1e-10, step = 0.3 } = {}) {
  const n = x0.length;
  let S = [x0.slice()];
  for (let i = 0; i < n; i++) { const x = x0.slice(); x[i] += step; S.push(x); }
  let F = S.map(f);
  for (let it = 0; it < iters; it++) {
    const idx = F.map((v, i) => i).sort((a, b) => F[a] - F[b]); S = idx.map(i => S[i]); F = idx.map(i => F[i]);
    if (Math.abs(F[n] - F[0]) < tol * (1 + Math.abs(F[0]))) break;
    const c = Array.from({ length: n }, (_, j) => S.slice(0, n).reduce((s, x) => s + x[j], 0) / n);
    const pt = (t) => c.map((cj, j) => cj + t * (S[n][j] - cj));
    const xr = pt(-1), fr = f(xr);
    if (fr < F[0]) { const xe = pt(-2), fe = f(xe); if (fe < fr) { S[n] = xe; F[n] = fe; } else { S[n] = xr; F[n] = fr; } }
    else if (fr < F[n - 1]) { S[n] = xr; F[n] = fr; }
    else {
      const xc = fr < F[n] ? pt(-0.5) : pt(0.5), fc = f(xc);
      if (fc < Math.min(fr, F[n])) { S[n] = xc; F[n] = fc; }
      else for (let i = 1; i <= n; i++) { S[i] = S[0].map((v, j) => v + 0.5 * (S[i][j] - v)); F[i] = f(S[i]); }
    }
  }
  const b = F.indexOf(Math.min(...F));
  return { x: S[b], f: F[b] };
}

function invert(A) {                          // Gauss-Jordan; null if singular
  const n = A.length, M = A.map((r, i) => [...r, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
    if (Math.abs(M[p][c]) < 1e-12) return null;
    [M[c], M[p]] = [M[p], M[c]];
    const d = M[c][c]; for (let j = 0; j < 2 * n; j++) M[c][j] /= d;
    for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let j = 0; j < 2 * n; j++) M[r][j] -= f * M[c][j]; }
  }
  return M.map(r => r.slice(n));
}

function validate(data) {
  if (!Array.isArray(data) || data.length < 4) throw new RangeError('Need at least 4 rate bands (5 numbers are estimated from 2 observations per band)');
  data.forEach((d, i) => {
    const w = `band ${i + 1}`;
    if (!(d.rate > 0 && d.rate < 5)) throw new RangeError(`${w}: rate must be a fraction between 0 and 5`);
    for (const k of ['applicants', 'booked', 'defaulted']) if (!Number.isFinite(d[k]) || d[k] < 0 || !Number.isInteger(d[k])) throw new RangeError(`${w}: ${k} must be a whole number >= 0`);
    if (d.applicants <= 0) throw new RangeError(`${w}: applicants must be > 0`);
    if (d.booked > d.applicants) throw new RangeError(`${w}: booked (${d.booked}) is more than applicants (${d.applicants})`);
    if (d.defaulted > d.booked) throw new RangeError(`${w}: defaulted (${d.defaulted}) is more than booked (${d.booked})`);
  });
  if (new Set(data.map(d => d.rate)).size < 4) throw new RangeError('Need at least 4 different rates');
}

function fit(data, opts, sigma) {
  const rates = data.map(d => d.rate), rmin = Math.min(...rates), rmax = Math.max(...rates);
  const totB = data.reduce((s, d) => s + d.booked, 0), totD = data.reduce((s, d) => s + d.defaulted, 0);
  const pd0 = clamp((totD / Math.max(1, totB)) / Math.exp(sigma * sigma / 2), 0.002, 0.5);
  let best = null;
  for (const rho0 of [0.3, 0.7]) {
    const th0 = [rmin * 0.8, rmax * 1.3, pd0, sigma, rho0];
    const r = nelderMead(u => nll(toTheta(u, sigma), data, opts), toU(th0));
    if (!best || r.f < best.f) best = r;
  }
  return { theta: toTheta(best.x, sigma), u: best.x, nll: best.f };
}

/** Approximate standard errors from the curvature of the likelihood (delta method from the unconstrained scale). */
function standardErrors(u, data, opts, sigma) {
  const n = 4, h = 1e-3, f = x => nll(toTheta(x, sigma), data, opts), H = Array.from({ length: n }, () => new Array(n).fill(0));
  const f0 = f(u);
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    const p = (di, dj) => { const x = u.slice(); x[i] += di; x[j] += dj; return f(x); };
    H[i][j] = H[j][i] = i === j ? (p(h, 0) - 2 * f0 + p(-h, 0)) / (h * h) : (p(h, h) - p(h, -h) - p(-h, h) + p(-h, -h)) / (4 * h * h);
  }
  const V = invert(H);
  if (!V) return null;
  const th = toTheta(u, sigma), e1 = Math.exp(u[1]);
  const J = [[th[0], 0, 0, 0], [th[0], e1, 0, 0], [0, 0, th[2], 0], [0, 0, 0, th[4] * (1 - th[4])]];
  const C = J.map(r => V[0].map((_, c) => r.reduce((s, jv, k) => s + jv * V[k][c], 0)));       // J V
  // A variance that is not positive means the likelihood is flat in that direction: not identified (null), never 0
  return J.map((r, i) => { const v = C[i].reduce((s, cv, k) => s + cv * r[k], 0); return v > 0 && Number.isFinite(v) ? Math.sqrt(v) : null; });
}

const NAMES = ['rmaxLo', 'rmaxHi', 'pdMedian', 'rho'];

/**
 * Calibrate from `data` = [{ rate (fraction/yr), applicants, booked, defaulted }]. Options: `pdSensitivity` (fixed, default 0.15),
 * `maxPd` (your policy, default approve all), `rateRef`.
 */
function calibrate(data, options = {}) {
  validate(data);
  const opts = { pdSensitivity: options.pdSensitivity, maxPd: options.maxPd, rateRef: options.rateRef };
  const sigma = options.pdSigma !== undefined ? options.pdSigma : DEFAULTS.pdSigma;
  if (!(sigma >= 0 && sigma <= 3)) throw new RangeError(`invalid pdSigma: ${sigma}. Must be between 0 and 3`);
  const sensitivity = opts.pdSensitivity !== undefined ? opts.pdSensitivity : DEFAULTS.pdSensitivity;
  const main = fit(data, opts, sigma);
  const se = standardErrors(main.u, data, opts, sigma);
  const sat = satNll(data), deviance = 2 * (main.nll - sat), df = 2 * data.length - 4;
  const pr = predict(main.theta, data.map(d => d.rate), opts);
  const vals = [main.theta[0], main.theta[1], main.theta[2], main.theta[4]], params = {};
  NAMES.forEach((k, i) => {
    const v = vals[i], e = se ? se[i] : null;
    // heuristic flag (not a statistical test): the uncertainty is as large as half the value, or it cannot be computed
    params[k] = { value: v, se: e, weak: e === null || e > 0.5 * Math.abs(v) };
  });
  // How much the estimates move when a fixed assumption is changed: the fit stays about as good, the numbers do not
  const row = (sg, sv) => { const r = sg === sigma && sv === sensitivity ? main : fit(data, { ...opts, pdSensitivity: sv }, sg); const t = r.theta; return { pdSigma: sg, pdSensitivity: sv, pdMedian: t[2], rho: t[4], deviance: 2 * (r.nll - sat) }; };
  const profile = [
    ...[...new Set([0, 0.15, 0.3, sensitivity])].sort((x, y) => x - y).map(sv => row(sigma, sv)),
    ...[...new Set([0.5, 0.8, 1.1, sigma])].filter(sg => sg !== sigma).sort((x, y) => x - y).map(sg => row(sg, sensitivity))
  ];
  return {
    params, pdSigma: sigma, pdSensitivity: sensitivity, deviance, df,
    fitByBand: data.map((d, i) => ({
      rate: d.rate, applicants: d.applicants, observedTakeUp: d.booked / d.applicants, fittedTakeUp: pr[i].takeUp,
      observedDefault: d.booked ? d.defaulted / d.booked : null, fittedDefault: pr[i].avgPd
    })),
    profile
  };
}

/** Parse a CSV with columns rate (in %), applicants, booked, defaulted (header optional, `,` or `;`). */
function parseCreditCsv(text) {
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#'));
  if (!lines.length) throw new RangeError('The file is empty');
  const split = l => l.split(/[;,]/).map(x => x.trim());
  let head = split(lines[0]).map(x => x.toLowerCase()), body = lines;
  let idx = { rate: 0, applicants: 1, booked: 2, defaulted: 3 };
  if (head.some(x => /[a-z]/.test(x))) {
    body = lines.slice(1);
    const find = (...names) => head.findIndex(h => names.includes(h));
    idx = { rate: find('rate', 'tasa'), applicants: find('applicants', 'solicitantes'), booked: find('booked', 'colocados', 'loans'), defaulted: find('defaulted', 'defaults', 'impagos') };
    for (const [k, v] of Object.entries(idx)) if (v < 0) throw new RangeError(`Missing column: ${k} (expected: rate, applicants, booked, defaulted)`);
  }
  return body.map((l, i) => {
    const c = split(l), n = k => { const x = Number(c[idx[k]]); if (!Number.isFinite(x)) throw new RangeError(`Line ${i + 1 + (body === lines ? 0 : 1)}: ${k} is not a number`); return x; };
    return { rate: n('rate') / 100, applicants: n('applicants'), booked: n('booked'), defaulted: n('defaulted') };
  });
}

module.exports = { calibrate, predict, parseCreditCsv, NAMES };
