# Changelog

## 2.3.0

### Nuevo
- **Calibración con datos reales**: `--wtp-file FILE.csv` (+ `--wtp-col`, `--smooth`) y la opción `wtpSamples` / `wtpSmoothing` de la API. Los agentes remuestrean respuestas reales de "¿cuál es lo máximo que pagarías?" en lugar de usar un rango uniforme supuesto. Funciona en el modo de precio único y en `abs sweep`.
- `parseWtpCsv()` (`src/data.js`): una columna o varias (coma, `;` o tabulador), encabezado opcional, símbolos de moneda, BOM, comentarios `#`; las filas no numéricas se cuentan y se avisan.
- `summarizeWtp()` exportada. Avisos con menos de 20 respuestas; error con menos de 5.
- `examples/wtp-survey.csv`: datos **sintéticos** de ejemplo.

## 2.2.0

### Nuevo
- **`abs sweep <min> <max>`** (CLI) y **`sweepPrices()`** (API): barrido de precios con promedio de varias corridas por precio (mismas semillas en todos los precios), curva de PMF/ingreso/ganancia, precio óptimo por ingreso y por ganancia, y zona casi óptima (≥98% del máximo).
- Opciones del barrido: `--step`, `--runs`, además de `--wtp`, `--features`, `--cost` y `--seed`.
- Avisos cuando el óptimo cae en un extremo del rango o ningún precio deja ganancia.
- El CLI ahora tiene `--help` con subcomandos y opciones.
- Los precios del barrido conservan la precisión de las entradas (soporta precios y pasos sub-centavo) y el aviso de extremo se evalúa sobre el último precio realmente evaluado.

## 2.1.0

### Nuevo
- **Economía**: el resultado incluye `expectedRevenue` (por cliente potencial). Con `unitCost` (API) o `--cost` (CLI) añade `expectedProfit`, y el CLI avisa si el precio es menor que el costo.
- Documentado cómo el precio óptimo sube con el costo (tabla en el README).

### Cambios
- **Validación de entradas**: `price`, `numAgents` y `tolerance` deben ser números > 0 (`numAgents` entero) y `unitCost` >= 0; si no, `RangeError`. Antes, valores como `numAgents: 0` o `price: 0` se sustituían en silencio por el valor por defecto.
- Documentación de `featuresOffered: []` aclarada (PMF 0 solo con cobertura mínima > 0).

## 2.0.0

Cambios que **modifican los resultados** respecto a 1.x.

### Modelo
- **Regla de precio**: un agente compra si `precio ≤ WTP`. Antes se usaba `|WTP − precio| ≤ tolerancia`, que penalizaba precios *bajos* (a $30 con clientes de WTP $80–$100 no compraba nadie y el PMF a $5 era 0%).
- **Features**: ahora afectan al PMF. Compra solo quien además tiene cubierta al menos `minFeatureCoverage` (0.5 por defecto) de las features que necesita. Si no declaras `featuresOffered`, solo se evalúa el precio.
- **`no-buy` real**: `maybe` = sobreprecio ≤ 2× tolerancia y cobertura ≥ la mitad de la exigida; el resto es `no-buy`. El PMF no cambia por esto.
- **`qualityScore` acotado** a 0–100 (desviación de precio relativa y cobertura de features).
- **Mezclado uniforme** (Fisher-Yates) de features; antes `sort(() => 0.5 - rng())` favorecía a las primeras.
- `quickValidate` ya no usa por defecto `Core Feature` / `Basic Analytics` (no existían en el catálogo de los agentes).
- `persona.wtpRange` ahora se respeta (antes se ignoraba). `wtpRange` inválido lanza `RangeError`.

### Nuevo
- `seed` para resultados reproducibles (`runAbsSimulation`, `quickValidate`, `--seed`).
- `featuresOffered` y `seed` como 4.º argumento de `quickValidate`.
- CLI (`src/cli.js`, `bin: abs`) con `--features`, `--wtp` y `--seed`.
- `minFeatureCoverage`; `featuresCoverage` por agente en `agentDetails`.
- Tests que promedian muchas corridas, CI en GitHub Actions (Node 18/20/22), demo en GIF y video.

## 1.0.0
Versión inicial.
