# abs: Agent-Based Modeling for Startup PMF

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub stars](https://img.shields.io/github/stars/AntonioCuba123/abs-abm?style=social)](https://github.com/AntonioCuba123/abs-abm)

---

## 📖 What it does / ¿Qué hace?

**English:** Simulates type-user agents to evaluate your startup idea through the Product-Market Fit funnel, using `abs()` to measure deviations and gaps at each stage.

**Español:** Simula agentes de usuarios tipo para evaluar tu idea de startup a través del funnel de Product-Market Fit, usando `abs()` para medir desviaciones y brechas en cada etapa.

---

## ✨ Features / Características

### English / Inglés:

- 🧠 **Simulated agents** with WTP, features, and tolerance profiles
- 📊 **`abs` metrics** for price, features, retention, and more
- 🎯 **PMF Score** calculated automatically
- 💻 **Easy to use** - Copy, paste, run
- 🔧 **Extensible** - Add your own agents and metrics
- 📈 **Multi-stage funnel** validation from problem validation to retention

### Español / Castellano:

- 🧠 **Agentes simulados** con perfiles de WTP, features y tolerancia
- 📊 **Métricas `abs`** para precio, features, retención y más
- 🎯 **PMF Score** calculado automáticamente
- 💻 **Fácil de usar** - Copiar, pegar, ejecutar
- 🔧 **Extensible** - Agrega tus propios agentes y métricas
- 📈 **Validación en varias etapas** del funnel desde validación de problema hasta retención

---

## 🛠️ Quick Start / Guía Rápida

### English / Inglés:

```bash
npm install abs-abm
node examples/price-validation.js
```

### Español / Castellano:

```bash
npm install abs-abm
node examples/price-validation.js
```

---

## 📈 PMF Framework / Framework de PMF

| Stage / Etapa | `abs` Metric / Métrica `abs` | Target / Objetivo |
|--------------|-----------------------------|-------------------|
| Problem Validation / Validación problema | `abs(pain_real - pain_identified)` | < 2/10 |
| Solution Validation / Validación solución | `abs(coverage - need)` | < 2 features |
| PMF / Ajuste producto-mercado | `abs(WTP - price)` | < 15% de WTP |
| Growth / Crecimiento | `abs(expected_conv - observed_conv)` | < 5% de error |
| Retention / Retención | `abs(satisfaction - expectation)` | < 2 meses desviación |

---

## 🚀 Ejemplo Rápido / Quick Example

### English / Inglés:

```javascript
const { runAbsSimulation } = require('abs-abm');

const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});

console.log(`PMF Score: ${result.pmfScore}%`);
if (result.pmfScore >= 60) {
  console.log("✅ PMF confirmed - Ready to scale!");
}
```

### Español / Castellano:

```javascript
const { runAbsSimulation } = require('abs-abm');

const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});

console.log(`PMF Score: ${result.pmfScore}%`);
if (result.pmfScore >= 60) {
  console.log("✅ PMF confirmado - Listo para escalar!");
}
```

---

## 📦 Install / Instalar

```bash
npm i abs-abm
```

---

## 🤝 Contributing / Contribuir

English: Ideas, issues, and pull requests welcome! Add new `abs` metrics, agent types, or integrations.

Español: ¡Ideas, issues y pull requests son bienvenidos! Agrega nuevas métricas `abs`, tipos de agentes o integraciones.

---

## 📜 License / Licencia

MIT - Free for commercial and personal use.

---

## 🌟 Roadmap / Hoja de Ruta

### English / Inglés:

- v2.0: Visual interface for agent configuration
- v3.0: Integration with real user data import
- v4.0: Multi-scenario comparison and A/B testing

### Español / Castellano:

- v2.0: Interfaz visual para configuración de agentes
- v3.0: Integración con importación de datos de usuarios reales
- v4.0: Comparación de escenarios y testing A/B

---

## 🚀 Ejemplos Disponibles / Available Examples

1. **price-validation.js** - Validación de precio (ya incluido)
2. **features-test.js** - Testing de features y cobertura
3. **retention-model.js** - Modelo de retención simulado

Prueba todos los ejemplos: `node examples/*.js`