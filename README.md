# abs-abm: Rehearse your price before you launch

[![CI](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml/badge.svg)](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml)

![You are about to launch: $19 leaves money on the table, $99 means nobody buys, $49 is a gut feeling. What if you could rehearse the market first?](docs/story-1-problem.gif)

## The problem

Price is the cheapest thing to change in theory and one of the most expensive to get wrong in practice. Too low and everyone buys while you leave money on the table. Too high and nobody buys, and you find out *after* you built the product. Most of the time the number comes from a gut feeling, because the alternatives are slow: surveys take weeks, and A/B tests need customers you do not have yet.

**abs-abm** lets you rehearse the market first. It is for a **new idea**, for a **running business** that wants to raise, lower or launch something, and for **small businesses** (a cafe, a workshop, a professional service). No dependencies, just Node.js.

![999 synthetic customers turn green, amber or red as the price moves; the buyers send coins to the register](docs/story-2-agents.gif)

## Meet the agents

The simulation creates **synthetic customers**. Each one has a **willingness to pay (WTP)**, a few **features they need** and a **tolerance** for paying a little more than they would like. When you propose a price (and, optionally, features), every agent decides:

- 🟢 **Buy**: your price is at or below their WTP, and you cover enough of the features they need.
- 🟡 **Maybe**: slightly over their budget, or missing some features, but close.
- 🔴 **No-buy**: too expensive, or too many features missing.

The share of agents who buy is the **PMF Score**. Multiply by the price and you get **revenue**; subtract your costs and you get **profit**. Move the price and watch the market react: that is the animation above (999 agents, one real run of the engine, each one evaluated at every price; the three cards follow individual agents). A single group of agents is noisy, which is why the tool averages many groups and shows you the spread (P10/P50/P90).

![Terminal running abs sweep with a unit cost, a fixed cost and a market size: a table of prices with buyers, profit, break-even units and the probability of recovering the investment](docs/story-3-run.gif)

## What you get today

The recording above is the real output of one command. From the terminal or as a library you can:

