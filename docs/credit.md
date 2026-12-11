# Credit: choosing the rate of a loan

Find the annual rate that maximizes the expected profit of a loan product, and see who you lose and who you keep as the rate goes up.

![Bars of profit by rate: take-up falls and the risk of booked loans rises as the rate goes up](credit.gif)

> **Scenario tool, not a credit model.** Every default below (how much rate applicants tolerate, how risky they are, the loss on default) is an **assumption**. Replace them with your own portfolio before reading anything into the numbers.

## What is different from a price

A rate is not a price. Two things change the answer:

1. **Adverse selection.** The applicants with the fewest alternatives are often the riskiest, and they tolerate the highest rates. Raise the rate and the good payers leave first. `--rho` sets how strong that link is (0 = none, 1 = strong).
2. **Default loss.** Each loan can fail. The lender loses `LGD × outstanding balance` and stops receiving interest. A higher rate also makes payments heavier, so the default probability rises with it (`--pd-sensitivity`).

## `abs-credit`

```bash
node src/credit-cli.js 15 70 --step 5 --seed 1 --market-size 10000
```

```
  rate  take-up  avg PD   interest   funding      loss      opex    profit/applicant
 15.0%  100.0%    6.4%     779.99 -  418.26 -  203.50 -   80.00       78.23  <- max volume
 ...
 35.0%   62.4%   10.8%    1159.26 -  267.46 -  223.97 -   49.94      617.89  <- max profit
 ...
 60.0%    0.0%    0.0%       0.00      0.00      0.00      0.00        0.00

Best rate by profit: 35.0% -> 617.89 per applicant, take-up 62.4%, avg PD of booked loans 10.8%
```

Per applicant (whether they end up borrowing or not): `interest − funding cost − expected loss − operating cost`. **take-up** is the share of all applicants who end with a loan; **avg PD** is the risk of the loans actually booked, which is where adverse selection shows.

With `npm link` you can type `abs-credit` directly.

| I want to… | Option |
|---|---|
| Respect a legal maximum rate | `--cap 36` (the sweep stops there and warns if the optimum sits on the cap) |
| Reject risky applicants | `--max-pd 8` (credit policy: rejects PD above 8%) |
| Use my own cost of funds, loss and term | `--funding 9 --lgd 0.7 --term 36 --amount 8000 --opex 100` |
| Say how much rate my applicants tolerate | `--rmax 25,70` (annual %, uniform between the two) |
| Say how risky they are | `--pd 5 --pd-sigma 0.8` |
| Turn adverse selection off or up | `--rho 0` / `--rho 0.8` |
| Steadier results | `--runs 50 --agents 5000` |
| Machine-readable output | `--format json` |

Run `abs-credit --help` for every option and its default.

## From Node.js

```js
const { sweepRates } = require('prezzio/src/credit');
const r = sweepRates(0.15, 0.70, { step: 0.01, runs: 20, seed: 1, fundingCost: 0.09, lgd: 0.7 });
r.optimalByProfit;   // { rate, takeUp, avgPd, profitPerApplicant, ... }
r.optimumAtEdge;     // true if the best rate is at the edge of the range: widen it
```

`createApplicants`, `evaluateRate` and `loanEconomics` are also exported.

## Stress: which rate holds up

The best rate under your base assumptions can lose money if conditions get worse. `stress` runs the same sweep under worse assumptions and finds the rate that still earns money in all of them:

```bash
node src/credit-cli.js stress 15 70 --step 1 --funding 8 --pd 4 --lgd 0.35 --rho 0.5 --seed 42
```

- Each scenario is a **shift of your own assumptions**, not a set of invented values. The presets `adverse` and `severe` (`--scenarios adverse,severe`, the default) are **illustrative**: funding +3 and +6 points, default probability x2 and x3.75, LGD +0.15 and +0.30, rho +0.2 and +0.4. Replace them with what you actually fear:
  `--scenario "fuel:funding=+2,pd=x1.5"` (`+3` adds points, `x2` multiplies, `0.5` with no sign sets the value; the option repeats).
- The table shows the profit per applicant of every rate in every scenario, the **best worst case** and the **least regret**, like `--wtp-grid` does for a price.
- If no rate earns money in every scenario, it says so: "no rate holds up". The least-regret rate is then not a recommendation to lend. A rate with a worst profit of 0 is only the rate nobody accepts.
- A stress test shows how much the answer moves, not what will happen. It changes funding, risk, loss and adverse selection together; it does not model sectors or customers' revenue, and its defaults are expected values: for defaults that move together, see the next section.

## Simulated defaults: how wide is the profit?

The sweeps above return **expected** values: every loan is charged its probability of default, so a portfolio always earns exactly the average. A real portfolio does not: loans default or not, and in a bad year many default together. `losses` simulates that. It builds many portfolios, lets each loan default or not, and reports the **spread** of the profit and not only the mean:

```bash
node src/credit-cli.js losses 15 45 --step 5 --seed 1 --default-corr 0.3 --sim-runs 400
```

- `--default-corr` (0 to 0.99) says how much defaults move together. Each simulated portfolio draws one shared shock, a good or a bad year, and every loan defaults with the probability conditional on it (a one-factor model). At 0 the defaults are independent.
- `--sim-runs` is the number of simulated portfolios (default 300, at most 2000). The same random draws are used at every rate, so the curves are comparable.
- The table shows, per rate: the expected value of the plain sweep, the **mean**, the 5th and 95th percentile (**P5**, **P95**) of the profit per applicant, the share of portfolios that **lose money** and the share of loans that default (mean and P95).
- It marks the best rate **by mean** and the best rate **by P5**, the one that holds up best in a bad year.

