# abs: Valida tu Idea de Startup en 3 Minutos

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
</div>

---

## 🚨 El Problema (Que todo founder entiende)

> **"El 42% de las startups fallan porque no hay mercado para su producto"** - Harvard Business Review

> **No construyas algo que nadie quiere.** Ese es el riesgo número uno. Y el más costoso.

| Sin `abs` | Con `abs` |
|-----------|-----------|
| Construyes producto (3 meses) | Validas idea (3 minutos) |
| Descubres que nadie lo quiere | Ya sabes si valdrá la pena |
| Pierdes inversión | Ahorras tiempo/dinero |
| Cambio de rumbo tarde | Pivote temprano, barato |

---

## ✅ La Solución: `abs` en 3 Minutos

**abs** simula agentes (usuarios tipo) para decirte si tu idea tiene mercado **antes de escribir ni una línea de código.**

> **3 pasos, 1 comando, PMF Score inmediato.**

---

## ⚡ PMF Score al Instante

```text
¿A cuánto venderías tu producto? $49
¿Cuántas features esenciales tiene? 3
```

**Resultado al instante:**

```text
PMF Score: 57%   ← Rango medio
Quality Score: 82% ← Precio/Features calibrados
Targeting: 65%     ← Público correcto

⚠️ Prueba $50 para ver si mejora
```

### Interpretación para Founders:

| PMF Score | Significado | Acción |
|-----------|-------------|--------|
| **≥ 60%** | ✅ **Buen ajuste** | "Construye, ya valdrá la pena" |
| **40-59%** | ⚠️ **Rango medio** | "Ajustar precio o features" |
| **< 40%** | ❌ **Fuera de rango** | "Pivote o investigar más" |

---

## 🎯 ¿Para quién es? (Founder vs. Técnico)

| Perfil | ¿Programar? | Qué hace |
|--------|-------------|----------|
| **Fundador con idea** | **No** | Responde 3 preguntas, ve PMF Score |
| **CTO técnico** | Sí | Personaliza agentes y parámetros |
| **Inversionista** | Sí (solo leer) | Revisa métricas deep-dive |

---

## 🔢 Los 3 Pasos Sencillos

```text
Paso 1: Ingresar precio ($____)
Paso 2: Elegir features esenciales (____)
Paso 3: Ver PMF Score al instante
```

### Ejemplo Práctico:

```text
🟢 Ejemplo: App de Fitness
- Precio: $19/mes
- Features: 3 esenciales
- PMF Score: 89% ✅
- Acción: "Construye, ya valdrá la pena"

🟡 Ejemplo: SaaS B2B
- Precio: $99/mes
- Features: 5 features
- PMF Score: 35% ⚠️
- Acción: "Bájalo a $49 o agrega valor"

🔴 Ejemplo: Mercado Saturado
- Precio: $5/mes
- Features: 1 feature
- PMF Score: 12% ❌
- Acción: "Cambia de rumbo, diferente ángulo"
```

---

## 💡 ¿Por qué `abs` te ahorra meses?

| Sin `abs` | Con `abs` |
|-----------|-----------|
| Construyes producto (3 meses) | Validas idea (3 minutos) |
| Descubres que nadie lo quiere | Ya sabes si valdrá la pena |
| Pierdes inversión | Ahorras tiempo/dinero |
| Cambio de rumbo tarde | Pivote temprano, barato |

---

## 🧪 Prueba Ahora (Sin Instalar Nada)

```text
¿Tu idea valdría $49?
1. Ejecuta: node -e "require('abs-abm').quickValidate(49)"
2. Obtén: PMF Score: 57%
3. Decide: ¿Construyes o pivoteas?
```

---

## 📊 PMF Framework (Versión Founder)

| Etapa | `abs` mide... | ¿Cuándo estás listo? |
|-------|---------------|---------------------|
| **Problema** | ¿Duele lo suficiente? | < 2/10 |
| **Solución** | ¿Cubre lo necesario? | < 2 features |
| **PMF** | **¿Pagan lo que vale?** | **< 15% de desviación** |
| **Crecimiento** | ¿Compran repetidamente? | < 5% de error |
| **Retención** | ¿Se quedan? | < 2 meses desviación |

---

## 🎯 Para tu Startup (Cases Reales)

### ✅ Éxito: App de Fitness
```
Precio: $19/mes | Features: 3 esenciales | PMF Score: 89%
Acción: "Construye, ya valdrá la pena"
```

### ⚠️ Ajustar: SaaS B2B
```
Precio: $99/mes | Features: 5 features | PMF Score: 35%
Acción: "Bájalo a $49 o agrega más valor"
```

### ❌ Pivot: Mercado Saturado
```
Precio: $5/mes | Features: 1 feature | PMF Score: 12%
Acción: "Cambia de rumbo, diferente ángulo"
```

---

## 🛠️ Para Cuándo Necesites Programar

```javascript
// Si eres técnico o quieres integrar:

const { quickValidate } = require('abs-abm')

// Validar precio $49
const result = quickValidate(49)

// Resultado:
console.log('PMF Score:', result.pmfScore + '%')   // 57%
console.log('Buy:', result.buyCount, '/', result.totalAgents)  // 17 / 30
console.log('Price deviation (abs): $', result.avgPriceDeviation)  // $13.07
```

> *Capa técnica opcional. El fundador usa los 3 pasos arriba. El CTO usa este código.*

---

## 🚀 Empezar Hoy Mismo

```text
1. ¿A cuánto venderías tu producto? $____
2. ¿Cuántas features esenciales tiene? ___
3. Ejecuta: node -e "require('abs-abm').quickValidate($____)"
4. ¡Obtén tu PMF Score al instante!

¿Listo para validar tu idea sin construir nada?
```