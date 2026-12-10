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
node src/cli.js 49 --cost 20                         # con tu costo unitario: ganancia esperada
node src/cli.js 49 --seed 42                         # resultado reproducible
node src/cli.js sweep 20 100 --cost 20               # curva de precios y precio óptimo
```

(Con `npm link` puedes usar `abs 49` directamente.)

Ejemplo (`--seed 8`; sin `--seed` el resultado varía en cada corrida):

```
Precio: $49
PMF Score: 63.33%
Buy: 19 de 30 agentes (maybe: 10, no-buy: 1)
Quality Score: 77.83%
Ingreso esperado por cliente potencial: $31.03
(Semilla 8: el resultado es reproducible)
```

Con `--cost 20` añade la ganancia: `Ganancia esperada por cliente potencial: $18.37 (margen unitario $29.00)`.

Con la misma semilla el resultado es siempre el mismo (p. ej. `--seed 42` → `PMF Score: 46.67%`, `Buy: 14 de 30`).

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

// Con tu costo unitario: añade expectedProfit (ganancia por cliente potencial)
quickValidate(49, 15, {}, { unitCost: 20, seed: 8 }).expectedProfit; // 18.37

// Barrido de precios: curva promedio y precio óptimo por ingreso y por ganancia
const { sweepPrices } = require('./src/simulation');
const { points, best, plateau } = sweepPrices({ minPrice: 20, maxPrice: 100, step: 10, unitCost: 20 });
best.profit.price; // 50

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

> **Features:** si no indicas `featuresOffered`, solo se evalúa el precio. Si las indicas, cuentan: un agente solo compra si, además de poder pagar, tu producto **cubre al menos el 50%** de las features que necesita (`minFeatureCoverage`, entre 0 y 1). Los agentes necesitan features llamadas `Feature A` … `Feature E` (o las de `persona.featuresNeeded`), así que usa esos nombres para que coincidan. `featuresOffered: []` significa que no ofreces ninguna: con la cobertura mínima por defecto (0.5) el PMF es 0 (con `minFeatureCoverage: 0` las features se ignoran y vuelve a depender solo del precio).

### Resultados reproducibles

Sin `seed`, cada corrida usa `Math.random()` y el resultado cambia. Con `seed` (entero) se usa un generador con semilla: la misma semilla da exactamente el mismo resultado, útil para comparar escenarios o documentar un caso.

---

## Cómo funciona

Cada agente tiene un WTP, una lista de features que necesita y una tolerancia. Compara con tu propuesta:

- **Precio**: el agente puede pagarlo si `precio ≤ WTP`. Un precio por debajo de su WTP nunca desalienta la compra. El **sobreprecio** es `max(0, precio − WTP)`.
- **Cobertura de features** = fracción de las features que el agente necesita y que tú ofreces (0–1).
- **Decisión**:
  - `buy`: puede pagar el precio **y** la cobertura es ≥ `minFeatureCoverage` (0.5 por defecto; sin `featuresOffered` no se evalúa).
  - `maybe`: no cumple del todo pero está cerca: sobreprecio ≤ 2× su tolerancia **y** cobertura ≥ la mitad de la exigida.
  - `no-buy`: precio muy por encima de su WTP, o faltan demasiadas features.

## Qué devuelve

| Campo | Significado |
|---|---|
| `pmfScore` | % de agentes que compran (0–100) |
| `qualityScore` | **0–100**: qué tan cerca está tu propuesta de lo que el cliente espera. Promedia el ajuste de precio (`1 − \|WTP − precio\| / max(WTP, precio)`) y, si declaraste features, la cobertura. 100 = precio igual al WTP y todo cubierto. Un precio muy bajo también lo reduce: deja dinero sobre la mesa |
| `targetingEfficiency` | compradores / total, en escala **0–1** |
| `avgPriceDeviation`, `avgFeaturesDeviation` | desviaciones promedio (en dólares y en nº de features; informativas) |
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
| $44 | ~72% | 53–93% | ~$32 |
| $49 | ~62% | 40–90% | ~$30 |
| $50 | ~60% | 33–80% | ~$30 |
| $79 | ~2% | 0–10% | ~$2 |
| $99 | 0% | 0% | $0 |

Con estos valores por defecto el ingreso esperado por agente es máximo (y casi plano) entre **$38 y $44** (≈ $32), aunque a $30 todos compran. Es un efecto del modelo (WTP uniforme de $30 a $80), no una predicción de mercado.

### Ingreso, ganancia y precio óptimo

El resultado incluye `expectedRevenue = precio × compradores / agentes` (por cliente potencial, compren o no). Si indicas tu costo unitario (`unitCost` / `--cost`), añade `expectedProfit = (precio − costo) × compradores / agentes`.

Maximizar el ingreso y maximizar la ganancia dan **precios distintos**: cuanto mayor es el costo, más conviene subir el precio, porque cada venta que pierdes te quita más margen del que ahorras. Con los valores por defecto (WTP $30–$80), el precio que más ganancia da, medido sobre 200 corridas, es:

| Costo unitario | Precio óptimo | Rango con ≥98% de la ganancia máxima | Ganancia por cliente potencial |
|---|---|---|---|
| $0 | ~$40 | $34–$44 | ~$32 |
| $10 | ~$44 | $40–$49 | ~$24 |
| $20 | ~$51 | $47–$54 | ~$18 |
| $30 | ~$54 | $53–$56 | ~$12.5 |

Con un costo de $20, vender a $15 pierde $5 por venta aunque compre el 100%: el CLI lo avisa. Estos óptimos dependen del rango de WTP que supongas (para este rango uniforme equivalen a ≈ `(WTP máximo + costo) / 2`), así que úsalos para comparar escenarios, no como un precio garantizado.

### Barrido de precios: `abs sweep`

En vez de probar precios uno a uno, barre un rango, promedia varias corridas por precio y marca el óptimo:

```bash
node src/cli.js sweep 20 100 --step 10 --cost 20
```

```
Barrido de precios $20–$100 · 9 precios · 100 corridas × 30 agentes · WTP $30–$80 · costo $20.00

  Precio     PMF   Ingreso  Ganancia  Barra: ganancia
     $20  100.0%    $20.00     $0.00
     $30  100.0%    $30.00    $10.00  ██████████████
     $40   80.2%    $32.07    $16.03  ██████████████████████   ◀ ingreso máx
     $50   58.9%    $29.45    $17.67  ████████████████████████ ◀ ganancia máx
     $60   39.2%    $23.54    $15.69  █████████████████████
     $70   19.2%    $13.44     $9.60  █████████████
     $80    0.0%     $0.00     $0.00
     $90    0.0%     $0.00     $0.00
    $100    0.0%     $0.00     $0.00

