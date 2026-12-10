// ==========================================
// abs ABM Simulation - Agent Based Modeling para PMF
// ==========================================

/**
 * Clase Agente - Representa a un usuario tipo
 */
class UserAgent {
  constructor(id, wtp, featuresNeeded, tolerance) {
    this.id = id;
    this.wtp = wtp; // Willingness to Pay - máximo que pagaría
    this.featuresNeeded = featuresNeeded; // Array de features que necesita
    this.tolerance = tolerance; // Margen de error aceptable
    this.decision = null; // 'buy', 'maybe', 'no-buy'
    this.priceDeviation = 0; // abs(WTP - price)
    this.featuresDeviation = 0; // abs(needed - offered)
    this.priceDeviationRel = 0; // |WTP - precio| / max(WTP, precio), en [0, 1)
    this.featuresCoverage = 1; // fracción de features necesarias que se ofrecen (0-1)
  }
  
  /**
   * Evalúa la propuesta de la startup
   * @param {number} price - Precio de la propuesta
   * @param {Array} featuresOffered - Features que ofrece la startup
   */
  evaluateProposition(price, featuresOffered, minFeatureCoverage = 0.5) {
    // CÁLCULO ABS: Desviación de precio (distancia absoluta, para métricas de ajuste)
    this.priceDeviation = Math.abs(this.wtp - price);
    // Desviación relativa (0-1): normaliza por el mayor de WTP y precio; base del qualityScore
    this.priceDeviationRel = this.priceDeviation / Math.max(this.wtp, price);
    // Sobreprecio: cuánto EXCEDE el precio al WTP (0 si el precio es igual o menor).
    // Un precio por debajo del WTP nunca desalienta la compra.
    const overpay = Math.max(0, price - this.wtp);

    if (Array.isArray(featuresOffered)) {
      // CÁLCULO ABS: Desviación de features
      const offeredSet = new Set(featuresOffered);
      const neededSet = new Set(this.featuresNeeded);
      const commonFeatures = [...neededSet].filter(x => offeredSet.has(x));
      const missingFeatures = [...neededSet].filter(x => !offeredSet.has(x));

      // Features deviation: cuántas faltan + features extra normalizado (solo métrica de ajuste)
      this.featuresDeviation = missingFeatures.length + (featuresOffered.length - commonFeatures.length) * 0.5;
      // Cobertura: fracción de lo que el agente necesita que tu producto sí ofrece (0-1)
      this.featuresCoverage = neededSet.size === 0 ? 1 : commonFeatures.length / neededSet.size;
    } else {
      // Sin features declaradas: no se evalúan (validación solo por precio)
      this.featuresDeviation = 0;
      this.featuresCoverage = 1;
    }

    // REGLA DE DECISIÓN
    //  - buy:    puede pagar el precio (precio <= WTP) y tu producto cubre al menos
    //            `minFeatureCoverage` de las features que necesita
    //  - maybe:  no cumple del todo pero está cerca: sobreprecio <= 2x tolerancia y
    //            cobertura >= la mitad de la exigida
    //  - no-buy: precio muy por encima de su WTP o faltan demasiadas features
    const priceOk = overpay === 0; // puede pagarlo: precio <= WTP
    const featuresOk = this.featuresCoverage >= minFeatureCoverage;

    if (priceOk && featuresOk) {
      this.decision = 'buy';
    } else if (overpay <= this.tolerance * 2 && this.featuresCoverage >= minFeatureCoverage / 2) {
      this.decision = 'maybe';
    } else {
      this.decision = 'no-buy';
    }
  }
}

/**
 * Generador pseudoaleatorio con semilla (mulberry32).
 * Misma semilla => misma secuencia => resultados reproducibles.
 * @param {number} seed
 * @returns {function(): number} función que devuelve un número en [0, 1)
 */
function createRng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Devuelve `value` si es un número finito > 0 (y entero si `integer`); `fallback` si es undefined; si no, lanza RangeError. */
function positiveNumber(value, name, fallback, integer = false) {
  if (value === undefined) return fallback;
  if (!Number.isFinite(value) || value <= 0 || (integer && !Number.isInteger(value))) {
    throw new RangeError(`${name} inválido: ${value}. Debe ser un número ${integer ? 'entero ' : ''}mayor que 0`);
  }
  return value;
}

