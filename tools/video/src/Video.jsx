import React from 'react';
import { AbsoluteFill, Sequence, useCurrentFrame, interpolate, Easing } from 'remotion';
import data from './data.json';

// Palette shared with site/index.html (dark theme)
const C = { bg: '#111', fg: '#ececec', mut: '#a3a3a3', line: '#2a2a2a', card: '#181818', acc: '#3ddc84', blue: '#7aa7ff', warn: '#f5b942', bad: '#ff7a6b' };
const SANS = '"Segoe UI", system-ui, -apple-system, Roboto, sans-serif';
const MONO = 'Consolas, ui-monospace, Menlo, monospace';

const prog = (f, start, dur) => interpolate(f, [start, start + dur], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
const money = (x, d = 2) => '$' + x.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
const money0 = x => '$' + Math.round(x).toLocaleString('en-US');

// scene lengths in frames (30 fps)
const LEN = { s1: 150, s2: 300, s3: 300, s4: 300, s5: 150 };
export const TOTAL = LEN.s1 + LEN.s2 + LEN.s3 + LEN.s4 + LEN.s5; // 1200 = 40 s

const Scene = ({ dur, children }) => {
  const f = useCurrentFrame();
  const o = Math.min(prog(f, 0, 12), 1 - prog(f, dur - 12, 12));
  return <AbsoluteFill style={{ background: C.bg, color: C.fg, fontFamily: SANS, opacity: o }}>{children}</AbsoluteFill>;
};
const Kicker = ({ children }) => <div style={{ position: 'absolute', top: 34, left: 70, fontFamily: MONO, fontSize: 16, letterSpacing: '.12em', textTransform: 'uppercase', color: C.mut }}>{children}</div>;
const Mark = () => <div style={{ position: 'absolute', bottom: 28, right: 70, fontFamily: MONO, fontSize: 16, color: '#666' }}>prezzio</div>;
const Title = ({ children, size = 40 }) => <div style={{ position: 'absolute', top: 62, left: 70, right: 70, fontSize: size, fontWeight: 700, letterSpacing: '-.02em', lineHeight: 1.12 }}>{children}</div>;
const Foot = ({ children, f, at, color = C.mut, y = 664 }) => (
  <div style={{ position: 'absolute', left: 70, right: 70, top: y, fontSize: 21, color, opacity: prog(f, at, 18) }}>{children}</div>
);

// ---------- chart ----------
const Chart = ({ pts, ymax, draw, marks, w = 800, h = 360 }) => {
  const L = 52, R = 12, T = 12, B = 36;
  const X = p => L + ((p - 3) / 7) * (w - L - R);
  const Y = v => h - B - (v / ymax) * (h - T - B);
  const path = key => pts.map(p => `${X(p.price).toFixed(1)},${Y(p[key]).toFixed(1)}`).join(' ');
  const bestR = pts.reduce((a, p) => (p.rev > a.rev ? p : a));
  const bestP = pts.reduce((a, p) => (p.profit > a.profit ? p : a));
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {[0, 1, 2, 3, 4, 5].filter(t => t <= ymax).map(t => (
        <g key={t}><line x1={L} x2={w - R} y1={Y(t)} y2={Y(t)} stroke={C.line} /><text x={L - 10} y={Y(t) + 5} textAnchor="end" fontSize="15" fill={C.mut} fontFamily={MONO}>${t}</text></g>
      ))}
      {[3, 4, 5, 6, 7, 8, 9, 10].map(t => <text key={t} x={X(t)} y={h - 10} textAnchor="middle" fontSize="15" fill={C.mut} fontFamily={MONO}>${t}</text>)}
      <polyline fill="none" stroke={C.blue} strokeWidth="4" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - draw} points={path('rev')} />
      <polyline fill="none" stroke={C.acc} strokeWidth="4" strokeLinejoin="round" pathLength="1" strokeDasharray="1" strokeDashoffset={1 - draw} points={path('profit')} />
      {marks > 0 && <circle cx={X(bestR.price)} cy={Y(bestR.rev)} r={8 * marks} fill={C.blue} />}
      {marks > 0 && <circle cx={X(bestP.price)} cy={Y(bestP.profit)} r={8 * marks} fill={C.acc} />}
    </svg>
  );
};
const best = pts => ({ r: pts.reduce((a, p) => (p.rev > a.rev ? p : a)), p: pts.reduce((a, p) => (p.profit > a.profit ? p : a)) });
const Legend = () => (
  <div style={{ display: 'flex', gap: 28, fontSize: 18, color: C.mut, marginBottom: 6 }}>
    <span><i style={{ display: 'inline-block', width: 22, height: 5, borderRadius: 3, background: C.blue, marginRight: 8, verticalAlign: 'middle' }} />Ingresos por cliente</span>
    <span><i style={{ display: 'inline-block', width: 22, height: 5, borderRadius: 3, background: C.acc, marginRight: 8, verticalAlign: 'middle' }} />Ganancia por cliente</span>
  </div>
);
const Card = ({ f, at, color, label, value, sub }) => (
  <div style={{ border: `1px solid ${C.line}`, background: C.card, borderRadius: 14, padding: '16px 20px', opacity: prog(f, at, 16), transform: `translateY(${(1 - prog(f, at, 16)) * 14}px)` }}>
    <div style={{ fontSize: 17, color: C.mut }}>{label}</div>
    <div style={{ fontFamily: MONO, fontSize: 44, fontWeight: 700, color, lineHeight: 1.15 }}>{value}</div>
    <div style={{ fontSize: 18, color: C.mut }}>{sub}</div>
  </div>
);

