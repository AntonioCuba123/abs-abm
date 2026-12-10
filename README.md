# abs-abm: Valida el precio de tu idea antes de construirla

[![CI](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml/badge.svg)](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml)

Simulación basada en agentes (ABM) que estima un **PMF Score** para un precio y un conjunto de features. Sin dependencias, solo Node.js.

> ⚠️ **Es una simulación didáctica, no un estudio de mercado.** Los agentes son sintéticos: su disposición a pagar (WTP) es aleatoria, por defecto entre $30 y $80. Úsalo para explorar cómo reacciona un mercado hipotético al precio, no para decidir por ti.

## Demo

![Demo de abs-abm: comando, PMF por precio y por features](abs-abm.gif)

▶ [Ver la versión completa en video (38 s)](abs-abm.mp4)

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
node src/cli.js 49                                   # precio
node src/cli.js 49 20                                # precio y tolerancia
node src/cli.js 49 --features "Feature A,Feature B"  # tus features
node src/cli.js 150 --wtp 100,300                    # tu cliente paga entre $100 y $300
node src/cli.js 49 --seed 42                         # resultado reproducible
```

(Con `npm link` puedes usar `abs 49` directamente.)

Salida típica (sin `--seed` varía en cada corrida; es estocástico):

```
Precio: $49
PMF Score: 56.67%
Buy: 17 de 30 agentes (maybe: 13, no-buy: 0)
Quality Score: 93.3%
(Resultado estocástico: varía entre corridas; usa --seed N para fijarlo)
```

Con `--seed 42` el resultado siempre es el mismo (`PMF Score: 60%`, `Buy: 18 de 30`).

### Desde código

```js
const { quickValidate, runAbsSimulation } = require('./src/simulation');

// Validación rápida: 30 agentes. quickValidate(precio, tolerancia, persona, opciones)
const r = quickValidate(49);
console.log(r.pmfScore, r.buyCount, r.qualityScore);

// Con tus features y una semilla para resultados reproducibles
quickValidate(49, 15, {}, { featuresOffered: ['Feature A', 'Feature B'], seed: 42 });

// Con el rango de WTP de tu cliente (por defecto $30–$80)
quickValidate(150, 15, { wtpRange: [100, 300] });

// Control total: tamaño de muestra y cliente ideal (ICP)
runAbsSimulation({
  price: 49,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  tolerance: 15,
  seed: 42,                       // opcional
  persona: {
    wtpRange: [30, 80],
    featuresNeeded: ['Feature A'],
    toleranceMultiplier: 1.0
  }
});
```

> **Features:** si no indicas `featuresOffered`, solo se evalúa el precio. Si las indicas, cuentan: un agente solo compra si, además de poder pagar, tu producto **cubre al menos el 50%** de las features que necesita (`minFeatureCoverage`, entre 0 y 1). Los agentes necesitan features llamadas `Feature A` … `Feature E` (o las de `persona.featuresNeeded`), así que usa esos nombres para que coincidan. `featuresOffered: []` significa que no ofreces ninguna (PMF 0).

### Resultados reproducibles

Sin `seed`, cada corrida usa `Math.random()` y el resultado cambia. Con `seed` (entero) se usa un generador con semilla: la misma semilla da exactamente el mismo resultado, útil para comparar escenarios o documentar un caso.

---

## Cómo funciona

Cada agente tiene un WTP, una lista de features que necesita y una tolerancia. Compara con tu propuesta:

- **Precio**: el agente puede pagarlo si `precio ≤ WTP`. Un precio por debajo de su WTP nunca desalienta la compra. El **sobreprecio** es `max(0, precio − WTP)`.
- **Desviación de precio** (solo métrica de ajuste, para `qualityScore`) = `|WTP − precio|`
- **Cobertura de features** = fracción de las features que el agente necesita y que tú ofreces (0–1)
- **Desviación de features** (solo métrica de ajuste, para `qualityScore`) = features que faltan + 0.5 × features ofrecidas que no necesita
- **Decisión**: `buy` si puede pagar el precio y la cobertura de features es ≥ `minFeatureCoverage` (0.5 por defecto; sin `featuresOffered` no se evalúa); `maybe` si el sobreprecio o la desviación de features están dentro de 2× tolerancia; `no-buy` en otro caso (en la práctica `no-buy` casi no ocurre, ver limitaciones).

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

El PMF Score es el **% de agentes que pueden pagar tu precio** (y no se quedan sin features). Baja al subir el precio, así que un PMF alto con un precio muy bajo **no** significa buen negocio: compara también el **ingreso esperado** (`precio × PMF`).

Referencia orientativa a tu precio objetivo:

- **≥ 60%**: la mayoría de tu segmento puede pagarlo
- **40–59%**: zona media; prueba otro precio
- **< 40%**: pocos pueden pagarlo; revisa precio o segmento

Con los valores por defecto (`quickValidate`, WTP $30–$80, tolerancia 15), el PMF promedio medido sobre 300 corridas es:

| Precio | PMF promedio | Rango observado | Ingreso esperado por agente |
|---|---|---|---|
| $5 – $29 | 100% | 100% | = precio |
| $44 | ~71% | 47–90% | ~$31 |
| $49 | ~63% | 30–83% | ~$31 |
| $50 | ~60% | 27–83% | ~$30 |
| $79 | ~2% | 0–13% | ~$2 |
| $99 | 0% | 0% | $0 |

Con estos valores por defecto el ingreso esperado por agente es máximo alrededor de **$40** (≈ $32), aunque a $30 todos compran. Es un efecto del modelo (WTP uniforme de $30 a $80), no una predicción de mercado.

### Efecto de las features

PMF promedio a **$49** (WTP $30–$80, 300 corridas) según las features que ofreces, con cobertura mínima del 50%:

| Features ofrecidas | PMF promedio |
|---|---|
| Solo A | ~10% |
| A, B | ~41% |
| A, B, C | ~56% |
| A–D | ~62% |
| A–E, o no declarar features | ~62% (techo: solo precio) |

Como el resultado es aleatorio, **ejecuta varias veces**, usa `--seed` o sube `numAgents` antes de sacar conclusiones. Estos números dependen del rango de WTP por defecto ($30–$80): si vendes algo más caro o más barato, ajústalo con `--wtp MIN,MAX` (CLI) o `persona.wtpRange` / `wtpRange` (código). Un rango inválido (`min >= max`, negativo) lanza `RangeError`.

### Limitaciones conocidas

- **`no-buy` casi nunca ocurre**: la regla `maybe` se cumple si el sobreprecio *o* la desviación de features están en 2× tolerancia, y esta última casi siempre lo está.
- **`qualityScore` no está acotado** (puede ser negativo con precios muy alejados del WTP) porque suma dólares con conteos de features.
- El mezclado de features de los agentes no es uniforme (la `Feature E` sale menos que la `A`).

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

Comprueba la forma del resultado, que el PMF promedio ronde el 60% a $50, sea 100% a $5 y ~0% a $99, y que **nunca suba al subir el precio** (promedia muchas corridas para no depender del azar), que la misma semilla reproduzca el resultado, que las features afecten el PMF (más features nunca lo bajan; exigir más cobertura nunca lo sube) y que el rango de WTP se respete y se valide.

## Licencia y conducta

[MIT](https://opensource.org/licenses/MIT) · [Código de conducta](CODE_OF_CONDUCT.md)