/** Quantile of a sorted array (linear interpolation). */
function quantile(sorted, q) {
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

/**
 * Validates observed WTP responses and returns a summary.
 * @param {number[]} samples
 * @returns {{n: number, min: number, p10: number, median: number, mean: number, p90: number, max: number}}
 */
function summarizeWtp(samples) {
  if (!Array.isArray(samples) || samples.length < 5) {
    throw new RangeError(`wtpSamples needs at least 5 values (got ${Array.isArray(samples) ? samples.length : typeof samples})`);
  }
  if (!samples.every(x => Number.isFinite(x) && x > 0)) {
    throw new RangeError('wtpSamples must contain only finite numbers greater than 0');
  }
  const sorted = [...samples].sort((a, b) => a - b);
  const mean = samples.reduce((a, b) => a + b, 0) / samples.length;
  return { n: samples.length, min: sorted[0], p10: quantile(sorted, 0.1), median: quantile(sorted, 0.5), mean, p90: quantile(sorted, 0.9), max: sorted[sorted.length - 1] };
}

/** Silverman's rule-of-thumb bandwidth for kernel smoothing of the WTP sample. */
function smoothingBandwidth(samples) {
  const n = samples.length;
  const mean = samples.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(samples.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1));
  const sorted = [...samples].sort((a, b) => a - b);
  const iqr = quantile(sorted, 0.75) - quantile(sorted, 0.25);
  const spread = Math.min(sd, iqr / 1.34) || sd || mean * 0.01;
  return 0.9 * spread * Math.pow(n, -0.2);
}

const FEATURE_POOL = ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'];
const DEFAULT_WTP_RANGE = [30, 80];

/**
 * Copia mezclada de una lista (Fisher-Yates: todas las permutaciones equiprobables).
 * No modifica la original.
 */
function shuffle(list, rng) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Ejecuta la simulación ABM `abs` con configuración de ICP (Ideal Customer Profile)
 * @param {object} [config={}] - Configuración de la simulación (opcional)
 * @param {object} [config.persona={}] - Perfil de cliente ideal (buyer persona)
 * @param {number} [config.price=49] - Precio a validar (en dólares, > 0)
 * @param {string[]} [config.featuresOffered] - Features que ofrece la startup. Si se omite, las features no se evalúan (solo precio); si se da, `[]` significa que no ofreces ninguna
 * @param {number} [config.minFeatureCoverage=0.5] - Fracción (0-1) de las features que necesita un agente que debes cubrir para que compre
 * @param {number} [config.numAgents=50] - Número de agentes a simular (entero >= 1)
 * @param {number} [config.tolerance=15] - Margen de error aceptable
 * @param {number} [config.unitCost] - Costo por unidad vendida (>= 0). Si se da, el resultado incluye `expectedProfit`
 * @param {number} [config.seed] - Semilla opcional: con la misma semilla el resultado es idéntico entre corridas
 * @param {number[]} [config.wtpRange] - Rango de WTP [min, max]; tiene prioridad sobre persona.wtpRange
 * @param {number[]} [config.wtpSamples] - Observed WTP responses (>= 5 positive numbers). Agents resample from them instead of using a uniform range. Cannot be combined with wtpRange
 * @param {boolean} [config.wtpSmoothing=false] - With wtpSamples: add kernel noise (Silverman bandwidth) for a smoother demand curve on small samples
 * @param {number[]} [config.persona.wtpRange=[30, 80]] - Rango de WTP (Willingness to Pay) de tu ICP
 * @param {Array} [config.persona.featuresNeeded] - Features que tu ICP necesita obligatoriamente
 * @param {number} [config.persona.toleranceMultiplier=1.0] - Multiplicador de tolerancia para esta persona
 * @returns {object} Resultados del PMF con análisis de targeting
 */