Precio que maximiza el ingreso:  $40  ($32.07 por cliente potencial)
Precio que maximiza la ganancia: $50  ($17.67 por cliente potencial)
Zona casi óptima (≥98% del máximo de ganancia): $50–$50
(Semilla base 1: el barrido es reproducible)
```

- Cada precio se simula con **las mismas semillas** (100 corridas por defecto, `--runs`), así la curva es suave y comparable, y el resultado es reproducible (`--seed` cambia la semilla base).
- Acepta `--wtp`, `--features`, `--cost` y `--step` (por defecto el rango dividido en 20 pasos; máximo 500 precios).
- Sin `--cost` optimiza el ingreso; con `--cost`, la ganancia (y muestra también el precio que maximiza el ingreso para que veas la diferencia).
- Avisa si el óptimo cae en un **extremo** del rango (amplíalo) o si **ningún precio** deja ganancia positiva.
- En código: `sweepPrices({ minPrice, maxPrice, step, runs, seed, unitCost, wtpRange, featuresOffered, persona })` devuelve `{ points, best, plateau }`.

### Efecto de las features

PMF promedio a **$49** (WTP $30–$80, 300 corridas) según las features que ofreces, con cobertura mínima del 50%:

| Features ofrecidas | PMF promedio |
|---|---|
| Solo A | ~9% |
| A, B | ~33% |
| A, B, C | ~54% |
| A–D | ~62% |
| A–E, o no declarar features | ~62% (techo: solo precio) |

Como el resultado es aleatorio, **ejecuta varias veces**, usa `--seed` o sube `numAgents` antes de sacar conclusiones. Estos números dependen del rango de WTP por defecto ($30–$80): si vendes algo más caro o más barato, ajústalo con `--wtp MIN,MAX` (CLI) o `persona.wtpRange` / `wtpRange` (código). Un rango inválido (`min >= max`, negativo) lanza `RangeError`.

### Limitaciones del modelo

- Los agentes son sintéticos e independientes; el WTP sigue una distribución uniforme en el rango que indiques.
- La tolerancia crece con el WTP del agente (los que más pagan son más flexibles).
- Los agentes necesitan features del catálogo `Feature A` … `Feature E` (o las de tu `persona`); no hay semántica de features reales.
- Es una herramienta para explorar escenarios, no un sustituto de hablar con clientes.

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

Comprueba la forma del resultado, que el PMF promedio ronde el 60% a $50, sea 100% a $5 y ~0% a $99, y que **nunca suba al subir el precio** (promedia muchas corridas para no depender del azar), que la misma semilla reproduzca el resultado, que las features afecten el PMF (más features nunca lo bajan; exigir más cobertura nunca lo sube) que el rango de WTP se respete y se valide, que `no-buy` crezca con el precio, que el `qualityScore` quede siempre entre 0 y 100 que el mezclado de features sea uniforme, que ingreso y ganancia esperados cuadren, que el precio óptimo suba con el costo, que el barrido sea reproducible y su curva de PMF nunca suba con el precio, y que las entradas inválidas (`price`, `numAgents`, `tolerance`, `unitCost`) se rechacen.

## Licencia y conducta

[MIT](https://opensource.org/licenses/MIT) · [Código de conducta](CODE_OF_CONDUCT.md)
