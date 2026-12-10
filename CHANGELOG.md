# Changelog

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