function runAbsSimulation(config = {}) {
  // Aleatoriedad: reproducible si se da una semilla; Math.random en caso contrario
  const rng = config.seed !== undefined ? createRng(config.seed) : Math.random;

  // Quick mode defaults - valores por defecto para validación instantánea
  const price = positiveNumber(config.price, 'price', 49);                    // Precio típico SaaS
  const featuresOffered = config.featuresOffered; // undefined => features no evaluadas (solo precio)
  const minFeatureCoverage = config.minFeatureCoverage ?? 0.5;
  const numAgents = positiveNumber(config.numAgents, 'numAgents', 50, true);  // 50 agentes = validación rápida
  const tolerance = positiveNumber(config.tolerance, 'tolerance', 15);        // Tolerancia moderada
  const unitCost = config.unitCost;
  if (unitCost !== undefined && (!Number.isFinite(unitCost) || unitCost < 0)) {
    throw new RangeError(`unitCost inválido: ${unitCost}. Debe ser un número >= 0`);
  }
  // WTP source: observed samples (real data) or a uniform range.
  // Range priority: config.wtpRange > persona.wtpRange (ICP) > default SaaS B2C range.
  const wtpSamples = config.wtpSamples;
  const wtpSmoothing = config.wtpSmoothing === true;
  let wtpRange;
  let wtpMin;
  let wtpMax;
  let meanWtp;
  let bandwidth = 0;
  if (wtpSamples !== undefined) {
    if (config.wtpRange !== undefined || config.persona?.wtpRange !== undefined) {
      throw new TypeError('Use either wtpSamples (observed data) or wtpRange (assumed range), not both');
    }
    const summary = summarizeWtp(wtpSamples);
    meanWtp = summary.mean;
    if (wtpSmoothing) bandwidth = smoothingBandwidth(wtpSamples);
  } else {
    wtpRange = config.wtpRange || config.persona?.wtpRange || DEFAULT_WTP_RANGE;
    [wtpMin, wtpMax] = wtpRange;
    if (!Number.isFinite(wtpMin) || !Number.isFinite(wtpMax) || wtpMin < 0 || wtpMin >= wtpMax) {
      throw new RangeError(`wtpRange inválido: [${wtpRange}]. Debe ser [min, max] con 0 <= min < max`);
    }
    meanWtp = (wtpMin + wtpMax) / 2;
  }

  if (!Number.isFinite(minFeatureCoverage) || minFeatureCoverage < 0 || minFeatureCoverage > 1) {
    throw new RangeError(`minFeatureCoverage inválido: ${minFeatureCoverage}. Debe estar entre 0 y 1`);
  }
  if (featuresOffered !== undefined && !Array.isArray(featuresOffered)) {
    throw new TypeError('featuresOffered debe ser un arreglo de strings');
  }

  // Perfil de cliente ideal (ICP)
  const personaFeatures = config.persona?.featuresNeeded;
  const toleranceMultiplier = config.persona?.toleranceMultiplier ?? 1.0;

  // 1. INICIALIZAR Agentes (con configuración de ICP/buyer persona)
  const agents = [];

  for (let i = 0; i < numAgents; i++) {
    // WTP aleatorio dentro del rango del segmento
    let wtp;
    if (wtpSamples !== undefined) {
      // Bootstrap: resample a real response; optionally smooth with Gaussian kernel noise
      wtp = wtpSamples[Math.floor(rng() * wtpSamples.length)];
      if (bandwidth > 0) {
        const z = Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng()); // Box-Muller
        wtp = Math.max(wtp + bandwidth * z, meanWtp * 0.01);
      }
    } else {
      wtp = rng() * (wtpMax - wtpMin) + wtpMin;
    }

    // Features que necesita: las del ICP si existen; si no, 2-4 aleatorias del catálogo
    let featuresNeeded;
    if (personaFeatures && personaFeatures.length > 0) {
      featuresNeeded = [...personaFeatures];
      // Si el ICP define pocas features, se completan con otras del catálogo
      if (featuresNeeded.length < 2 + Math.floor(rng() * 3)) {
        const shuffled = shuffle(FEATURE_POOL, rng);
        for (let j = 0; j < 2 + Math.floor(rng() * 3); j++) {
          if (!featuresNeeded.includes(shuffled[j])) {
            featuresNeeded.push(shuffled[j]);
          }
        }
      }
    } else {
      const numFeaturesNeeded = 2 + Math.floor(rng() * 3); // 2, 3 o 4 features
      featuresNeeded = shuffle(FEATURE_POOL, rng).slice(0, numFeaturesNeeded);
    }

    // Tolerancia proporcional al WTP, multiplicada por el multiplier de la persona
    // Esto permite ajustar sensibilidad al precio por segmento de cliente
    const toleranceAgent = tolerance * (wtp / meanWtp) * toleranceMultiplier;

    agents.push(new UserAgent(i, wtp, featuresNeeded, toleranceAgent));
  }

  // 2. EVALUACIÓN: Cada agente evalúa la propuesta
  let buyCount = 0;
  let maybeCount = 0;
  let noBuyCount = 0;
  let totalAbsPriceDeviation = 0;
  let totalAbsFeaturesDeviation = 0;
  let totalPriceFit = 0;
  let totalFeaturesCoverage = 0;
  
  for (const agent of agents) {
    agent.evaluateProposition(price, featuresOffered, minFeatureCoverage);
    
    totalAbsPriceDeviation += agent.priceDeviation;
    totalAbsFeaturesDeviation += agent.featuresDeviation;
    totalPriceFit += 1 - agent.priceDeviationRel;
    totalFeaturesCoverage += agent.featuresCoverage;
    
    if (agent.decision === 'buy') {
      buyCount++;
    } else if (agent.decision === 'maybe') {
      maybeCount++;
    } else {
      noBuyCount++;
    }
  }
  
  // 3. CÁLCULO DE MÉTRICAS PMF usando abs
  const avgPriceDeviation = totalAbsPriceDeviation / numAgents;
  const avgFeaturesDeviation = totalAbsFeaturesDeviation / numAgents;
  
  // PMF Score: porcentaje de agentes que tomarían la decisión de compra
  const pmfScore = (buyCount / numAgents) * 100;
  
  // Quality Score (0-100): qué tan cerca está tu propuesta de lo que el cliente espera.
  // Precio: 1 - |WTP - precio| / max(WTP, precio); features: cobertura (solo si declaraste features).
  // 100 = precio igual al WTP de todos y todas las features cubiertas.
  const priceFit = totalPriceFit / numAgents;
  const featuresFit = totalFeaturesCoverage / numAgents;
  const qualityScore = (featuresOffered === undefined ? priceFit : (priceFit + featuresFit) / 2) * 100;
  
  // Eficiencia: qué tan well targeting estamos (solo buyers vs. total)
  const targetingEfficiency = buyCount / numAgents;

  // Economía por cliente potencial (promedio sobre todos los agentes, compren o no)
  const expectedRevenue = price * buyCount / numAgents;
  const expectedProfit = unitCost === undefined ? undefined : (price - unitCost) * buyCount / numAgents;
  
  return {
    pmfScore: Math.round(pmfScore * 100) / 100, // Redondear a 2 decimals
    qualityScore: Math.round(qualityScore * 100) / 100,
    targetingEfficiency: Math.round(targetingEfficiency * 100) / 100,
    avgPriceDeviation: Math.round(avgPriceDeviation * 100) / 100,
    avgFeaturesDeviation: Math.round(avgFeaturesDeviation * 100) / 100,
    expectedRevenue: Math.round(expectedRevenue * 100) / 100,
    ...(expectedProfit !== undefined && { expectedProfit: Math.round(expectedProfit * 100) / 100 }),
    buyCount,
    maybeCount,
    noBuyCount,
    totalAgents: numAgents,
    // Detalle por agente para depuración
    agentDetails: agents.slice(0, 10).map(a => ({
      id: a.id,
      wtp: a.wtp,
      decision: a.decision,
      priceDeviation: a.priceDeviation,
      featuresDeviation: a.featuresDeviation,
      featuresCoverage: a.featuresCoverage
    }))
  };
}