// ---------- scenes ----------
const S1 = () => {
  const f = useCurrentFrame();
  const L = (t, at, color = C.fg) => <div style={{ opacity: prog(f, at, 20), transform: `translateY(${(1 - prog(f, at, 20)) * 18}px)`, color, marginBottom: 14 }}>{t}</div>;
  return (
    <Scene dur={LEN.s1}>
      <Kicker>prezzio · simulación de precios y de tasas de crédito</Kicker>
      <div style={{ position: 'absolute', left: 70, right: 70, top: 210, fontSize: 58, fontWeight: 700, letterSpacing: '-.02em', lineHeight: 1.1 }}>
        {L('Un precio muy bajo cede margen.', 5)}
        {L('Uno muy alto deja sin ventas.', 40)}
        {L('Y suele notarse cuando ya es tarde.', 82, C.mut)}
      </div>
      <Mark />
    </Scene>
  );
};

const S2 = () => {
  const f = useCurrentFrame();
  const pts = data.demo['3-8'];
  const ymax = Math.max(...pts.map(p => p.rev)) * 1.12;
  const { r, p } = best(pts);
  return (
    <Scene dur={LEN.s2}>
      <Kicker>Una cafetería</Kicker>
      <Title>Lo que más vende no es lo que más deja</Title>
      <div style={{ position: 'absolute', top: 128, left: 70, fontSize: 21, color: C.mut }}>Café a $1.50 · 1,000 clientes potenciales al mes · clientes pagarían entre $3 y $8 (supuesto)</div>
      <div style={{ position: 'absolute', left: 60, top: 176 }}><Legend /><Chart pts={pts} ymax={ymax} draw={prog(f, 15, 110)} marks={prog(f, 125, 14)} /></div>
      <div style={{ position: 'absolute', right: 70, top: 196, width: 330, display: 'grid', gap: 16 }}>
        <Card f={f} at={135} color={C.blue} label="Precio con más ingresos" value={money(r.price)} sub={`${Math.round(r.pmf)}% de los clientes compran`} />
        <Card f={f} at={170} color={C.acc} label="Precio con más ganancia" value={money(p.price)} sub={`${Math.round(p.pmf)}% compran · ${money0(p.profit * 1000)} al mes`} />
      </div>
      <Foot f={f} at={215} color={C.fg} y={598}>Vender a más gente no es lo mismo que ganar más: depende del margen de cada venta.</Foot>
      <div style={{ position: 'absolute', bottom: 28, left: 70, fontFamily: MONO, fontSize: 15, color: '#666' }}>50 corridas × 1,000 clientes simulados por precio · motor real de prezzio</div>
    </Scene>
  );
};

