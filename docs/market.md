# The market: segments, competition and features

Make the market less simple: skewed willingness to pay, segments, a competitor you must beat, and features that matter more or less.

## Realistic markets: lognormal and segments (`--distribution`, `--config`)

![Uniform, lognormal and segmented WTP distributions](markets.gif)

A uniform WTP says every price in the range is equally common. Real markets are lumpier: most customers pay around a typical price, and a few pay much more. Two options make the simulated market look more like yours:

- **`--distribution lognormal`**: right-skewed WTP. `--wtp MIN,MAX` is then read as the **5th and 95th percentiles** (so 90% of customers fall inside the range and a few sit far above it). Needs `MIN > 0`.
- **Segments** (`--distribution segmented`, defined in a `--config` JSON file): groups with their own size and WTP range, for example *price-sensitive*, *standard* and *premium*. Each segment can also set its own `toleranceMultiplier`, `featuresNeeded` and `distribution`. Shares are normalized, so they do not have to add up to 1.

`examples/market.json` (made-up numbers; replace them with what you know):

```json
{
  "_comment": "Example market with three customer segments. The numbers are made up: replace them with what you know about your customers.",
  "cost": 20,
  "fixedCost": 5000,
  "marketSize": 1000,
  "sweep": { "min": 20, "max": 100, "step": 10 },
  "segments": [
    { "name": "price-sensitive", "share": 0.5,  "wtpRange": [10, 35] },
    { "name": "standard",        "share": 0.35, "wtpRange": [30, 70] },
    { "name": "premium",         "share": 0.15, "wtpRange": [60, 150], "toleranceMultiplier": 1.5 }
  ]
}
```

```bash
node src/cli.js 49 --config examples/market.json --seed 1
```

```
Price: $49
Simulated WTP: segmented (3 segments)
PMF Score: 30%
Buy: 9 of 30 agents (maybe: 10, no-buy: 11)
Quality Score: 63.51%
By segment:
  price-sensitive       50% of market · 0.0% buy
  standard              35% of market · 36.4% buy
  premium               15% of market · 100.0% buy
Expected revenue per potential customer: $14.70
Expected profit per potential customer: $8.70 (unit margin $29.00)
Break-even: 173 units (unit margin $29.00, fixed cost $5,000.00)
```

- **`--config FILE.json`** accepts the same options as the flags (`price`, `tolerance`, `sweep: {min, max, step}`, `features`, `wtp`, `cost`, `fixedCost`, `marketSize`, `seed`, `runs`, `format`, `distribution`, ...). **Flags override the file**, and keys starting with `_` are ignored (use them for notes). Unknown keys are rejected so typos do not pass silently.
- Single-price and sweep modes print a **per-segment breakdown**, which is often the real insight: here the premium segment keeps buying at any price while the price-sensitive one never does, so the demand curve has a plateau instead of falling smoothly.
- In code: `wtpDistribution: 'lognormal' | 'segmented'` and `segments: [...]` work in `runAbsSimulation`, `quickValidate`, `runMonteCarlo` and `sweepPrices`; results include `segmentBreakdown`, and sweep points include `segments`.
- Default stays `uniform`, so existing results do not change. These distributions are still **your assumptions**: sensitivity analysis applies here too.

## Competition as a switching cost (`--switching-cost`)

Few customers start from zero: many already use an alternative (a competitor, a spreadsheet, an old habit). To move to you they pay your price **plus** the cost of switching (time, migration, retraining), and they stop paying for the alternative. Three options describe that:

- `--switching-cost N`: what it costs a customer to move to yours (in the same units as the price).
- `--incumbent-share S`: the fraction (0 to 1) who use an alternative today; the rest decide on price alone. Default 1 once `--switching-cost` is set.
- `--incumbent-price N`: what they stop paying for the alternative; it lowers the price they face (a price below it can even attract them).

Without them:

```bash
node src/cli.js 49 --seed 1 --agents 1000
```

```
Price: $49
PMF Score: 62.2%
Buy: 622 of 1000 agents (maybe: 353, no-buy: 25)
```

