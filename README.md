# abs-abm: Valida el precio de tu idea antes de construirla

Simulación basada en agentes (ABM) que estima un **PMF Score** para un precio y un conjunto de features. Sin dependencias, solo Node.js.

> ⚠️ **Es una simulación didáctica, no un estudio de mercado.** Los agentes son sintéticos: su disposición a pagar (WTP) es aleatoria, por defecto entre $30 y $80. Úsalo para explorar cómo reacciona un mercado hipotético al precio, no para decidir por ti.

## Demo (32 s)

<video src="https://github.com/AntonioCuba123/abs-abm/raw/main/abs-abm.mp4" controls muted width="720"></video>

▶ Si no se reproduce aquí, [abre el video](abs-abm.mp4).

---

## Instalación

El paquete **aún no está publicado en npm**. Clona el repo:

```bash
git clone https://github.com/AntonioCuba123/abs-abm
cd abs-abm
```

Requiere Node.js 14+ (usa `?.`).

## Uso rápido

### Desde la terminal

```bash
node src/cli.js 49          # o: npm link && abs 49
node src/cli.js 49 20       # precio y tolerancia
```

Salida típica (varía en cada corrida, es estocástico):

```
Precio: $49
PMF Score: 56.67%
Buy: 17 de 30 agentes (maybe: 13, no-buy: 0)
Quality Score: 91.2%
```

### Desde código

```js
const { quickValidate, runAbsSimulation } = require('./src/simulation');

// Validación rápida: 30 agentes, features fijas ('Core Feature', 'Basic Analytics')
const r = quickValidate(49);
console.log(r.pmfScore, r.buyCount, r.qualityScore);

// Con tus features, tamaño de muestra y cliente ideal (ICP)
const res = runAbsSimulation({
  price: 49,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  tolerance: 15,
  persona: {
    wtpRange: [30, 80],
    featuresNeeded: ['Feature A'],
    toleranceMultiplier: 1.0
  }
});
```

> `quickValidate(price, tolerance, persona)` **no recibe features**. Si quieres probar las tuyas, usa `runAbsSimulation`.

---

## Cómo funciona

Cada agente tiene un WTP, una lista de features que necesita y una tolerancia. Compara con tu propuesta:

- **Desviación de precio** = `|WTP − precio|`
- **Desviación de features** = features que faltan + 0.5 × features ofrecidas que no necesita
- **Decisión**: `buy` si ambas desviaciones están dentro de su tolerancia; `maybe` si alguna está dentro de 2× tolerancia; `no-buy` en otro caso.

## Qué devuelve

| Campo | Significado |
|---|---|
| `pmfScore` | % de agentes que compran (0–100) |
| `qualityScore` | `100 − promedio de desviaciones`; más alto = propuesta más ajustada |
| `targetingEfficiency` | compradores / total, en escala **0–1** |
| `avgPriceDeviation`, `avgFeaturesDeviation` | desviaciones promedio |
| `buyCount`, `maybeCount`, `noBuyCount`, `totalAgents` | conteos |
| `agentDetails` | detalle de los primeros 10 agentes |

## Cómo leer el PMF Score

Referencia orientativa:

- **≥ 60%**: la propuesta encaja con la mayoría de los agentes
- **40–59%**: zona media; prueba otro precio o features
- **< 40%**: poco encaje; revisa precio o propuesta

Con los valores por defecto (`quickValidate`, WTP $30–$80, tolerancia 15), el PMF promedio medido sobre 300 corridas es:

| Precio | PMF promedio | Rango observado |
|---|---|---|
| $5 – $19 | 0% | 0% |
| $29 | ~19% | 3–43% |
| $44 | ~53% | 30–80% |
| $49 | ~58% | 37–83% |
| $50 | ~59% | 27–83% |
| $79 | ~35% | 10–57% |
| $99 | ~5% | 0–17% |

Como el resultado es aleatorio, **ejecuta varias veces** o sube `numAgents` antes de sacar conclusiones. Estos números dependen del rango de WTP por defecto; cámbialo con `persona.wtpRange` para tu segmento.

## Ejemplos

```bash
node examples/price-validation.js   # validación de precio
node examples/features-test.js      # comparación de features
node examples/quick-validation.js   # varios precios con quickValidate
node examples/retention-model.js    # satisfacción/retención
node test-heterogeneous.js          # tipos de usuario heterogéneos (script independiente)
```

## Tests

```bash
npm test
```

Comprueba la forma del resultado y que el PMF promedio sea medio a $50 y casi nulo en extremos (promedia 300 corridas para no depender del azar).

## Licencia y conducta

[MIT](https://opensource.org/licenses/MIT) · [Código de conducta](CODE_OF_CONDUCT.md)
