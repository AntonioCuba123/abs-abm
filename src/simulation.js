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
  }
  
  /**
   * Evalúa la propuesta de la startup
   * @param {number} price - Precio de la propuesta
   * @param {Array} featuresOffered - Features que ofrece la startup
   */
  evaluateProposition(price, featuresOffered) {
    // CÁLCULO ABS: Desviación de precio
    this.priceDeviation = Math.abs(this.wtp - price);
    
    // CÁLCULO ABS: Desviación de features
    // Contamos features en común vs. necesarias
    const offeredSet = new Set(featuresOffered);
    const neededSet = new Set(this.featuresNeeded);
    const commonFeatures = [...neededSet].filter(x => offeredSet.has(x));
    const missingFeatures = [...neededSet].filter(x => !offeredSet.has(x));
    
    // Features deviation: cuántas features faltan + features extra normalizado
    this.featuresDeviation = missingFeatures.length + (featuresOffered.length - commonFeatures.length) * 0.5;
    
    // REGLA DE DECISIÓN: El agente compra si ambos abs están dentro de tolerancia
    const priceOk = this.priceDeviation <= this.tolerance;
    const featuresOk = this.featuresDeviation <= this.tolerance;
    
    if (priceOk && featuresOk) {
      this.decision = 'buy';
    } else if (this.priceDeviation <= this.tolerance * 2 || this.featuresDeviation <= this.tolerance * 2) {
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

/**
 * Ejecuta la simulación ABM `abs` con configuración de ICP (Ideal Customer Profile)
 * @param {object} [config={}] - Configuración de la simulación (opcional)
 * @param {object} [config.persona={}] - Perfil de cliente ideal (buyer persona)
 * @param {number} [config.price] - Precio a validar (en dólares)
 * @param {Array} [config.featuresOffered] - Features que ofrece la startup
 * @param {number} [config.numAgents=50] - Número de agentes a simular
 * @param {number} [config.tolerance=15] - Margen de error aceptable
 * @param {number} [config.seed] - Semilla opcional: con la misma semilla el resultado es idéntico entre corridas
 * @param {number[]} [config.wtpRange] - Rango de WTP [min, max]; tiene prioridad sobre persona.wtpRange
 * @param {number[]} [config.persona.wtpRange=[30, 80]] - Rango de WTP (Willingness to Pay) de tu ICP
 * @param {Array} [config.persona.featuresNeeded] - Features que tu ICP necesita obligatoriamente
 * @param {number} [config.persona.toleranceMultiplier=1.0] - Multiplicador de tolerancia para esta persona
 * @returns {object} Resultados del PMF con análisis de targeting
 */
function runAbsSimulation(config = {}) {
  // Aleatoriedad: reproducible si se da una semilla; Math.random en caso contrario
  const rng = config.seed !== undefined ? createRng(config.seed) : Math.random;

  // Quick mode defaults - valores por defecto para validación instantánea
  const defaultConfig = {
    price: config.price || 49,        // Precio típico SaaS
    featuresOffered: config.featuresOffered || ['Feature A', 'Feature B'], // Features básicas
    numAgents: config.numAgents || 50,       // 50 agentes = validación rápida
    // Prioridad: config.wtpRange > persona.wtpRange (ICP) > rango SaaS B2C por defecto
    wtpRange: config.wtpRange || config.persona?.wtpRange || [30, 80],
    tolerance: config.tolerance || 15        // Tolerancia moderada
  };
  
  const [wtpMin, wtpMax] = defaultConfig.wtpRange;
  if (!Number.isFinite(wtpMin) || !Number.isFinite(wtpMax) || wtpMin < 0 || wtpMin >= wtpMax) {
    throw new RangeError(`wtpRange inválido: [${defaultConfig.wtpRange}]. Debe ser [min, max] con 0 <= min < max`);
  }

  // Extender defaults con configuración de persona (ICP)
  const persona = {
    wtpRange: config.persona?.wtpRange || [30, 80],
    featuresNeeded: config.persona?.featuresNeeded,
    toleranceMultiplier: config.persona?.toleranceMultiplier !== undefined 
      ? config.persona.toleranceMultiplier 
      : 1.0
  };
  
  const {
    price,                  // Precio de la propuesta
    featuresOffered,        // Features que ofrece la startup
    numAgents = 50,         // Número de agentes (usuarios tipo)
    wtpRange = [20, 100],   // Rango de WTP
    tolerance = 15          // Tolerancia para abs deviations
  } = defaultConfig;
  
  // 1. INICIALIZAR Agentes (con configuración de ICP/buyer persona)
  const agents = [];
  const effectiveWtpRange = persona.featuresNeeded 
    // Si hay features específicas definidas para la persona, usamos ese rango de WTP
    ? wtpRange 
    : wtpRange;
  
  for (let i = 0; i < numAgents; i++) {
    // Generar WTP aleatorio dentro del rango (considerando la persona/segmento)
    const wtp = rng() * (effectiveWtpRange[1] - effectiveWtpRange[0]) + effectiveWtpRange[0];
    
    // Determinar features needed: si la persona tiene features definidas, usarlas;
    // Otherwise, features aleatorias típicas
    let featuresNeeded;
    if (persona.featuresNeeded && persona.featuresNeeded.length > 0) {
      // Usar las features definidas para esta persona/ICP
      featuresNeeded = [...persona.featuresNeeded];
      // Si se necesita más features, completamos con las posibles
      if (featuresNeeded.length < 2 + Math.floor(rng() * 3)) {
        const allPossibleFeatures = ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'];
        const shuffled = allPossibleFeatures.sort(() => 0.5 - rng());
        for (let j = 0; j < 2 + Math.floor(rng() * 3); j++) {
          if (!featuresNeeded.includes(shuffled[j])) {
            featuresNeeded.push(shuffled[j]);
          }
        }
      }
    } else {
      // Generar features needed aleatorias (número entre 2-5 features típicas)
      const numFeaturesNeeded = 2 + Math.floor(rng() * 3); // 2, 3, o 4 features
      const allPossibleFeatures = ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'];
      // Seleccionar features aleatorias sin repetir
      const shuffled = allPossibleFeatures.sort(() => 0.5 - rng());
      featuresNeeded = [];
      for (let j = 0; j < numFeaturesNeeded; j++) {
        featuresNeeded.push(shuffled[j]);
      }
    }
    
    // Tolerancia proporcional al WTP, multiplicada por el multiplier de la persona
    // Esto permite ajustar sensibilidad al precio por segmento de cliente
    const toleranceAgent = tolerance * (wtp / ((wtpRange[0] + wtpRange[1]) / 2)) * persona.toleranceMultiplier;
    
    const agent = new UserAgent(i, wtp, featuresNeeded, toleranceAgent);
    agents.push(agent);
  }
  
  // 2. EVALUACIÓN: Cada agente evalúa la propuesta
  let buyCount = 0;
  let maybeCount = 0;
  let noBuyCount = 0;
  let totalAbsPriceDeviation = 0;
  let totalAbsFeaturesDeviation = 0;
  
  for (const agent of agents) {
    agent.evaluateProposition(price, featuresOffered);
    
    totalAbsPriceDeviation += agent.priceDeviation;
    totalAbsFeaturesDeviation += agent.featuresDeviation;
    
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
  
  // Quality Score: qué tan "ajustadas" están las desviaciones (más bajo abs = mejor)
  const qualityScore = 100 - ((avgPriceDeviation + avgFeaturesDeviation) / 2);
  
  // Eficiencia: qué tan well targeting estamos (solo buyers vs. total)
  const targetingEfficiency = buyCount / numAgents;
  
  return {
    pmfScore: Math.round(pmfScore * 100) / 100, // Redondear a 2 decimals
    qualityScore: Math.round(qualityScore * 100) / 100,
    targetingEfficiency: Math.round(targetingEfficiency * 100) / 100,
    avgPriceDeviation: Math.round(avgPriceDeviation * 100) / 100,
    avgFeaturesDeviation: Math.round(avgFeaturesDeviation * 100) / 100,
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
      featuresDeviation: a.featuresDeviation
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
 * @param {string[]} [options.featuresOffered=['Core Feature','Basic Analytics']] - Features que ofreces
 * @param {number} [options.seed] - Semilla para resultados reproducibles
 * @returns {object} Resultado PMF instantáneo con análisis de targeting por persona
 */
function quickValidate(price, tolerance = 15, persona = {}, options = {}) {
  return runAbsSimulation({
    price: price,
    featuresOffered: options.featuresOffered && options.featuresOffered.length > 0
      ? options.featuresOffered
      : ['Core Feature', 'Basic Analytics'],
    numAgents: 30, // Menos agentes para aún más rápido
    tolerance: tolerance,
    persona: persona,
    seed: options.seed
  });
}

module.exports = { runAbsSimulation, quickValidate, UserAgent, createRng };