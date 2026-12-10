# Demo Video Script: abs ABM para Validación de Startup (1 minuto)

## Scene 1: Introducción (0:00-0:05)
**Visual:** Titulo en pantalla: "abs: Validando Startups con ABM"
**Audio:** "Hoy voy a validar una idea de startup en menos de un minuto usando simulación basada en agentes..."

## Scene 2: Ejecución rápida (0:05-0:20)
**Visual:** Terminal mostrando comando Node.js
**Code:**
```bash
git clone https://github.com/AntonioCuba123/abs-abm && cd abs-abm
```
**Audio:** "Primero clono el repositorio..."

**Code:**
```javascript
const { quickValidate } = require('./src/simulation');
const result = quickValidate(49);
console.log('PMF Score:', result.pmfScore + '%');
```
**Audio:** "Ejecuto validación rápida con precio $49..."

## Scene 3: Resultados (0:20-0:35)
**Visual:** Pantalla con los resultados formateados
**Output:**
```
PMF Score: 56.67%
Buy: 17 de 30
Price deviation abs: $13.07
Features deviation abs: 3.9
```
*(Salida de ejemplo: el resultado es aleatorio y varía en cada corrida.)*
**Audio:** "Obtengo mi PMF Score de 56.67%... con 17 de 30 agentes interesados..."

## Scene 4: Interpretación (0:35-0:45)
**Visual:** Flechas y comentarios en pantalla
**Texto en pantalla:**
- "✅ PMF en curso"
- "⚠️ Probar precio $50"
- "📊 Desviación de $13"
**Audio:** "Está en el rango medio... voy a probar con $50 para ver si mejora..."

## Scene 5: Conclusión (0:45-1:00)
**Visual:** Volver al título del proyecto
**Code:**
```bash
# Probar con otro precio
quickValidate(50)
```
**Audio:** "Y con $50 tendríamos mejor PMF. Así de fácil validamos ideas antes de construir."

**Texto final:** "abs en GitHub: github.com/AntonioCuba123/abs-abm"
**Audio:** "Prueben abs y eviten construir algo que nadie quiere."