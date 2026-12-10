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
 * Ejecuta la simulación ABM `abs` con configuración rápida (quick mode)
 * @param {object} [config={}] - Configuración de la simulación (opcional)
 * @returns {object} Resultados del PMF
 */
function runAbsSimulation(config = {}) {
  // Quick mode defaults - valores por defecto para validación instantánea
  const defaultConfig = {
    price: config.price || 49,        // Precio típico SaaS
    featuresOffered: config.featuresOffered || ['Feature A', 'Feature B'], // Features básicas
    numAgents: config.numAgents || 50,       // 50 agentes = validación rápida
    wtpRange: config.wtpRange || [30, 80],   // WTP typical SaaS B2C
    tolerance: config.tolerance || 15        // Tolerancia moderada
  };
  
  const {
    price,                  // Precio de la propuesta
    featuresOffered,        // Features que ofrece la startup
    numAgents = 50,         // Número de agentes (usuarios tipo)
    wtpRange = [20, 100],   // Rango de WTP
    tolerance = 15          // Tolerancia para abs deviations
  } = defaultConfig;
  
  // 1. INICIALIZAR Agentes
  const agents = [];
  for (let i = 0; i < numAgents; i++) {
    // Generar WTP aleatorio dentro del rango
    const wtp = Math.random() * (wtpRange[1] - wtpRange[0]) + wtpRange[0];
    // Generar features needed aleatorias (número entre 2-5 features típicas)
    const numFeaturesNeeded = 2 + Math.floor(Math.random() * 3); // 2, 3, o 4 features
    const featuresNeeded = [];
    const allPossibleFeatures = ['Feature A', 'Feature B', 'Feature C', 'Feature D', 'Feature E'];
    // Seleccionar features aleatorias sin repetir
    const shuffled = allPossibleFeatures.sort(() => 0.5 - Math.random());
    for (let j = 0; j < numFeaturesNeeded; j++) {
      featuresNeeded.push(shuffled[j]);
    }
    // Tolerancia proporcional al WTP (usuarios con mayor WTP suelen tener más margen)
    const toleranceAgent = tolerance * (wtp / ((wtpRange[0] + wtpRange[1]) / 2));
    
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
 * @param {number} [tolerance] - Tolerancia opcional
 * @returns {object} Resultado PMF instantáneo
 */
function quickValidate(price, tolerance = 15) {
  return runAbsSimulation({
    price: price,
    featuresOffered: ['Core Feature', 'Basic Analytics'],
    numAgents: 30, // Menos agentes para aún más rápido
    tolerance: tolerance
  });
}

module.exports = { runAbsSimulation, quickValidate, UserAgent };