The correlation does not change the expected loss, only its spread. Same applicants and same loan (the defaults of the page above), at a 30% rate:

| Default correlation | Expected | Mean | Std. dev. | P5 | P95 | Portfolios that lose | Best rate by mean | Best rate by P5 |
|---|---|---|---|---|---|---|---|---|
| 0 | 585 | 585 | 19 | 556 | 617 | 0.0% | 35.0% | 35.0% |
| 0.1 | 585 | 587 | 120 | 351 | 761 | 0.3% | 35.0% | 40.0% |
| 0.3 | 585 | 591 | 213 | 133 | 840 | 1.5% | 35.0% | 45.0% |

- The mean stays at the expected value (the small differences are sampling noise) while the spread grows a lot: at 0.3 the 5th percentile is about a fifth of the mean and 1.5% of the portfolios lose money, where with independent defaults none does.
- The tail changes the choice. At correlation 0.3 the best rate by mean is still 35%, but the rate that holds up best in a bad year moves to 45%: you give up some average profit to be less exposed.
- The correlation is an **assumption**. A snapshot of a portfolio does not measure it; you need the default history of cohorts across years. Choose a few values and look at how the answer moves, as with the other assumptions.
- When a loan defaults within its term follows the same monthly pattern as the plain sweep; it is not tied to the shared shock, which is a simplification. With a small pool (`--agents`), the luck of each loan matters too.

## Calibrate from your portfolio

The sweeps above need numbers you rarely know: the highest rate applicants accept, the median default probability, and how strongly the riskiest applicants tolerate the highest rates (`--rho`). `calibrate` estimates them from **aggregates you already have**: for each rate band you really offered, how many applied, how many took the loan and how many of those defaulted within 12 months. No loan-level data.

```bash
node src/credit-cli.js calibrate examples/credit-portfolio-synthetic.csv
```

The file has one row per band: `rate` (in %), `applicants`, `booked`, `defaulted` (a header is optional, `,` or `;`). The example file is **synthetic**: it was generated from known numbers (acceptance range 12% to 45%, median default 5%, rho 0.5) with a fixed seed, to show that the method recovers them. It is not a real portfolio.

On that file it prints, among other things:

- The acceptance range: 12.2% - 45.1%, with a standard error of about 0.1 points.
- The median default probability: 4.83% (true value 5%).
- rho 0.57, with a standard error of 0.09 (true value 0.5).
- The observed and the fitted take-up and default in every band, and the deviance, to see whether the model reproduces your bands.
- A ready-to-run `abs-credit` command with the estimated numbers.

### What aggregates can and cannot tell you

- **Take-up by rate** identifies the acceptance range very well.
- **Default by rate** identifies only two things: the average level of default and how it rises with the rate. The median, the dispersion of risk (`--pd-sigma`) and `rho` are **not separable**: different combinations reproduce the same bands equally well. So `calibrate` takes `--pd-sigma` and `--pd-sensitivity` as **assumptions you provide** and estimates the median and rho given them. It prints how much they move when you change the assumptions. On the example file (the fit stays about as good in every row):

| pd-sigma | pd-sensitivity | Median PD | rho |
|---|---|---|---|
| 0.8 | 0 | 3.90% | 1.00 |
| 0.8 | 0.3 | 6.69% | 0.08 |
| 0.5 | 0.15 | 5.87% | 0.91 |
| 1.1 | 0.15 | 3.65% | 0.43 |

- Read that table before trusting a single rho. The same data give a rho anywhere between near 0 and 1 depending on assumptions the data cannot check. To pin them down you need loan-level history (default by score and by rate over time).
- It assumes the applicants in each band are **comparable**: rates assigned at random, or the same population. If you price by risk, risky applicants get the high rates anyway, the bands are not comparable and rho is not reliable.
- It shows a fit, not a forecast: it says the model reproduces the bands you give it, not that it predicts the next ones.

## What you are assuming, and what to verify

| Assumption | Verify with |
|---|---|
| Applicants accept rates up to a uniform range (`--rmax`) | Take-up at the rates you already offer, per segment |
| Median default probability and its spread (`--pd`, `--pd-sigma`) | Your observed default by cohort and score band |
| Risk and tolerance go together (`--rho`) | Whether default is higher among those who accepted your highest rates |
| Default rises with the rate (`--pd-sensitivity`) | Default by rate bucket, controlling for score: this slope moves the optimum the most and a single snapshot of the portfolio cannot measure it |
| Loss given default (`--lgd`) | Recoveries on defaulted loans |
| Defaults move together (`--default-corr`, only in `losses`) | The default history of cohorts across years: how much the default rate swings from one year to the next |

## What it does not do

- It is **one period, one product**: no prepayment, refinancing, delinquency stages, or portfolio dynamics. Simulated defaults add a shared shock for one period, not a path through time.
- It fits your portfolio only through **aggregates by rate band** (`calibrate`, above), which leave some numbers unidentified; there is no loan-level fit.
- Competitors do not react, and the macro rate (central bank) is an input through `--funding`, not something the model explains.

A worked case with numbers, a stress test and the limits: [vehicle loans to businesses](credit-b2b-vehicle.md).

A worked stress test, one risk at a time: [which risk hurts the most](credit-stress-example.md).

How it relates to a credit scoring model, and what it does not claim: [next to a scoring model](credit-hybrid.md).
