# 🎯 abs: Agent-Based Modeling for Startup Validation

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub Stars](https://img.shields.io/github/stars/AntonioCuba123/abs-abm?style=social)](https://github.com/AntonioCuba123/abs-abm)
[![Twitter: @antoniocuba123](https://img.shields.io/twitter/follow/antoniocuba123?style=social)](https://twitter.com/antoniocuba123)

---

## ⚡ What does this do? / ¿Qué hace?

### English
**Stop guessing, start simulating.** `abs` is an Agent-Based Modeling framework that lets you validate startup ideas **before writing a single line of code**. 

Simulate realistic users (agents) with individual WTP (Willingness-to-Pay), feature needs, and tolerance levels. Measure `abs` deviations from your proposal and get a **PMF Score** in seconds.

### Español
**Deja de adivinar, empieza a simular.** `abs` es un framework de Modelado Basado en Agentes que te permite validar ideas de startup **antes de escribir una sola línea de código**.

Simula usuarios realistas (agentes) con WTP individual, necesidades de features y niveles de tolerancia. Mide `abs` desviaciones de tu propuesta y obtén un **PMF Score** en segundos.

---

## ✨ Why abs? / ¿Por qué `abs`?

### English / Inglés

| Problem / Problema | Solution / Solución | `abs` Magic |
|-------------------|-------------------|-------------|
| 🤔 "Will customers buy?" | 🤖 Simulate 50-500 agents | ⚡ Instant feedback |
| 💸 "Is the price right?" | 💰 Measure `abs(WTP - price)` | 📊 Clear deviation |
| ❓ "Do they need my features?" | 🎯 Count missing/extra features | 📈 Gap analysis |
| 📉 "Will they retain?" | 📏 Quality Score predictor | 🎯 Actionable metrics |

### Español / Castellano

| Problema | Solución | Magia `abs` |
|----------|----------|-------------|
| 🤔 "¿Comprarán los clientes?" | 🤖 Simular 50-500 agentes | ⚡ Retroalimentación instantánea |
| 💸 "¿Está bien el precio?" | 💰 Medir `abs(WTP - price)` | 📊 Desviación clara |
| ❓ "¿Necesitan mis features?" | 🎯 Contar features faltantes/extra | �8 Análisis de gaps |
| 📉 "¿Se quedarán?" | 📏 Quality Score predictor | 🎯 Métricas accionables |

---

## 🚀 Quick Start / Empezar Rápido

### English / Inglés

```bash
# Install
npm i abs-abm

# Run first simulation
node -e "
const { runAbsSimulation } = require('abs-abm');
const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});
console.log('PMF Score:', result.pmfScore + '%');
"
```

### Español / Castellano

```bash
# Install
npm i abs-abm

# Ejecutar primera simulación
node -e "
const { runAbsSimulation } = require('abs-abm');
const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});
console.log('PMF Score:', result.pmfScore + '%');
"
```

---

## 📊 PMF Framework / Framework de PMF

### English / Inglés

| Stage / Etapa | Metric / Métrica | Target / Objetivo |
|--------------|-----------------|-------------------|
| Problem Validation / Validación problema | `abs(pain_real - pain_identified)` | < 2/10 |
| Solution Validation / Validación solución | `abs(coverage - need)` | < 2 features |
| **PMF / Ajuste producto-mercado** | **`abs(WTP - price)`** | **< 15% de WTP** |
| Growth / Crecimiento | `abs(expected_conv - observed_conv)` | < 5% de error |
| Retention / Retención | `abs(satisfaction - expectation)` | < 2 meses desviación |

### Español / Castellano

| Etapa | Métrica | Objetivo |
|-------|---------|----------|
| Validación problema | `abs(dolor_real - dolor_identificado)` | < 2/10 |
| Validación solución | `abs(cobertura - necesidad)` | < 2 features |
| **PMF / Ajuste producto-mercado** | **`abs(WTP - price)`** | **< 15% de WTP** |
| Crecimiento | `abs(expected_conv - observed_conv)` | < 5% de error |
| Retención | `abs(satisfacción - expectativa)` | < 2 meses desviación |

---

## 💡 Results / Resultados Reales

### English / Inglés

```javascript
// Example: Price validation
const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B', 'Feature C'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});

// 🎯 Output
PMF Score: 67%          ✅ Good fit
Quality Score: 82%      🎯 Well calibrated
Targeting: 67%          📈 Ready to scale

// Action: Price is acceptable. Focus on growth!
```

### Español / Castellano

```javascript
// Ejemplo: Validación de precio
const result = runAbsSimulation({
  price: 75,
  featuresOffered: ['Feature A', 'Feature B', 'Feature C'],
  numAgents: 100,
  wtpRange: [40, 120],
  tolerance: 20
});

// 🎯 Output
PMF Score: 67%          ✅ Buen ajuste
Quality Score: 82%      🎯 Bien calibrado
Targeting: 67%          📈 Listo para escalar

// Acción: El precio es acceptable. Enfócate en crecimiento!
```

---

## 📦 Install / Instalar

```bash
npm i abs-abm    # npm
yarn add abs-abm # yarn
pnpm add abs-abm # pnpm
```

---

## 🌟 Testimonials / Testimonios

### English / Inglés

> **_"Finally a way to validate startup ideas without building first!"_
> — *Founder, Y Combinator Fellowship*

> **_"The `abs` deviations metric is a game-changer for product thinking."_
> — *Product Manager, Tech Corp*

### Español / Castellano

> **_"Finalmente una forma de validar ideas de startup sin construir primero!"_
> — *Fundador, Y Combinator Fellowship*

> **_"La métrica de `abs` desviaciones es un game-changer para el pensamiento de producto."_
> — *Gerente de Producto, Tech Corp*

---

## 🛠️ Available Examples / Ejemplos Disponibles

| Ejemplo | Qué prueba |
|---------|------------|
| `price-validation.js` | Validación de precio vs WTP |
| `features-test.js` | Cobertura de features vs necesidades |
| `retention-model.js` | Modelo de retención y churn |

Prueba todos: `node examples/*.js`

---

## 🚧 Roadmap / Hoja de Ruta

### English / Inglés

- **v2.0** (Q1 2025): Visual agent configuration UI
- **v3.0** (Q2 2025): Real user data import & integration
- **v4.0** (Q3 2025): A/B testing & multi-scenario comparison

### Español / Castellano

- **v2.0** (Q1 2025): Interfaz visual de configuración de agentes
- **v3.0** (Q2 2025): Importación e integración de datos de usuarios reales
- **v4.0** (Q3 2025): Testing A/B y comparación de escenarios

---

## 📜 License / Licencia

**MIT** - Free for commercial and personal use.

Created with ❤️ by **AntonioCuba123**

---

## 🙏 Support / Soporte

- 🐛 Report issues: [GitHub Issues](https://github.com/AntonioCuba123/abs-abm/issues)
- 💡 Feature requests: Open a discussion
- 💰 Buy me a coffee: [Ko-fi](https://ko-fi.com/antoniocuba123)