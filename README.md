# abs: Agent-Based Modeling for Startup Product-Market-Fit

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub stars](https://img.shields.io/github/stars/AntonioCuba123/abs-abm?style=social)](https://github.com/AntonioCuba123/abs-abm)
[![Twitter](https://img.shields.io/badge/Twitter-@antoniocuba123-blue?style=flat-square)](https://twitter.com/antoniocuba123)

## 🚀 What it does

Simula agentes de usuarios tipo que evalúan tu idea de startup a través del funnel de Product-Market Fit, usando **`abs()`** para medir desviaciones y brechas en cada etapa.

## ✨ Features

- 🧠 **Agentes simulados** con perfiles de WTP, features y tolerancia
- 📊 **Métricas `abs`** en precio, features, retención y más
- 🎯 **PMF Score** calculado automáticamente
- 💻 **Fácil de usar** - Copiar, pegar, ejecutar
- 🔧 **Extensible** - Agrega tus propios agentes y métricas

## 🛠️ Quick Start

```bash
# Install
npm install abs-abm

# Run example
node examples/price-validation.js

# Or use directly in browser
# <script src="dist/abs-abm.js"></script>
```

## 📈 PMF Framework

| Etapa | Métrica `abs` | Objetivo |
|-------|--------------|----------|
| Validación problema | `abs(dolor_real - dolor_identificado)` | < 2/10 |
| Validación solución | `abs(cobertura - necesidad)` | < 2 features |
| PMF | `abs(WTP - precio)` | < 15% de WTP |
| Crecimiento | `abs(conv_esperada - conv_observada)` | < 5% de error |
| Retención | `abs(satisfacción - expectativa)` | < 2 meses desviación |

## 🚀 Ejemplo en 3 líneas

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
```

## 📦 Install

```bash
npm i abs-abm
```

## 🤝 Contributing

Ver `CONTRIBUTING.md`. Ideas bienvenidas para nuevas métricas `abs`, tipos de agentes o integraciones con herramientas de startup.

## 📜 License

MIT - Free for commercial and personal use.