/**
 * Función de conveniencia para validación super-rápida (quick start)
 * @param {number} price - Precio a validar
 * @param {number} [tolerance=15] - Tolerancia opcional
 * @param {object} [persona] - Perfil de buyer persona para segmentación
 * @param {number[]} [persona.wtpRange=[30, 80]] - Rango de WTP de tu cliente ideal
 * @param {string[]} [persona.featuresNeeded] - Features que tu ICP necesita obligatoriamente
 * @param {number} [persona.toleranceMultiplier=1.0] - Multiplicador de tolerancia para esta persona
 * @param {object} [options] - Opciones extra
 * @param {string[]} [options.featuresOffered] - Features que ofreces (`Feature A` … `Feature E`). Si se omite, solo se evalúa el precio
 * @param {number} [options.minFeatureCoverage=0.5] - Fracción de las features de cada agente que debes cubrir
 * @param {number} [options.unitCost] - Costo por unidad; añade `expectedProfit` al resultado
 * @param {number[]} [options.wtpSamples] - Observed WTP responses (see runAbsSimulation)
 * @param {boolean} [options.wtpSmoothing] - Smooth the observed WTP distribution
 * @param {number} [options.seed] - Semilla para resultados reproducibles
 * @returns {object} Resultado PMF instantáneo con análisis de targeting por persona
 */
function quickValidate(price, tolerance = 15, persona = {}, options = {}) {
  return runAbsSimulation({
    price: price,
    featuresOffered: options.featuresOffered,
    minFeatureCoverage: options.minFeatureCoverage,
    unitCost: options.unitCost,
    wtpSamples: options.wtpSamples,
    wtpSmoothing: options.wtpSmoothing,
    numAgents: 30, // Menos agentes para aún más rápido
    tolerance: tolerance,
    persona: persona,
    seed: options.seed
  });
}