With 60% of the customers on an alternative and a $20 cost to move:

```bash
node src/cli.js 49 --seed 1 --agents 1000 --switching-cost 20 --incumbent-share 0.6
```

```
Price: $49
PMF Score: 37.3%
Buy: 373 of 1000 agents (maybe: 441, no-buy: 186)
Quality Score: 77.46%
Alternative: 60% of customers use one today; switching costs $20.00 → they face an effective price of $69.00 (the rest face $49.00)
  Using an alternative: 22.6% buy · others: 61.5% buy
Expected revenue per potential customer: $18.28
```

Those who use an alternative face an effective price of $69, so only 22.6% of them buy, against 61.5% of the others. Across a sweep, the best price falls from $48 to $42 and the profit per potential customer from $21.1 to $14.0 (`abs sweep 20 80 --step 2 --cost 15 --agents 100` with and without the flags).

- It works in every command (price, `--runs`, `sweep`, `--wtp-grid`, `check`) and in `--config` (`switchingCost`, `incumbentShare`, `incumbentPrice`). The result carries an `incumbentBreakdown` with both groups.
- The WTP draws are the same with or without these options, and the same people are on an alternative at every cost for a given seed, so comparing costs is clean.
- A scenario in `sensitivitySweep` can override them, which answers "what if switching is easier than I think?".
- In code: `runAbsSimulation({ price, switchingCost, incumbentShare, incumbentPrice, ... })`.
- It is a **cost to move**, not competitors that react: it does not model rival prices changing, features of the alternative, or customers who compare several options. If you can measure how many customers leave an alternative at a given price, `abs check` tells you whether the model agrees.

## Effect of features

Average PMF at **$49** (WTP $30–$80, 300 runs) depending on the features you offer, with 50% minimum coverage:

| Features offered | Average PMF |
|---|---|
| Only A | ~9% |
| A, B | ~33% |
| A, B, C | ~54% |
| A–D | ~62% |
| A–E, or declaring no features | ~62% (ceiling: price only) |

Since the result is random, **run it several times**, use `--seed` or raise `numAgents` before drawing conclusions. These numbers depend on the default WTP range ($30–$80): if you sell something more expensive or cheaper, adjust it with `--wtp MIN,MAX` (CLI) or `persona.wtpRange` / `wtpRange` (code). An invalid range (`min >= max`, negative) throws `RangeError`.

## Weighted features and must-haves (`--feature-weights`, `--must-have`)

By default every feature an agent needs counts the same. Real customers do not: one feature decides the purchase and another is nice to have. Two options (both need `--features`) describe that:

- `--feature-weights "Feature A=3,Feature B=1"`: how much each feature matters (default 1; 0 means irrelevant). The coverage an agent sees is weighted: if they need A (3) and B (1) and you offer only A, their coverage is 3/4, not 1/2.
- `--must-have "Feature D"`: a **deal-breaker**. An agent who needs a must-have you do not offer never buys, whatever the price.

```bash
node src/cli.js 40 --seed 1 --agents 2000 --features "Feature A,Feature B,Feature C"
```

```
Price: $40
Features: Feature A, Feature B, Feature C
PMF Score: 70.2%
Buy: 1404 of 2000 agents (maybe: 542, no-buy: 54)
```

If most customers will not look at you without D:

```bash
node src/cli.js 40 --seed 1 --agents 2000 --features "Feature A,Feature B,Feature C" --must-have "Feature D"
```

```
Price: $40
Features: Feature A, Feature B, Feature C
PMF Score: 32.85%
Buy: 657 of 2000 agents (maybe: 167, no-buy: 1176)
Quality Score: 66.92%
Must-have: Feature D (NOT offered)
```

