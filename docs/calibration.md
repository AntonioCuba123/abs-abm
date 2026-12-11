# Calibration: from assumption to evidence

The result depends on what you assume about willingness to pay. This is how to test that assumption and replace it with evidence.

## The input that matters most: the WTP range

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

## Sensitivity grid: which price survives a wrong assumption (`--wtp-grid`)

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

## Calibrate with your real data (`--wtp-file`)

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

## Import a pricing survey: Gabor-Granger and Van Westendorp (`abs survey`, `--survey`)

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

## Check against reality: does the simulation agree with what happened? (`abs check`)

![A real conversion of 15.5% against the simulated 58-66%, and the WTP that would explain it](check.gif)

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

## Anchors from shelf prices (`tools/anchors`)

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