/** Cantidad de decimales de un número (soporta notación científica), máx. 12. */
function decimalPlaces(x) {
  const [mantissa, exp = '0'] = String(x).toLowerCase().split('e');
  const frac = (mantissa.split('.')[1] || '').length;
  return Math.min(12, Math.max(0, frac - Number(exp)));
}

/**
 * Barrido de precios: repite la simulación en cada precio del rango y promedia los resultados.
 * Usa las mismas semillas en todos los precios (números aleatorios comunes), así la curva es
 * suave y comparable, y el resultado es reproducible.
 *
 * @param {object} options
 * @param {number} options.minPrice - Precio inicial (> 0)
 * @param {number} options.maxPrice - Precio final (> minPrice)
 * @param {number} [options.step] - Paso entre precios (por defecto, el rango dividido en 20)
 * @param {number} [options.runs=100] - Corridas por precio (entero >= 1)
 * @param {number} [options.seed=1] - Semilla base; la corrida r usa `seed + r`
 * @param {number} [options.numAgents=30] - Agentes por corrida
 * @param {number} [options.unitCost] - Costo unitario: añade ganancia y precio óptimo por ganancia
 * Acepta además: tolerance, featuresOffered, minFeatureCoverage, wtpRange, persona.
 * @returns {{points: object[], best: {revenue: object, profit?: object}, plateau: object, runs: number}}
 */
function sweepPrices(options = {}) {
  const { minPrice, maxPrice, runs = 100, seed = 1, numAgents = 30, unitCost, ...rest } = options;
  if (!Number.isFinite(minPrice) || minPrice <= 0) throw new RangeError(`minPrice inválido: ${minPrice}. Debe ser un número mayor que 0`);
  if (!Number.isFinite(maxPrice) || maxPrice <= minPrice) throw new RangeError(`maxPrice inválido: ${maxPrice}. Debe ser mayor que minPrice (${minPrice})`);
  const step = options.step === undefined ? (maxPrice - minPrice) / 20 : options.step;
  if (!Number.isFinite(step) || step <= 0) throw new RangeError(`step inválido: ${step}. Debe ser un número mayor que 0`);
  if (!Number.isInteger(runs) || runs < 1) throw new RangeError(`runs inválido: ${runs}. Debe ser un entero >= 1`);
  if (!Number.isInteger(seed)) throw new RangeError(`seed inválido: ${seed}. Debe ser un entero`);
  const count = Math.floor((maxPrice - minPrice) / step + 1e-9) + 1;
  if (count > 500) throw new RangeError(`Demasiados precios (${count}). Aumenta step o reduce el rango (máximo 500)`);

  const round2 = x => Math.round(x * 100) / 100;
  // Cifras significativas (no decimales fijos): los precios o ingresos sub-centavo no se anulan
  const sig = x => Number(x.toPrecision(8));
  const { step: _ignored, ...simConfig } = rest;
  // Los precios conservan la precisión de las entradas (sin redondear a centavos)
  const priceDecimals = Math.max(decimalPlaces(minPrice), decimalPlaces(step));
  const points = [];
  for (let i = 0; i < count; i++) {
    const price = Number((minPrice + i * step).toFixed(priceDecimals));
    let buys = 0;
    for (let r = 0; r < runs; r++) {
      buys += runAbsSimulation({ ...simConfig, price, numAgents, seed: seed + r }).buyCount;
    }
    const buyRate = buys / (runs * numAgents); // fracción de agentes que compran, promedio de las corridas
    const point = { price, pmfScore: round2(buyRate * 100), expectedRevenue: sig(price * buyRate) };
    if (unitCost !== undefined) point.expectedProfit = sig((price - unitCost) * buyRate);
    points.push(point);
  }

  const argmax = key => points.reduce((b, p) => (p[key] > b[key] ? p : b), points[0]);
  const best = { revenue: argmax('expectedRevenue') };
  if (unitCost !== undefined) best.profit = argmax('expectedProfit');

  // Zona casi óptima: precios con >= 98% del valor máximo de la métrica objetivo
  // (ganancia si hay costo; si no, ingreso). Solo tiene sentido si el máximo es positivo.
  const metric = unitCost !== undefined ? 'expectedProfit' : 'expectedRevenue';
  const top = best[unitCost !== undefined ? 'profit' : 'revenue'][metric];
  const near = top > 0 ? points.filter(p => p[metric] >= top * 0.98) : [];
  const plateau = { metric, min: near.length ? near[0].price : null, max: near.length ? near[near.length - 1].price : null };

  return { points, best, plateau, runs };
}

module.exports = { runAbsSimulation, quickValidate, sweepPrices, summarizeWtp, UserAgent, createRng, shuffle };