- The result lists the must-haves (offered or not) and how many agents are lost to them (`featureBreakdown` in the json). Offering D removes the deal-breakers.
- Weights also feed the Quality Score. Without the options, results are identical to before.
- Names must be features that exist in the market (the five built-in ones, your persona's or segments' `featuresNeeded`, or the ones you offer); a typo is an error, not a silent zero.
- It works in every command (price, `--runs`, `sweep`, `--wtp-grid`, `check`) and in `--config` (`"featureWeights": { "Feature A": 3 }`, `"mustHave": ["Feature A"]`). In code: `runAbsSimulation({ featuresOffered, featureWeights, mustHave, ... })`.
- **Two optional decision rules** (both off by default; without them nothing changes):
  - `--wtp-by-coverage` (`coverageScalesWtp: true`): the product is worth `WTP x coverage` to each customer, so covering half of what they need makes it worth half. Without it, coverage only has to reach the minimum (50%) and then price decides. It needs `--features`. In the example above (WTP $40-$120, four features needed, price $80): 4 of 4 covered gives 50.4%, 3 of 4 gives 16.4% and 2 of 4 gives 0%; without the flag, 2, 3 and 4 of 4 all give 50.4%.
  - `--tolerance-pct N` (`tolerancePct: N`): the "maybe" band as a percentage over each customer's WTP, instead of the dollar `[tolerance]`. At price $130 over a WTP of $40-$120, `--tolerance-pct 30` marks as "maybe" the customers who would pay at least $100 (about a quarter of the market). It does not change who buys, only who falls in "maybe" and who in "no-buy".
- Weights and deal-breakers are **your assumption** about what customers value. If you can ask them (which feature would make you not buy?), put that in; otherwise it is another thing to verify.

## Which feature to build next (`abs impact`)

`abs impact <price> --features "A,B,C"` takes the features you offer today and measures what **adding each missing one** or **removing each one you have** would do to the share of buyers, so you can rank the roadmap. Every variant runs on the same simulated customers as the baseline (same seeds), so the differences are paired and the 95% interval is narrow.

```bash
node src/cli.js impact 40 --features "Feature A,Feature B,Feature C" --wtp 30,80 --seed 3
```

```
Feature impact at $40 (30 runs of 1,000 agents on the same customers)
Baseline: Feature A, Feature B, Feature C → PMF 68.8%
  Feature    Change  Buyers (pts)  95% interval       Revenue/customer
  Feature A  remove         -26.7  -27.2 to -26.2     -$10.67
  Feature B  remove         -26.6  -27.1 to -26.0     -$10.63
  Feature C  remove         -26.4  -26.9 to -25.9     -$10.57
  Feature D  add            +11.1  +10.8 to +11.4     +$4.43
  Feature E  add            +11.1  +10.8 to +11.4     +$4.43
Biggest gain: add Feature D (+11.1 points of buyers, PMF 79.8%).
Each feature is changed alone, on the same simulated customers; the effects of several changes do not simply add up.
```

The candidates are the five built-in features plus your persona's and segments' `featuresNeeded`. It honors `--feature-weights` and `--must-have`: if customers care more about D, or cannot live without it, it moves to the top:

```
Feature impact at $40 (30 runs of 1,000 agents on the same customers)
Baseline: Feature A, Feature B, Feature C → PMF 37.2%
  Feature    Change  Buyers (pts)  95% interval       Revenue/customer
  Feature D  add            +42.6  +42.0 to +43.2     +$17.05
  Feature E  add            +16.1  +15.7 to +16.4     +$6.43
  Feature B  remove         -13.4  -13.7 to -13.1     -$5.36
  Feature A  remove         -13.2  -13.6 to -12.8     -$5.28
  Feature C  remove         -13.2  -13.5 to -12.9     -$5.27
Biggest gain: add Feature D (+42.6 points of buyers, PMF 79.8%).
```

- `--runs N` (default 30) and `--agents N` (default 1000) set the precision; `--format json|csv` for scripts. A change inside the noise is marked `≈ 0`.
- Each feature is changed **alone**: adding two does not add up their individual effects.
- The ranking uses the weights and must-haves **you** assumed. If you can ask real customers which feature would make them not buy, put that in before trusting the order.
- In code: `featureImpact({ price, featuresOffered, ... })`.