const KEYS = [['3-6', '$3 y $6'], ['3-8', '$3 y $8'], ['4-10', '$4 y $10']];
const S3 = () => {
  const f = useCurrentFrame();
  const phase = Math.min(2, Math.floor(f / 85));
  const lf = f - phase * 85;
  const [key] = KEYS[phase];
  const pts = data.demo[key];
  const ymaxAll = Math.max(...Object.values(data.demo).flat().map(p => p.rev)) * 1.1;
  const bp = best(pts).p;
  return (
    <Scene dur={LEN.s3}>
      <Kicker>El supuesto manda</Kicker>
      <Title>El mejor precio depende de lo que supones que pagan</Title>
      <div style={{ position: 'absolute', top: 150, left: 70, display: 'flex', gap: 10, alignItems: 'center', fontSize: 20, color: C.mut }}>
        <span style={{ marginRight: 6 }}>Mis clientes pagarían entre</span>
        {KEYS.map(([k, t], i) => (
          <span key={k} style={{ border: `1px solid ${i === phase ? C.acc : C.line}`, background: i === phase ? 'rgba(61,220,132,.14)' : 'transparent', color: i === phase ? C.fg : C.mut, fontWeight: i === phase ? 700 : 400, borderRadius: 999, padding: '7px 16px' }}>{t}</span>
        ))}
      </div>
      <div style={{ position: 'absolute', left: 60, top: 206 }}><Legend /><Chart key={key} pts={pts} ymax={ymaxAll} draw={prog(lf, 4, 40)} marks={prog(lf, 44, 12)} w={780} h={340} /></div>
      <div style={{ position: 'absolute', right: 70, top: 226, width: 350 }}>
        <div style={{ fontSize: 19, color: C.mut }}>Mejor precio con este supuesto</div>
        <div style={{ fontFamily: MONO, fontSize: 68, fontWeight: 700, color: C.acc, lineHeight: 1.1, opacity: prog(lf, 40, 14) }}>{money(bp.price)}</div>
        <div style={{ marginTop: 18, display: 'grid', gap: 8, fontFamily: MONO, fontSize: 20 }}>
          {KEYS.map(([k, t], i) => (
            <div key={k} style={{ opacity: i <= phase ? 1 : 0.15, color: i === phase ? C.fg : C.mut }}>{t.padEnd(10, ' ').replace(/ /g, '\u00a0')} → {money(best(data.demo[k]).p.price)}</div>
          ))}
        </div>
      </div>
      <Foot f={f} at={262} color={C.fg}>Por eso prezzio muestra cuánto varía la respuesta, no solo un precio.</Foot>
      <Mark />
    </Scene>
  );
};

