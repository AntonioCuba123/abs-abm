# Demo Video Script: abs ABM for Startup Validation (1 minute)

## Scene 1: Introduction (0:00-0:05)
**Visual:** On-screen title: "abs: Validating Startups with ABM"
**Audio:** "Today I'm going to validate a startup idea in under a minute using agent-based simulation..."

## Scene 2: Quick run (0:05-0:20)
**Visual:** Terminal showing a Node.js command
**Code:**
```bash
git clone https://github.com/AntonioCuba123/abs-abm && cd abs-abm
```
**Audio:** "First I clone the repository..."

**Code:**
```javascript
const { quickValidate } = require('./src/simulation');
const result = quickValidate(49);
console.log('PMF Score:', result.pmfScore + '%');
```
**Audio:** "I run a quick validation at a $49 price..."

## Scene 3: Results (0:20-0:35)
**Visual:** Screen with the formatted results
**Output:**
```
PMF Score: 56.67%
Buy: 17 of 30
Price deviation abs: $13.07
Features deviation abs: 3.9
```
*(Sample output: the result is random and varies on every run.)*
**Audio:** "I get my PMF Score of 56.67%... with 17 of 30 agents interested..."

## Scene 4: Interpretation (0:35-0:45)
**Visual:** Arrows and comments on screen
**On-screen text:**
- "✅ PMF in progress"
- "⚠️ Try a $50 price"
- "📊 $13 deviation"
**Audio:** "It's in the middle range... I'll try $50 to see if it improves..."

## Scene 5: Conclusion (0:45-1:00)
**Visual:** Back to the project title
**Code:**
```bash
# Try another price
quickValidate(50)
```
**Audio:** "And at $50 we would get a better PMF. That's how easy it is to validate ideas before building."

**Closing text:** "abs on GitHub: github.com/AntonioCuba123/abs-abm"
**Audio:** "Try abs and avoid building something nobody wants."
