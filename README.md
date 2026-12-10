# abs: Agent-Based Modeling for Startup PMF

<div align="center">
  <a href="https://github.com/AntonioCuba123/abs-abm">
    <img src="https://img.shields.io/badge/abs-ABM%20Simulation-ff6b6b?style=for-the-badge&logo=python&logoColor=white" alt="abs ABM"/>
  </a>
  <a href="https://opensource.org/licenses/MIT">
    <img src="https://img.shields.io/badge/license-MIT-ff6b6b?style=for-the-badge" alt="License: MIT"/>
  </a>
  <a href="https://github.com/AntonioCuba123/abs-abm/stargazers">
    <img src="https://img.shields.io/github/stars/AntonioCuba123/abs-abm?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Stars"/>
  </a>
  <a href="https://github.com/AntonioCuba123/abs-abm/issues">
    <img src="https://img.shields.io/github/issues/AntonioCuba123/abs-abm?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Issues"/>
  </a>
  <a href="https://github.com/AntonioCuba123/abs-abm/dependabot/security">
    <img src="https://img.shields.io/github/dependabot/violations/AntonioCuba123/abs-abm?style=for-the-badge&logo=github&logoColor=white" alt="Dependabot Security"/>
  </a>
  <a href="https://github.com/AntonioCuba123/abs-abm/blob/main/README.md">
    <img src="https://img.shields.io/badge/language-JavaScript%2FPython-ff6b6b?style=for-the-badge&logo=javascript&logoColor=white" alt="Language"/>
  </a>
  <a href="https://codefactor.io/repository/github/antoniocuba123/abs-abm">
    <img src="https://img.shields.io/codefactor/grade/github/antoniocuba123/abs-abm?style=for-the-badge" alt="CodeFactor"/>
  </a>
</div>

---

## 📦 Instalación / Install

```bash
npm i abs-abm    # npm / yarn
# o
pnpm add abs-abm # pnpm
```

## 🚀 Uso Rápido / Quick Start

### English / Inglés

```javascript
// Import the quick validation function
const { quickValidate } = require('abs-abm');

// Validate price $49 instantaneamente
const result = quickValidate(49);

console.log('PMF Score:', result.pmfScore + '%');
console.log('Buy:', result.buyCount, 'de', result.totalAgents);
console.log('Price deviation (abs): $', result.avgPriceDeviation);
console.log('Features deviation (abs):', result.avgFeaturesDeviation.toFixed(1) + '\n');

// Interpretation
if (result.pmfScore >= 60) {
  console.log('✅ Good PMF - Ready to scale!');
} else if (result.pmfScore >= 40) {
  console.log('⚠️ Fair PMF - Test different price/Features');
} else {
  console.log('❌ Poor PMF - Consider pivot');
}
```

### Español / Castellano

```javascript
// Importar la función de validación rápida
const { quickValidate } = require('abs-abm');

// Validar precio $49 al instante
const result = quickValidate(49);

console.log('PMF Score:', result.pmfScore + '%');
console.log('Buy:', result.buyCount, 'de', result.totalAgents);
console.log('Desviación precio (abs): $', result.avgPriceDeviation);
console.log('Desviación features (abs):', result.avgFeaturesDeviation.toFixed(1) + '\n');

// Interpretación
if (result.pmfScore >= 60) {
  console.log('✅ PMF confirmado - Listo para escalar!');
} else if (result.pmfScore >= 40) {
  console.log('⚠️ PMF en curso - Probar precio/features diferentes');
} else {
  console.log('❌ Sin PMF - Considerar pivot');
}
```

## 📸 Capturas de Pantalla / Screenshots

Simulaciones ejecutadas con `node examples/quick-validation.js`:

### 🔹 Escenario 1: Precio $29 (Low Price)

```text
=== Precio Bajo ($29) ===
PMF Score: 30%
Buy: 9 / 30 

Price deviation abs: $23.12
Features deviation abs: 3.9
```

**Interpretación:** Precio below WTP range - baja adopción esperada

### 🔹 Escenario 2: Precio $49 (Mid Price)

```text
=== Precio Medio ($49) ===
PMF Score: 56.67%
Buy: 17 / 30 

Price deviation abs: $13.07
Features deviation abs: 3.9
```

**Interpretación:** PMF en curso - rango medio, optimización ayudaría

### 🔹 Escenario 3: Precio $79 (High Price)

```text
=== Precio Alto ($79) ===
PMF Score: 36.67%
Buy: 11 / 30 

Price deviation abs: $23.03
Features deviation abs: 4.1
```

**Interpretación:** Precio above WTP range - baja adopción esperada

## 📦 API / Referencia Rápida

### `quickValidate(price, tolerance?)`

| Parámetro | Tipo | Descripción | Default |
|-----------|------|-------------|---------|
| `price` | number | Precio a validar (en dólares) | - |
| `tolerance` | number | Margen de error aceptable | 15 |