- **Sweep prices** and find the best one for **revenue** and for **profit** (they are usually different): [`abs sweep`](#price-sweep-abs-sweep).
- **Include your economics**: unit cost, fixed cost, market size, with **break-even units** and the **probability of recovering the investment**: [fixed costs](#fixed-costs-and-break-even---fixed-cost---market-size).
- **See the spread**, not just an average: P10 / P50 / P90 across simulated groups of customers: [spread](#spread-p10--p50--p90---runs).
- **Model a realistic market**: right-skewed WTP and customer segments: [lognormal and segments](#realistic-markets-lognormal-and-segments---distribution---config).
- **Calibrate with your own survey answers** instead of an assumed range: [`--wtp-file`](#calibrate-with-your-real-data---wtp-file).
- **Test which features matter**: [effect of features](#effect-of-features).
- **Pipe the results** as `json` or `csv`, and get reproducible runs with `--seed`.

> ⚠️ **This is a tool for exploring scenarios, not a market study.** Customers are synthetic and their willingness to pay is **your assumption** (or your survey), not measured behavior: $30–$80 by default. If you know your market, adjust the range (`--wtp`); if not, treat the results as hypotheses to check with real customers. See [For your business](#for-your-business-use-cases).

**Jump to:** [Installation](#installation) · [Quick start](#quick-start) · [Use cases](#for-your-business-use-cases) · [How it works](#how-it-works) · [Reference](#what-it-returns)

---

## Installation

![Terminal: clone the repository and run the tests](docs/install.gif)

The package is **not published on npm yet**. Clone the repo:

```bash
git clone https://github.com/AntonioCuba123/abs-abm
cd abs-abm
```

Requires Node.js 14+ (uses `?.`).

## Quick start

### From the terminal

![Terminal: evaluating a price of $49](docs/quickstart-terminal.gif)

```bash
node src/cli.js 49                                   # price
node src/cli.js 49 20                                # price and tolerance
node src/cli.js 49 --features "Feature A,Feature B"  # your features
node src/cli.js 150 --wtp 100,300                    # your customers pay between $100 and $300
node src/cli.js 49 --cost 20                         # with your unit cost: expected profit
node src/cli.js 49 --seed 42                         # reproducible result
node src/cli.js sweep 20 100 --cost 20               # price curve and optimal price
node src/cli.js 49 --runs 200 --cost 20 --seed 1     # P10/P50/P90 across 200 simulated cohorts
node src/cli.js 49 --cost 20 --fixed-cost 5000 --market-size 1000   # break-even and net profit
node src/cli.js --config examples/market.json        # market segments from a JSON file
node src/cli.js sweep 20 100 --cost 20 --format csv  # machine-readable output (also json)
```

(With `npm link` you can use `abs 49` directly.)

Example (`--seed 8`; without `--seed` the result varies on every run):

```
Price: $49
PMF Score: 63.33%
Buy: 19 of 30 agents (maybe: 10, no-buy: 1)
Quality Score: 77.83%
Expected revenue per potential customer: $31.03
(Seed 8: the result is reproducible)
```

With `--cost 20` it adds the profit: `Expected profit per potential customer: $18.37 (unit margin $29.00)`.

With the same seed the result is always the same (e.g. `--seed 42` → `PMF Score: 46.67%`, `Buy: 14 of 30`).

### From code

![Terminal: calling quickValidate from Node and reading the result](docs/quickstart-code.gif)

```js
const { quickValidate, runAbsSimulation } = require('./src/simulation');

// Quick validation: 30 agents. quickValidate(price, tolerance, persona, options)
const r = quickValidate(49);
console.log(r.pmfScore, r.buyCount, r.qualityScore);

// With your features and a seed for reproducible results
quickValidate(49, 15, {}, { featuresOffered: ['Feature A', 'Feature B'], seed: 42 });

// With your customers' WTP range (default $30–$80)
quickValidate(150, 15, { wtpRange: [100, 300] });

// With your unit cost: adds expectedProfit (profit per potential customer)
quickValidate(49, 15, {}, { unitCost: 20, seed: 8 }).expectedProfit; // 18.37

// Price sweep: average curve and optimal price by revenue and by profit
const { sweepPrices } = require('./src/simulation');
const { points, best, plateau } = sweepPrices({ minPrice: 20, maxPrice: 100, step: 10, unitCost: 20 });
best.profit.price; // 50

// Full control: sample size and ideal customer profile (ICP)
runAbsSimulation({
  price: 49,
  featuresOffered: ['Feature A', 'Feature B'],
  numAgents: 100,
  tolerance: 15,
  seed: 42,                       // optional
  persona: {
    wtpRange: [30, 80],
    featuresNeeded: ['Feature A'],
    toleranceMultiplier: 1.0
  }
});
```

> **Features:** if you don't pass `featuresOffered`, only price is evaluated. If you do, they count: an agent only buys if, besides being able to pay, your product **covers at least 50%** of the features they need (`minFeatureCoverage`, between 0 and 1). Agents need features named `Feature A` … `Feature E` (or those in `persona.featuresNeeded`), so use those names so they match. `featuresOffered: []` means you offer none: with the default minimum coverage (0.5) the PMF is 0 (with `minFeatureCoverage: 0` features are ignored and it depends on price alone again).

### Reproducible results

![The same seed gives the same PMF; without a seed each run differs](docs/reproducible.gif)

Without `seed`, each run uses `Math.random()` and the result changes. With `seed` (an integer) a seeded generator is used: the same seed gives exactly the same result, useful for comparing scenarios or documenting a case.

---

## For your business: use cases

### The input that matters most: the WTP range

![Profit curves for three WTP ranges with different best prices](docs/wtp-range.gif)

The result depends mostly on **how much you believe your customers are willing to pay** (`--wtp MIN,MAX`). A practical way to set it: the price below which nobody would hesitate and the price above which almost nobody would buy (for example from what they pay today, what your competition charges, or what you have heard from customers).

Real example: a cafe selling a menu at $8, with a cost of $3 per menu.

```bash
node src/cli.js sweep 5 15 --step 1 --wtp 5,15 --cost 3
```

```
   Price     PMF   Revenue    Profit  Bar: profit
      $7  80.2%     $5.61     $3.21  ██████████████████████   ◀ max revenue
      $8  69.2%     $5.54     $3.46  ███████████████████████
      $9  58.9%     $5.30     $3.53  ████████████████████████ ◀ max profit
     $10  49.9%     $4.99     $3.49  ████████████████████████
(…)
Near-optimal zone (≥98% of max profit): $9–$10
```

How to read it: going from $8 to $9 gives **~2% more profit** (3.46 → 3.53) but drops the share of customers who buy from 69% to 59%. Profit is almost flat between $8 and $10: **there is no clear reason to raise the price**, and losing customers can cost you loyalty that the model does not measure.

**Always check with a sensitivity analysis**: repeat with a narrower and a wider WTP range and see whether the conclusion changes.

| WTP assumption | Profit-optimal price |
|---|---|
| $6–$12 (more price-sensitive customers) | $7 |
| $5–$15 | $9 |
| $4–$18 (customers who pay more) | $11 |

If the optimum moves that much, **do not decide with the simulator**: use it to pick 2 or 3 prices and test them with real customers (a week at each price, or a limited offer).

### Check against reality: does the simulation agree with what happened? (`abs check`)

![A real conversion of 15.5% against the simulated 58-66%, and the WTP that would explain it](docs/check.gif)

Once you have run an offer, tell the simulator what really happened: how many of the people who **saw the price** bought. It simulates many groups of that same size under your WTP assumption and places your real result among them.

```bash
node src/cli.js check 49 --buyers 31 --total 200
```

```
Check at $49: 31 of 200 bought (15.5%, 95% interval 11.1%–21.2%)
Simulated: 61.8% on average; 200 cohorts of 200 people range 58.0%–66.5% (P10–P90) · WTP $30–$80

✘ Mismatch: your real conversion is below almost every simulated cohort (percentile 0, p < 0.01).
  To reproduce it, the willingness to pay would have to be about 0.68× your assumption (plausible 0.66–0.71×).
  For example --wtp 20.39,54.37 instead of 30,80.
  It can also be the audience (not all were real prospects), trust or timing, or features.

What to verify with real people: the WTP range (how much they would pay) and who actually saw the offer.
```

If the real result fits, you get a green light (it does not prove the model, only that your assumption does not contradict what you saw):

```
Check at $49: 120 of 200 bought (60.0%, 95% interval 53.1%–66.5%)
Simulated: 61.8% on average; 200 cohorts of 200 people range 58.0%–66.5% (P10–P90) · WTP $30–$80

✔ Consistent: your real conversion falls inside what the simulation produces (percentile 28).
  This does not prove the model is right, only that your WTP assumption does not contradict what you saw.
```

- **Verdict**: *consistent* (p ≥ 0.10), *borderline* (p < 0.10) or *mismatch* (p < 0.01), from where the real conversion sits among the simulated groups (two-sided). The simulated groups have the same size as `--total`, so a small sample is judged with the noise it deserves.
- **Calibration**: how much higher or lower the WTP would have to be to reproduce the real conversion (a multiplier on your assumption, with a 95% interval from the real sample, and the equivalent `--wtp` range). It works with `--wtp`, `--distribution`, segments (`--config`) and survey data (`--wtp-file`, scaled).
- At 0% or 100% real conversion no single WTP reproduces it; the output says it is a floor or a ceiling instead of inventing a number.
- Use people who really saw the offer as `--total`. The simulator only counts "can afford it and gets the features"; real conversion also loses people to traffic quality, trust and timing, so a mismatch is a reason to look, not proof that the WTP is wrong.
- In code: `checkObserved({ price, buyers, total, wtpRange, ... })` returns `observed`, `simulated`, `percentile`, `pValue`, `verdict`, `direction` and `calibration`. `--format json|csv` give every number.
### Sensitivity grid: which price survives a wrong assumption (`--wtp-grid`)

![The same profit curves under three WTP ranges, with the price that holds up in the worst case and the one with the least regret](docs/sensitivity.gif)

The table above repeats the sweep by hand. `--wtp-grid` does it in one command: the same price sweep (same seed, so the scenarios are comparable) under several WTP ranges, plus the price that **holds up if you are wrong**:

```bash
node src/cli.js sweep 4 18 --step 1 --cost 3 --wtp-grid "6,12;5,15;4,18"
```

```
Price sensitivity $4–$18 · 15 prices · 100 runs × 30 agents · 3 WTP scenarios · cost $3.00

   Price   WTP $6–$12  WTP $5–$15  WTP $4–$18     Worst  Max regret
      $6        $3.00       $2.71       $2.58     $2.58       $1.41
      $7        $3.33       $3.21       $3.13     $3.13       $0.86
      $8        $3.28       $3.46       $3.52     $3.28       $0.47  ◀ best worst case
      $9        $2.99       $3.53       $3.79     $2.99       $0.33  ◀ least regret
     $10        $2.24       $3.49       $3.94     $2.24       $1.08
     $11        $1.29       $3.14       $3.99     $1.29       $2.04
     $12        $0.00       $2.63       $3.81     $0.00       $3.33
(…)

Best profit price in each scenario (per potential customer):
  WTP $6–$12  $7  ($3.33) · near-optimal $7–$8
  WTP $5–$15  $9  ($3.53) · near-optimal $9–$10
  WTP $4–$18  $11  ($3.99) · near-optimal $10–$11

Price that holds up if your WTP assumption is wrong:
  Best worst case: $8 (profit is at least $3.28 in every scenario)
  Least regret:    $9 (never more than $0.33 below the best price of any scenario)
The best price moves from $7 to $11 depending on the WTP range: the assumption matters, so check it against real customers.
```

- **Best in each scenario**: the profit-optimal price for every WTP range (here $7 to $11).
- **Best worst case** (maximin): the price whose *lowest* result across scenarios is the highest.
- **Least regret** (minimax regret): the price that is never far from the best price of any scenario. In the example, $9 is never more than $0.33 of profit per customer below the best price of any range, while $8 protects the floor (at least $3.28 everywhere). The two criteria can disagree: pick the one that matches how much a bad outcome hurts you.
- If the best prices barely move, your WTP range does not matter much; if they move a lot (as here), use the simulator to pick 2 or 3 candidates and test them with real customers.
- Up to 20 ranges, as `"MIN,MAX;MIN,MAX;..."`. In a `--config` file: `"wtpGrid": [[6, 12], [5, 15], [4, 18]]`. `--format json|csv` give every number. It replaces `--wtp`, segments and `--wtp-file` (the scenarios are the assumption).
- In code: `sensitivitySweep({ minPrice, maxPrice, step, unitCost, scenarios: [{ wtpRange: [6, 12] }, ...] })` returns `scenarios`, a price-by-scenario `table` and `robust: { maximin, minRegret }`. A scenario can override any option (`wtpRange`, `tolerance`, `wtpDistribution`...) except the price grid, runs, seed and agents.

### What you can do with it

![Discount case: more buyers but less profit per customer](docs/use-cases.gif)

| Case | How | What it tells you |
|---|---|---|
| **Should I raise or lower the price?** | `abs sweep MIN MAX --wtp … --cost …` | How buyers, revenue and profit change, and where profit flattens |
| **Is a discount worth it?** | `abs sweep 40 50 --step 10 --cost 20` (normal price vs discounted) | With a $20 cost and WTP $30–$80, going from $50 to $40 raises buyers from 59% to 80%, but profit falls from $17.67 to $16.03 per potential customer |
| **High-ticket services** | `abs sweep 80 320 --step 20 --wtp 100,300 --cost 60` | Revenue peaks at $140 but profit peaks at $180–$200: cost pushes the price up |
| **Which features to include?** | `abs 49 --features "Feature A,Feature B"` and compare adding features | How much the PMF rises with each feature you cover (see [effect of features](#effect-of-features)) |
| **Different segments** | One run per segment with its own `--wtp` | Which segment tolerates a higher price (`persona.wtpRange` / `persona.featuresNeeded` in code) |
| **New product for your current customers** | `--wtp` with what they already pay and the features they use | Whether they would buy it at that price |
| **Talk or teach about pricing** | Show the sweep in a meeting or workshop | A discussion with numbers on screen |

### Calibrate with your real data (`--wtp-file`)

![Survey answers become a histogram and a demand curve](docs/calibrate.gif)

If you asked your customers "what is the most you would pay for this?", use the answers instead of an assumed range. A CSV file with one number per line (or one column) is enough:

```bash
node src/cli.js sweep 5 15 --step 1 --wtp-file examples/wtp-survey.csv --cost 3
```

```
WTP data: examples/wtp-survey.csv · column "wtp" · n=40 · median $7.50 · 10th–90th percentile $5.50–$11.55
   Price     PMF   Revenue    Profit
      $6   85.4%     $5.12     $2.56   ◀ max revenue
      $7   72.2%     $5.06     $2.89   ◀ max profit
      $8   47.6%     $3.81     $2.38
(…)
```

- `--wtp-col NAME|N` picks the column if the CSV has several (by default it uses the one called `wtp`).
- `--smooth` smooths the distribution for a small sample (with 5 answers the curve is very stair-stepped).
- It cannot be combined with `--wtp`: either observed data or an assumed range.
- With fewer than 20 answers the CLI warns that the curve is coarse; with fewer than 5 it refuses.
- **`examples/wtp-survey.csv` is synthetic** (40 made-up answers); replace it with your data.
- Note: what people *say* they would pay usually exceeds what they actually pay. Use it to compare prices with each other, not as a sales forecast.

### Import a pricing survey: Gabor-Granger and Van Westendorp (`abs survey`, `--survey`)

![Van Westendorp curves from 60 survey answers, with the acceptable price range and the optimal price point](docs/survey.gif)

If you ran a pricing survey, you do not need to turn it into WTP answers by hand. Two classic formats are understood (header row required; `examples/gabor-granger.csv` and `examples/van-westendorp.csv` are synthetic samples):

- **Gabor-Granger**: each person said yes or no at several prices. One row per person with one column per price (`id,20,30,40,...`, cells `1/0` or `yes/no`), or one row per answer (`respondent,price,answer`). Their WTP is the highest price they accepted.
- **Van Westendorp**: each person gave four prices: too cheap, cheap, expensive, too expensive (columns found by name). People whose answers are not in that order are excluded and counted.

**1. Read the survey on its own** (`abs survey <type> <file>`; `gg` and `vw` are accepted as short names):

```bash
node src/cli.js survey van-westendorp examples/van-westendorp.csv
```

```
Van Westendorp survey · 60 respondents

  Point of marginal cheapness (PMC):      $20.60   below this many see quality doubts
  Optimal price point (OPP):              $33.00   fewest people reject the price
  Indifference price point (IPP):         $33.25   as many call it cheap as expensive
  Point of marginal expensiveness (PME):  $51.25   above this it is too expensive for most

Range of acceptable prices: $20.60–$51.25
This is where people object least, not what maximises profit: to see revenue and profit, simulate it:
  abs sweep MIN MAX --wtp-file FILE --survey van-westendorp --cost N
```

```bash
node src/cli.js survey gabor-granger examples/gabor-granger.csv --cost 10
```

```
Gabor-Granger survey · 60 respondents · 7 price levels · cost $10.00

   Price  Would buy   Revenue    Profit
  $20.00    100.0%    $20.00    $10.00
  $30.00     90.0%    $27.00    $18.00   ◀ max profit
  $40.00     50.0%    $20.00    $15.00
  $50.00     36.7%    $18.33    $14.67
  $60.00     20.0%    $12.00    $10.00
  $70.00      6.7%     $4.67     $4.00
  $80.00      1.7%     $1.33     $1.17

Best tested price by profit: $30.00. Only the tested prices are known; to try prices in between: abs sweep MIN MAX --wtp-file FILE --survey gabor-granger
```

**2. Simulate from it**: add `--survey TYPE` to `--wtp-file` and every command works with the survey as the market (price, `sweep`, `--runs`, `check`, `--fixed-cost`...). The simulator then also answers what the survey cannot: prices you did not ask about, profit with your cost, break-even.

```bash
node src/cli.js sweep 20 70 --step 10 --wtp-file examples/van-westendorp.csv --survey van-westendorp --cost 10
```

```
Price sweep $20–$70 · 6 prices · 100 runs × 30 agents · observed WTP · cost $10.00
WTP data: examples/van-westendorp.csv · Van Westendorp survey · n=60 · median $47.50 · 10th–90th percentile $35.00–$80.00

   Price     PMF   Revenue    Profit  Bar: profit
     $20  100.0%    $20.00    $10.00  ██████████              
     $30   98.4%    $29.51    $19.67  ████████████████████    
     $40   77.3%    $30.92    $23.19  ████████████████████████ ◀ max revenue, max profit
     $50   48.3%    $24.13    $19.31  ████████████████████    
     $60   37.6%    $22.56    $18.80  ███████████████████     
     $70   21.5%    $15.05    $12.90  █████████████           

Price that maximizes revenue:  $40  ($30.92 per potential customer)
Price that maximizes profit:   $40  ($23.19 per potential customer)
(…)
```

- For Gabor-Granger the simulated demand at each tested price **equals the share who said yes** (it is tested): the survey is reproduced exactly where you measured it, and interpolated in between.
- For Van Westendorp a person's WTP is taken as the midpoint between their "expensive" and "too expensive" answers: below it they buy, above it they hesitate and then walk away. It is an assumption, not a measurement; the four classic points are reported as they are.
- Van Westendorp tells you where people stop objecting, not which price earns the most: the simulated sweep adds cost and revenue, and the two usually do not coincide.
- Both surveys measure what people *say*. After a real run, `abs check` tells you whether the answers matched what they did.
- In code: `parseGaborGranger(text)` and `parseVanWestendorp(text)` (in `src/data.js`) return `values` (WTP answers for `wtpSamples`), `n`, `skipped`, `inconsistent` and the demand table or the price points. `--config` accepts `"survey"`.

### Realistic markets: lognormal and segments (`--distribution`, `--config`)

![Uniform, lognormal and segmented WTP distributions](docs/markets.gif)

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

### Competition as a switching cost (`--switching-cost`)

![Profit curves with and without customers who already use an alternative: the best price falls from $48 to $42](docs/switching.gif)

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

### What the simulator does not do (yet)

![Three limits: no sales data, no competition or capacity, relative results](docs/limits.gif)

- **It does not fit sales history**: it can be calibrated with survey answers (`--wtp-file`, `--survey`) and compared with a real conversion (`abs check`), but it does not learn from purchase history or experiments.
- **It does not model** competitors that react (competition appears only as a switching cost), repeat purchases or retention, seasonality or capacity limits (if you can only serve 40 customers, the real optimal price may be higher).
- **It is relative**: it compares scenarios with each other; it does not predict absolute sales.

## How it works

![Flow from assumptions to the best price, and a table of agents deciding](docs/how-it-works-flow.gif)

![Flow from assumptions to the best price, and a table of agents deciding](docs/how-it-works.gif)

Each agent has a WTP, a list of features they need and a tolerance. They compare these with your proposal:

- **Price**: the agent can afford it if `price ≤ WTP`. A price below their WTP never discourages buying. **Overpay** is `max(0, price − WTP)`.
- **Feature coverage** = fraction of the features the agent needs that you offer (0–1).
- **Decision**:
  - `buy`: can afford the price **and** coverage is ≥ `minFeatureCoverage` (0.5 by default; without `featuresOffered` it is not evaluated).
  - `maybe`: does not fully qualify but is close: overpay ≤ 2× their tolerance **and** coverage ≥ half of the required one.
  - `no-buy`: price far above their WTP, or too many features missing.

## What it returns

![The fields of a result with real values](docs/returns.gif)

| Field | Meaning |
|---|---|
| `pmfScore` | % of agents who buy (0–100) |
| `qualityScore` | **0–100**: how close your proposal is to what the customer expects. Averages the price fit (`1 − \|WTP − price\| / max(WTP, price)`) and, if you declared features, the coverage. 100 = price equal to WTP and everything covered. A very low price also reduces it: you leave money on the table |
| `targetingEfficiency` | buyers / total, on a **0–1** scale |
| `avgPriceDeviation`, `avgFeaturesDeviation` | average deviations (in dollars and in number of features; informational) |
| `buyCount`, `maybeCount`, `noBuyCount`, `totalAgents` | counts |
| `agentDetails` | detail of the first 10 agents |

## How to read the PMF Score

![PMF at five prices with its reading](docs/pmf.gif)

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

### Revenue, profit and optimal price

![Profit curves for four unit costs and the revenue curve](docs/profit.gif)

The result includes `expectedRevenue = price × buyers / agents` (per potential customer, whether they buy or not). If you give your unit cost (`unitCost` / `--cost`), it adds `expectedProfit = (price − cost) × buyers / agents`.

Maximizing revenue and maximizing profit give **different prices**: the higher the cost, the more it pays to raise the price, because each sale you lose takes away more margin than you save. With the default values (WTP $30–$80), the price that gives the most profit, measured over 200 runs, is:

| Unit cost | Optimal price | Range with ≥98% of max profit | Profit per potential customer |
|---|---|---|---|
| $0 | ~$40 | $34–$44 | ~$32 |
| $10 | ~$44 | $40–$49 | ~$24 |
| $20 | ~$51 | $47–$54 | ~$18 |
| $30 | ~$54 | $53–$56 | ~$12.5 |

With a $20 cost, selling at $15 loses $5 per sale even if 100% buy: the CLI warns about it. These optima depend on the WTP range you assume (for this uniform range they equal ≈ `(max WTP + cost) / 2`), so use them to compare scenarios, not as a guaranteed price.

### Price sweep: `abs sweep`

![Bars of profit by price with max revenue and max profit marked](docs/sweep.gif)

Instead of trying prices one by one, sweep a range, average several runs per price and mark the optimum:

```bash
node src/cli.js sweep 20 100 --step 10 --cost 20
```

```
Price sweep $20–$100 · 9 prices · 100 runs × 30 agents · WTP $30–$80 · cost $20.00

   Price     PMF   Revenue    Profit  Bar: profit
     $20  100.0%    $20.00     $0.00                          
     $30  100.0%    $30.00    $10.00  ██████████████          
     $40   80.2%    $32.07    $16.03  ██████████████████████   ◀ max revenue
     $50   58.9%    $29.45    $17.67  ████████████████████████ ◀ max profit
     $60   39.2%    $23.54    $15.69  █████████████████████   
     $70   19.2%    $13.44     $9.60  █████████████           
     $80    0.0%     $0.00     $0.00                          
     $90    0.0%     $0.00     $0.00                          
    $100    0.0%     $0.00     $0.00                          

Price that maximizes revenue:  $40  ($32.07 per potential customer)
Price that maximizes profit:   $50  ($17.67 per potential customer)
Near-optimal zone (≥98% of max profit): $50–$50
Spread at $50 (profit per potential customer): P10 $14.00 · P50 $18.00 · P90 $21.00
  ↳ varies across 100 simulated cohorts of 30 agents; it does not include uncertainty in your WTP assumption.
(Base seed 1: the sweep is reproducible)
```

- Each price is simulated with **the same seeds** (100 runs by default, `--runs`), so the curve is smooth and comparable, and the result is reproducible (`--seed` changes the base seed).
- Accepts `--wtp`, `--features`, `--cost` and `--step` (by default the range divided into 20 steps; maximum 500 prices).
- Without `--cost` it optimizes revenue; with `--cost`, profit (and it also shows the revenue-maximizing price so you can see the difference).
- It warns if the optimum falls at an **end** of the range (widen it) or if **no price** yields a positive profit.
- In code: `sweepPrices({ minPrice, maxPrice, step, runs, seed, unitCost, wtpRange, featuresOffered, persona })` returns `{ points, best, plateau }`.

### Fixed costs and break-even (`--fixed-cost`, `--market-size`)

![Net profit by price with break-even units and probability of covering the fixed cost](docs/fixed-cost.gif)

Unit cost tells you the margin per sale; a **fixed cost** (launch, rent, development) tells you how many sales you need to recover it:

- `--fixed-cost N` adds **break-even units** = `ceil(fixedCost / (price − unitCost))`. If the price does not cover the unit cost, it prints `never`.
- `--market-size N` (how many potential customers you really have) turns the buyer *share* into *people*: **expected buyers** = `marketSize × buyer share` and **expected net profit** = `expectedBuyers × margin − fixedCost`.
- Then you can answer "will I recover my investment?": expected buyers vs break-even units. With `--runs`, you also get the **probability of covering the fixed cost** across simulated cohorts.

```bash
node src/cli.js 49 --cost 20 --fixed-cost 5000 --market-size 1000 --seed 8
```

```
Expected profit per potential customer: $18.37 (unit margin $29.00)
Break-even: 173 units (unit margin $29.00, fixed cost $5,000.00)
Expected buyers: 633 of 1,000 potential customers
Expected net profit: $13,366.67 → covers the fixed cost
(Seed 8: the result is reproducible)
```

In a sweep you get the same columns for every price:

```bash
node src/cli.js sweep 30 80 --step 10 --cost 20 --fixed-cost 5000 --market-size 1000
```

```
Price sweep $30–$80 · 6 prices · 100 runs × 30 agents · WTP $30–$80 · cost $20.00

   Price     PMF   Revenue    Profit  BE units   Net profit  P(BE)  Bar: profit
     $30  100.0%    $30.00    $10.00       500    $5,000.00   100%  ██████████████          
     $40   80.2%    $32.07    $16.03       250   $11,033.33   100%  ██████████████████████   ◀ max revenue
     $50   58.9%    $29.45    $17.67       167   $12,670.00   100%  ████████████████████████ ◀ max profit
     $60   39.2%    $23.54    $15.69       125   $10,693.33   100%  █████████████████████   
     $70   19.2%    $13.44     $9.60       100    $4,600.00    96%  █████████████           
     $80    0.0%     $0.00     $0.00        84   -$5,000.00     0%                          

Price that maximizes revenue:  $40  ($32.07 per potential customer)
Price that maximizes profit:   $50  ($17.67 per potential customer)
Near-optimal zone (≥98% of max profit): $50–$50
At $50: 589 expected buyers of 1,000 → net profit $12,670.00 (covers the fixed cost in 100% of simulated cohorts).
Spread at $50 (profit per potential customer): P10 $14.00 · P50 $18.00 · P90 $21.00
  ↳ varies across 100 simulated cohorts of 30 agents; it does not include uncertainty in your WTP assumption.
(Base seed 1: the sweep is reproducible)
```

Things worth knowing:

- **The fixed cost does not change the profit-optimal price** (it shifts every price's profit by the same amount); it changes whether *any* price is worth it, and how many sales you need. The same goes for `--market-size`, which only scales the result.
- Without `--market-size` the tool can only print the break-even units; it cannot know whether your market is big enough.
- `--market-size` is **your** number. An optimistic market size is the easiest way to fool yourself: try a pessimistic one too.
- In code: `fixedCost` and `marketSize` are accepted by `runAbsSimulation`, `quickValidate`, `runMonteCarlo` and `sweepPrices`; `computeEconomics()` is exported.

### Spread: P10 / P50 / P90 (`--runs`)

![Distribution of PMF across 300 cohorts of 30 and of 1000 agents](docs/spread.gif)

A single run of 30 agents is noisy. With `--runs N` the tool simulates N independent cohorts and reports the **mean** plus the **P10 / P50 / P90** band (pessimistic / median / optimistic):

```bash
node src/cli.js 49 --runs 200 --cost 20 --seed 1
```

```
Price: $49
Runs: 200 × 30 agents
PMF Score: 61.5% mean (P10 50.0% · P50 61.7% · P90 73.3%)
Expected revenue per potential customer: $30.14 mean (P10 $24.50 · P50 $30.21 · P90 $35.93)
Expected profit per potential customer: $17.84 mean (P10 $14.50 · P50 $17.89 · P90 $21.27)
  ↳ P10–P90 varies across simulated cohorts; it does not include uncertainty in your WTP assumption.
(Base seed 1: the result is reproducible)
```

**More agents, steadier results.** `--agents N` sets how many agents each cohort has (default 30). Same price, 200 cohorts, seed 1:

| `--agents` | PMF mean | P10 – P90 | Band width |
|---|---|---|---|
| 30 | 61.5% | 50.0% – 73.3% | 23.3 pts |
| 100 | 61.9% | 56.0% – 68.0% | 12.0 pts |
| 1000 | 62.0% | 59.7% – 64.0% | 4.3 pts |

The mean barely moves; the noise shrinks roughly with the square root of the agent count. It only reduces sampling noise: it does not make your WTP assumption any more certain. Accepted range: 1 to 1,000,000 (code: `numAgents`).

- **What the band means:** how much the outcome varies *between simulated cohorts* of agents (sampling noise). It does **not** include uncertainty in your assumptions (the WTP range): for that, repeat with different `--wtp` values, as in the cafe example.
- In `abs sweep` the table shows the band at the optimal price, and `--format json|csv` include P10/P50/P90 for every price.
- In code: `runMonteCarlo({ price, runs, seed, unitCost, ... })` returns `{ pmfScore, expectedRevenue, expectedProfit }`, each with `{ mean, p10, p50, p90 }`; every `sweepPrices` point has a `range` with the same bands.

### Output formats (`--format`)

![Terminal: json and csv output](docs/formats.gif)

After most commands a one-line **tip** goes to stderr (never stdout or the data): it says which assumption to verify with real customers (the built-in WTP range, your own range, or survey answers). Set `ABS_NO_TIPS=1` to silence it.

`--format table` (default), `json` or `csv`. In `json`/`csv` mode stdout contains only data (notes and warnings go to stderr), so you can pipe it: `node src/cli.js sweep 20 100 --cost 20 --format csv > sweep.csv`.

### Effect of features

![PMF by number of features offered](docs/features.gif)

Average PMF at **$49** (WTP $30–$80, 300 runs) depending on the features you offer, with 50% minimum coverage:

| Features offered | Average PMF |
|---|---|
| Only A | ~9% |
| A, B | ~33% |
| A, B, C | ~54% |
| A–D | ~62% |
| A–E, or declaring no features | ~62% (ceiling: price only) |

Since the result is random, **run it several times**, use `--seed` or raise `numAgents` before drawing conclusions. These numbers depend on the default WTP range ($30–$80): if you sell something more expensive or cheaper, adjust it with `--wtp MIN,MAX` (CLI) or `persona.wtpRange` / `wtpRange` (code). An invalid range (`min >= max`, negative) throws `RangeError`.

### Weighted features and must-haves (`--feature-weights`, `--must-have`)

![PMF at $40: offering only A, with A weighing 5x, offering A-B-C, with D as a must-have, and adding D](docs/weighted.gif)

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
- Weights and deal-breakers are **your assumption** about what customers value. If you can ask them (which feature would make you not buy?), put that in; otherwise it is another thing to verify.

### Anchors from shelf prices (`tools/anchors`)

Observed shelf prices (say, an export from a price tracker) can anchor two of your assumptions. `tools/anchors/anchors.js` reads a JSON or CSV file offline (no network, no dependencies), keeps the comparable products, normalizes them to a price per 100 g, per 100 ml or per item, and writes an `abs --config` file:

```bash
node tools/anchors/anchors.js prices.json --unit g --use incumbent --match "leche evaporada" --exclude coco \
  --currency PEN --max-age-days 60 --out anchor.json
node src/cli.js 1.2 --config anchor.json --switching-cost 0.2 --incumbent-share 0.7
```

- Columns used: `name`, `price` (and optionally `list_price`, `store`, `currency`, `category`, `line`, `product_id`, `queried_at`). Sizes are read from the name ("410g", "1 L", "6 x 200 ml"); a pack without a readable multiplier ("Sixpack 410 g") is dropped as ambiguous instead of being read as one unit.
- Only the latest snapshot of each product in each store counts. It reports how many rows were read, matched, dropped, and used, and warns below 20 products.
- `--use incumbent` writes `incumbentPrice` (the median). `--use wtp-grid` writes `wtpGrid` scenarios (P10–P90, P25–P75, P50–P90) for `abs sweep --wtp-grid`.
- **Pick one, not both.** `incumbentPrice` subtracts what the customer pays today from your price, so it only fits when your WTP means "what they would pay over what they pay now"; a `wtp-grid` from shelf prices treats them as absolute prices for your product. Using both counts the alternative twice.
- **What it is not.** Shelf prices are what sellers charge where products sell, not what buyers are willing to pay, and there are no quantities: they anchor your assumptions, they do not calibrate the model (that takes your own funnel, with `abs check`). They only fit products comparable to the ones you filter.

### Which feature to build next (`abs impact`)

![Impact of adding or removing each feature on the share of buyers](docs/impact.gif)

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

### Retention and lifetime value (`--churn`, `--horizon`, `--discount`, `--cac`)

![LTV at $29 for monthly churn of 2%, 5%, 10% and 20%](docs/ltv.gif)

For a subscription, one sale is not the whole story: the customer pays every month while they stay. `--churn` (the share of customers lost each month, 0-1) switches on a lifetime model; the price is paid at the start of each month, so a new buyer pays month 0 and each month they survive with probability `1 - churn`.

- `--horizon MONTHS`: months counted (default 12, up to 600).
- `--discount R`: monthly discount rate for the money to come (default 0).
- `--cac N`: what it costs to win one buyer. Adds LTV/CAC and the payback period (the first month in which the cumulative margin covers it).
- `--cost` is the monthly cost per customer; the LTV is margin, or revenue if you give no cost.

```bash
node src/cli.js 29 --seed 1 --agents 2000 --wtp 20,60 --cost 6 --churn 0.05 --cac 80
```

```
Price: $29
PMF Score: 78.2%
Expected profit per potential customer: $17.99 (unit margin $23.00)
Lifetime (churn 5% a month, 12 months): $211.43 per buyer, 9.19 months on average
  CAC $80.00: LTV/CAC 2.6, pays back in 4 months
Profit per potential customer over the horizon: $102.78
```

The same flags work with `--runs` (P10-P90 of the profit per potential customer) and `sweep`, which also reports the price that maximizes **lifetime** profit; it is often higher than the price that maximizes first-month profit once you count CAC:

```
Price that maximizes revenue:  $30  ($22.66 per potential customer)
Price that maximizes profit:   $30  ($18.12 per potential customer)
Price that maximizes lifetime profit: $40  ($117.01 per potential customer over 12 months; LTV $312.56 per buyer)
```

- With `--market-size` (and `--fixed-cost`) you also get the net profit over the horizon.
- In `--config`: `"churn": 0.05, "horizon": 12, "discount": 0.01, "cac": 80`. In code: `runAbsSimulation({ churn, horizon, discount, cac, ... })` returns `lifetime`, and `computeLifetime()` is exported.
- Without `--churn` nothing changes. Churn and CAC are **your assumptions**: take them from your own retention data or from an early pilot, and verify them as soon as you have real customers. The model has a single constant churn rate and no price-dependent churn.

### Model limitations

![The simplifications of the model](docs/model-limits.gif)

- Agents are synthetic and independent; WTP follows the distribution you choose (uniform by default, lognormal, segments, or your survey answers).
- Tolerance grows with the agent's WTP (those who pay more are more flexible).
- Agents need features from the `Feature A` … `Feature E` catalog (or those in your `persona`); there are no real feature semantics.
- It is a tool for exploring scenarios, not a substitute for talking to customers.

## Examples

![Terminal: running the example scripts](docs/examples.gif)

```bash
node examples/price-validation.js   # price validation
node examples/features-test.js      # feature comparison
node examples/quick-validation.js   # several prices with quickValidate
node examples/retention-model.js    # satisfaction/retention
node test-heterogeneous.js          # heterogeneous user types (standalone script)
```

## Tests

![Terminal: npm test and what it guards](docs/tests.gif)

```bash
npm test
```

It checks the result shape; that the average PMF is around 60% at $50, 100% at $5 and ~0% at $99, and that it **never rises as the price rises** (averaging many runs so it does not depend on chance); that the same seed reproduces the result; that features affect the PMF (more features never lower it; requiring more coverage never raises it); that the WTP range is respected and validated; that `no-buy` grows with price; that `qualityScore` always stays between 0 and 100; that feature shuffling is uniform; that expected revenue and profit add up; that the optimal price rises with cost; that the sweep is reproducible and its PMF curve never rises with price; that survey data (CSV parsing, resampling, CLI) works; and that invalid inputs (`price`, `numAgents`, `tolerance`, `unitCost`) are rejected.

## License and conduct

![MIT license and code of conduct](docs/license.gif)

[MIT](https://opensource.org/licenses/MIT) · [Code of conduct](CODE_OF_CONDUCT.md)
