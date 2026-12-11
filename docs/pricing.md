# Pricing: sweeps, costs and break-even

Find the best price for revenue and for profit, include your costs, and see how much the answer varies.

## What you can do with it

| Case | How | What it tells you |
|---|---|---|
| **Should I raise or lower the price?** | `abs sweep MIN MAX --wtp … --cost …` | How buyers, revenue and profit change, and where profit flattens |
| **Is a discount worth it?** | `abs sweep 40 50 --step 10 --cost 20` (normal price vs discounted) | With a $20 cost and WTP $30–$80, going from $50 to $40 raises buyers from 59% to 80%, but profit falls from $17.67 to $16.03 per potential customer |
| **High-ticket services** | `abs sweep 80 320 --step 20 --wtp 100,300 --cost 60` | Revenue peaks at $140 but profit peaks at $180–$200: cost pushes the price up |
| **Which features to include?** | `abs 49 --features "Feature A,Feature B"` and compare adding features | How much the PMF rises with each feature you cover (see [effect of features](market.md#effect-of-features)) |
| **Different segments** | One run per segment with its own `--wtp` | Which segment tolerates a higher price (`persona.wtpRange` / `persona.featuresNeeded` in code) |
| **New product for your current customers** | `--wtp` with what they already pay and the features they use | Whether they would buy it at that price |
| **Talk or teach about pricing** | Show the sweep in a meeting or workshop | A discussion with numbers on screen |

## Revenue, profit and optimal price

The result includes `expectedRevenue = price × buyers / agents` (per potential customer, whether they buy or not). If you give your unit cost (`unitCost` / `--cost`), it adds `expectedProfit = (price − cost) × buyers / agents`.

Maximizing revenue and maximizing profit give **different prices**: the higher the cost, the more it pays to raise the price, because each sale you lose takes away more margin than you save. With the default values (WTP $30–$80), the price that gives the most profit, measured over 200 runs, is:

| Unit cost | Optimal price | Range with ≥98% of max profit | Profit per potential customer |
|---|---|---|---|
| $0 | ~$40 | $34–$44 | ~$32 |
| $10 | ~$44 | $40–$49 | ~$24 |
| $20 | ~$51 | $47–$54 | ~$18 |
| $30 | ~$54 | $53–$56 | ~$12.5 |

With a $20 cost, selling at $15 loses $5 per sale even if 100% buy: the CLI warns about it. These optima depend on the WTP range you assume (for this uniform range they equal ≈ `(max WTP + cost) / 2`), so use them to compare scenarios, not as a guaranteed price.

## Price sweep: `abs sweep`

![Bars of profit by price with max revenue and max profit marked](sweep.gif)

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

## Fixed costs and break-even (`--fixed-cost`, `--market-size`)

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

## Spread: P10 / P50 / P90 (`--runs`)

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

## How long does it take to find the price by testing it? (`abs experiment`)

![Three ways of searching for the price: the chance of recommending a near-best price grows with the visitors, fastest for the bandit](experiment.gif)

Everything above assumes you can simulate the market. In real life you find out by **charging different prices to real visitors, one at a time**, and every visitor who sees a bad price is revenue lost. `abs experiment` simulates that: the same visitors go through three ways of searching for the price, and it measures what each costs and how fast it finds the right one.

```bash
node src/cli.js experiment 30 80 --wtp 30,80 --seed 1 --visitors 2000 --runs 30
```

```
Price experiment: 2,000 visitors see one price each, 6 candidate prices ($30.00–$80.00), 30 simulated experiments
Truth (20,000 simulated customers): best price $40 → $31.99 revenue per visitor. Within 2% of the best: $40.
  $30: $30.00 · $40: $31.99 ◀ · $50: $29.81 · $60: $23.77 · $70: $13.97 · $80: $0.00
  Strategy        Value/visitor  Of the best  Lost/visitor  At a near-best price  Found it by the end
  thompson               $30.78        96.2%         $1.21                   73%  100%
  epsilon-greedy         $30.16        94.3%         $1.83                   60%  70%
  ab-test                $28.76        89.9%         $3.23                   49%  60%
Chance of recommending a near-best price after N visitors:
  visitors            25   100   300   750 1,500 2,000
  thompson           20%   50%   63%   87%   97%  100%
  epsilon-greedy     40%   57%   53%   67%   77%   70%
  ab-test            23%   43%   67%   60%   60%   60%
Visitors needed for 90% confidence: thompson 1,000 · epsilon-greedy not reached · ab-test not reached
Cost of experimenting: thompson loses $1.21 per visitor (3.8%) against always charging the best price.
This measures how costly and slow it is to find the price by testing, in the market you assumed: the real market may be easier or harder.
```

The three strategies:
- **thompson**: a bandit. It keeps trying the prices that might still be the best, and less and less the ones that look bad.
- **epsilon-greedy**: charges the best price so far, except `--epsilon` (10%) of the time, when it picks a random one.
- **ab-test**: the classic test. The first `--test-share` (25%) of the visitors are split equally among all prices; then everyone gets the winner.

How to read it:
- **Truth**: the expected revenue (profit with `--cost`) per visitor of each candidate price, measured on 20,000 simulated customers that no experiment sees. The best price and the ones within 2% of it come from here.
- **Of the best / Lost per visitor**: what the strategy earned on average per visitor against always charging the best price: the **cost of experimenting**.
- **Found it by the end**: how often the strategy's final recommendation is a price within 2% of the best.
- **Chance after N visitors**: how that probability grows with the number of visitors, and the visitors needed to reach 90%. If a row says `not reached`, the prices are too close to tell apart with that many visitors, or you need more.

- Options: `--visitors N` (10 to 100000, default 2000), `--runs N` (simulated experiments, default 30), `--strategies a,b`, `--epsilon E`, `--test-share S`, `--step N` to set the candidate prices (default: 6 between min and max, at most 50), `--cost C` to score by profit, `--format json|csv`, and in `--config`: `visitors`, `strategies`, `epsilon`, `testShare`. In code: `runPriceExperiment({ prices, visitors, runs, ... })`.
- It uses the market you assume (`--wtp`, `--distribution`, `--segments`...), so it measures **how costly and slow it is to find the price in that market**, not what the real market is. Pair it with `abs learn`: once you have real results, learn from them; before that, this tells you how many visitors a price test needs.
- A price test also has things the simulation leaves out: customers who see two prices and compare them, weekday effects, and the time visitors take to arrive.

## Output formats (`--format`)

After most commands a one-line **tip** goes to stderr (never stdout or the data): it says which assumption to verify with real customers (the built-in WTP range, your own range, or survey answers). Set `ABS_NO_TIPS=1` to silence it.

`--format table` (default), `json` or `csv`. In `json`/`csv` mode stdout contains only data (notes and warnings go to stderr), so you can pipe it: `node src/cli.js sweep 20 100 --cost 20 --format csv > sweep.csv`.