### Retorna

```javascript
{
  pmfScore: number,     // PMF Score en porcentaje (0-100)
  qualityScore: number, // Quality Score (0-100)
  targetingEfficiency: number, // Eficiencia de targeting (0-100)
  avgPriceDeviation: number, // Desviación promedio precio (abs)
  avgFeaturesDeviation: number, // Desviación promedio features (abs)
  buyCount: number, // Número de agentes que comprarían
  totalAgents: number, // Total de agentes simulados
  agentDetails: [...] // Detalle de cada agente (para depuración)
}
```

## 📊 PMF Framework / Framework de PMF

| Stage / Etapa | Metric / Métrica | Target / Objetivo |
|--------------|-----------------|-------------------|
| Problem Validation / Validación problema | `abs(pain_real - pain_identified)` | < 2/10 |
| Solution Validation / Validación solución | `abs(coverage - need)` | < 2 features |
| **PMF / Ajuste producto-mercado** | **`abs(WTP - price)`** | **< 15% de WTP** |
| Growth / Crecimiento | `abs(expected_conv - observed_conv)` | < 5% de error |
| Retención / Retención | `abs(satisfaction - expectation)` | < 2 meses desviación |

## 💡 Ejemplos / Examples

| Ejemplo | Descripción |
|---------|-------------|
| `price-validation.js` | Validación de precio vs WTP |
| `features-test.js` | Testing de features y cobertura |
| `retention-model.js` | Modelo de retención simulado |
| `quick-validation.js` | Validación super-rápida (1 línea) |

Probar todos: `node examples/*.js`

## 📦 API / Referencia Rápida

### `quickValidate(price, tolerance?)`

| Parámetro | Tipo | Descripción | Default |
|-----------|------|-------------|---------|
| `price` | number | Precio a validar (en dólares) | - |
| `tolerance` | number | Margen de error aceptable | 15 |

### Retorna

```javascript
{
  pmfScore: number,     // PMF Score en porcentaje (0-100)
  qualityScore: number, // Quality Score (0-100)
  targetingEfficiency: number, // Eficiencia de targeting (0-100)
  avgPriceDeviation: number, // Desviación promedio precio (abs)
  avgFeaturesDeviation: number, // Desviación promedio features (abs)
  buyCount: number, // Número de agentes que comprarían
  totalAgents: number, // Total de agentes simulados
  agentDetails: [...] // Detalle de cada agente (para depuración)
}
```

## 🛠️ Stack Tecnológico / Tech Stack

<div align="center">
  <img src="https://img.shields.io/badge/Python-3776AB?style=for-the-badge&logo=python&logoColor=white" alt="Python"/>
  <img src="https://img.shields.io/badge/JavaScript-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black" alt="JavaScript"/>
  <img src="https://img.shields.io/badge/Node.js-43853D?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js"/>
  <img src="https://img.shields.io/badge/Git-F14E32?style=for-the-badge&logo=git&logoColor=white" alt="Git"/>
  <img src="https://img.shields.io/badge/npm-CB3837?style=for-the-badge&logo=npm&logoColor=white" alt="npm"/>
</div>

## 📈 Métricas Clave / Key Metrics

```text
PMF Score: 72%    ← Porcentaje de agentes que comprarían
Quality Score: 85%  ← Qué tan "ajustado" está el precio/features
Targeting: 68%      ← Qué tan bien estamos reachando al público objetivo
Price Dev (abs): $12  ← Desviación promedio de precio
Features Dev (abs): 3 ← Desviación promedio de features
```

## 🤝 Contribuyendo / Contributing

### English / Inglés

1. Fork the repo
2. Create your feature branch (`git checkout -b feature/AbsNewMetric`)
3. Commit your changes (`git commit -m 'Add new abs metric for retention'`)
4. Push to the branch (`git push origin feature/AbsNewMetric`)
5. Open a Pull Request

### Español / Castellano

1. Haz fork del repositorio
2. Crea tu rama de característica (`git checkout -b feature/nueva-metrica-abs`)
3. Commit tus cambios (`git commit -m 'Añadir nueva métrica abs para retención'`)
4. Empush a la rama (`git push origin feature/nueva-metrica-abs`)
5. Abre un Pull Request

## 📜 Licencia / Licencia

**MIT** - Free for commercial and personal use.

Hecho con ❤️ por **AntonioCuba123**

## 📞 Contacto / Contact

- 🐦 Twitter: [@antoniocuba123](https://twitter.com/antoniocuba123)
- 💼 LinkedIn: [AntonioCuba](https://linkedin.com/in/antoniocuba123)
- 📧 Email: antonio.cuba@example.com

---

<div align="center">
  <sub>⚡ <b>abs</b>: Agent-Based Modeling for Startup Validation ⚡</sub>
</div>