const S4 = () => {
  const f = useCurrentFrame();
  const rows = data.credit.rows;
  const vmax = Math.max(...rows.map(r => r.profit));
  const bestRate = Math.round(data.credit.best * 100);
  const cols = [['tasa', 70], ['lo toman', 190], ['riesgo (PD)', 340], ['ganancia por postulante', 520]];
  return (
    <Scene dur={LEN.s4}>
      <Kicker>Tasa de un crédito</Kicker>
      <Title size={36}>Al subir la tasa se van primero los buenos pagadores</Title>
      {cols.map(([t, x]) => <div key={t} style={{ position: 'absolute', top: 138, left: x, fontFamily: MONO, fontSize: 16, color: C.mut }}>{t}</div>)}
      {rows.map((r, i) => {
        const a = prog(f, 14 + i * 12, 16);
        const isB = r.rate === bestRate;
        const y = 168 + i * 40;
        const pdc = r.pd > 14 ? C.bad : r.pd > 9 ? C.warn : C.mut;
        const w = (r.profit / vmax) * 470;
        return (
          <div key={r.rate} style={{ position: 'absolute', top: y, left: 0, right: 0, height: 34, opacity: a, fontFamily: MONO, fontSize: 21 }}>
            <span style={{ position: 'absolute', left: 70, fontWeight: 700 }}>{r.rate}%</span>
            <span style={{ position: 'absolute', left: 190, color: C.mut }}>{Math.round(r.takeUp)}%</span>
            <span style={{ position: 'absolute', left: 340, color: pdc }}>{r.takeUp > 0 ? r.pd.toFixed(1) + '%' : '-'}</span>
            <div style={{ position: 'absolute', left: 520, top: 2, width: 470, height: 30, borderRadius: 8, background: '#262626' }}>
              <div style={{ width: Math.max(0, w) * a, height: 30, borderRadius: 8, background: isB && f > 200 ? C.acc : '#555a63' }} />
            </div>
            <span style={{ position: 'absolute', left: 1010, color: C.fg }}>{money0(r.profit)}</span>
            {isB && f > 200 && <span style={{ position: 'absolute', left: 1100, fontSize: 17, color: C.acc, opacity: prog(f, 200, 12) }}>◀ máx. ganancia</span>}
          </div>
        );
      })}
      <Foot f={f} at={222} color={C.fg} y={580}>Mejor tasa: {bestRate}%. Por encima, menos gente se endeuda y quienes quedan son más riesgosos.</Foot>
      <Foot f={f} at={256} color={C.warn} y={622}>Supuestos ilustrativos (tolerancia, riesgo, pérdida), no datos. Calibra con tu cartera.</Foot>
      <Mark />
    </Scene>
  );
};

const CMD = 'node src/cli.js sweep 3 10 --step 0.25 --wtp 3,8 --cost 1.5 --seed 1';
const S5 = () => {
  const f = useCurrentFrame();
  const n = Math.min(CMD.length, Math.max(0, Math.floor((f - 14) * 1.6)));
  const caret = Math.floor(f / 15) % 2 === 0 && n < CMD.length;
  return (
    <Scene dur={LEN.s5}>
      <Kicker>Pruébalo</Kicker>
      <Title>Ensaya el precio o la tasa con tu caso</Title>
      <div style={{ position: 'absolute', left: 70, right: 70, top: 200, background: C.card, border: `1px solid ${C.line}`, borderRadius: 14, padding: '22px 26px', fontFamily: MONO, fontSize: 25 }}>
        <span style={{ color: C.mut }}>$ </span>{CMD.slice(0, n)}{caret ? '▌' : ''}
      </div>
      <div style={{ position: 'absolute', left: 70, right: 70, top: 330, fontSize: 28, lineHeight: 1.6 }}>
        <div style={{ opacity: prog(f, 78, 16) }}>Código abierto (MIT) · sin dependencias · Node.js</div>
        <div style={{ opacity: prog(f, 98, 16), color: C.warn }}>No es un estudio de mercado: tu supuesto de disposición a pagar manda.</div>
        <div style={{ opacity: prog(f, 118, 16), color: C.acc, fontFamily: MONO, fontSize: 24, marginTop: 8 }}>github.com/AntonioCuba123/prezzio</div>
      </div>
      <Mark />
    </Scene>
  );
};

export const Video = () => (
  <AbsoluteFill style={{ background: C.bg }}>
    <Sequence from={0} durationInFrames={LEN.s1}><S1 /></Sequence>
    <Sequence from={LEN.s1} durationInFrames={LEN.s2}><S2 /></Sequence>
    <Sequence from={LEN.s1 + LEN.s2} durationInFrames={LEN.s3}><S3 /></Sequence>
    <Sequence from={LEN.s1 + LEN.s2 + LEN.s3} durationInFrames={LEN.s4}><S4 /></Sequence>
    <Sequence from={LEN.s1 + LEN.s2 + LEN.s3 + LEN.s4} durationInFrames={LEN.s5}><S5 /></Sequence>
  </AbsoluteFill>
);
