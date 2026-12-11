# Concepts: agents, decisions and results

How the synthetic customers decide, what a result contains and how to read the PMF Score.

## Meet the agents

The simulation creates **synthetic customers**. Each one has a **willingness to pay (WTP)**, a few **features they need** and a **tolerance** for paying a little more than they would like. When you propose a price (and, optionally, features), every agent decides:

- 🟢 **Buy**: your price is at or below their WTP, and you cover enough of the features they need.
- 🟡 **Maybe**: slightly over their budget, or missing some features, but close.
- 🔴 **No-buy**: too expensive, or too many features missing.

The share of agents who buy is the **PMF Score**. Multiply by the price and you get **revenue**; subtract your costs and you get **profit**. Move the price and watch the market react: that is the animation at the top of the [README](../README.md) (999 agents, one real run of the engine, each one evaluated at every price; the three cards follow individual agents). A single group of agents is noisy, which is why the tool averages many groups and shows you the spread (P10/P50/P90).

## How it works

![Flow from assumptions to the best price, and a table of agents deciding](how-it-works.gif)

Each agent has a WTP, a list of features they need and a tolerance. They compare these with your proposal:

- **Price**: the agent can afford it if `price ≤ WTP`. A price below their WTP never discourages buying. **Overpay** is `max(0, price − WTP)`.
- **Feature coverage** = fraction of the features the agent needs that you offer (0–1).
- **Decision**:
  - `buy`: can afford the price **and** coverage is ≥ `minFeatureCoverage` (0.5 by default; without `featuresOffered` it is not evaluated).
  - `maybe`: does not fully qualify but is close: overpay ≤ 2× their tolerance **and** coverage ≥ half of the required one.
  - `no-buy`: price far above their WTP, or too many features missing.

## Reproducible results

Without `seed`, each run uses `Math.random()` and the result changes. With `seed` (an integer) a seeded generator is used: the same seed gives exactly the same result, useful for comparing scenarios or documenting a case.

---

## What it returns

| Field | Meaning |
|---|---|
| `pmfScore` | % of agents who buy (0–100) |
| `qualityScore` | **0–100**: how close your proposal is to what the customer expects. Averages the price fit (`1 − \|WTP − price\| / max(WTP, price)`) and, if you declared features, the coverage. 100 = price equal to WTP and everything covered. A very low price also reduces it: you leave money on the table |
| `targetingEfficiency` | buyers / total, on a **0–1** scale |
| `avgPriceDeviation`, `avgFeaturesDeviation` | average deviations (in dollars and in number of features; informational) |
| `buyCount`, `maybeCount`, `noBuyCount`, `totalAgents` | counts |
| `agentDetails` | detail of the first 10 agents |

## How to read the PMF Score

The PMF Score is the **% of agents who can afford your price** (and are not left without features). It falls as the price rises, so a high PMF at a very low price does **not** mean a good business: also compare the **expected revenue** (`price × PMF`).

Rough reference at your target price:

- **≥ 60%**: most of your segment can afford it
- **40–59%**: middle zone; try another price
- **< 40%**: few can afford it; review price or segment

With the default values (`quickValidate`, WTP $30–$80, tolerance 15), the average PMF measured over 300 runs is:

| Price | Average PMF | Observed range | Expected revenue per agent |
|---|---|---|---|
| $5 – $29 | 100% | 100% | = price |
| $44 | ~72% | 53–93% | ~$32 |
| $49 | ~62% | 40–90% | ~$30 |
| $50 | ~60% | 33–80% | ~$30 |
| $79 | ~2% | 0–10% | ~$2 |
| $99 | 0% | 0% | $0 |

With these defaults the expected revenue per agent peaks (and is almost flat) between **$38 and $44** (≈ $32), even though at $30 everyone buys. This is an effect of the model (uniform WTP from $30 to $80), not a market prediction.
