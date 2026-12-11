# abs-abm: Rehearse your price or your loan rate before you launch

[![CI](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml/badge.svg)](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml)

**[Interactive demo and landing page (in Spanish)](https://abs-abm.acuba0103.workers.dev)**

![999 synthetic customers turn green, amber or red as the price moves; the buyers send coins to the register](docs/story-2-agents.gif)

A price, or the interest rate of a loan, is cheap to change in theory and expensive to get wrong in practice. Surveys take weeks and real tests need customers (or a portfolio) you may not have yet.

- **Price.** Too low and everyone buys while you leave money on the table. Too high and nobody buys, and you find out *after* you built the product.
- **Interest rate of a loan.** Too low and you lend at a loss once funding costs and defaults are counted. Too high and the **good borrowers leave first**: the riskiest applicants tolerate the highest rates, so the loans you do book are riskier (adverse selection). You find out months later, in the portfolio.

**abs-abm** lets you rehearse first. It creates synthetic customers or applicants and sweeps the variable you control:

- **`abs`** (price): each customer has a **willingness to pay (WTP)**, some **features they need** and a **tolerance**. It tells you who would buy at each price, the price that maximizes **revenue** and the one that maximizes **profit**.
- **`abs-credit`** (loan rate): each applicant has the **highest rate they would accept** and a **default probability**. It tells you the annual rate that maximizes expected **profit** after funding cost and default loss, and how the risk of the booked loans changes as the rate goes up.

In both, it shows how much the answer moves if your assumptions are wrong and what to verify with real data. Command line and library, no dependencies, just Node.js.

It is for a **new idea**, for a **running business** that wants to raise, lower or launch something, and for **small businesses** (a cafe, a workshop, a professional service).

> ⚠️ **This is a tool for exploring scenarios, not a market study or a credit model.** Customers and applicants are synthetic. Willingness to pay is **your assumption** (or your survey), not measured behavior: $30–$80 by default; set it with `--wtp`. For loans, the rate applicants tolerate, their default probability and the loss on default are also **assumptions**: the defaults are illustrative and must be replaced with your portfolio. Treat every result as a hypothesis to check with real data.

## Try it

The package is not published on npm yet. Clone the repo (Node.js 14+):

```bash
git clone https://github.com/AntonioCuba123/abs-abm
cd abs-abm
node src/cli.js 49 --seed 8
```

```
Price: $49
PMF Score: 63.33%
Buy: 19 of 30 agents (maybe: 10, no-buy: 1)
Quality Score: 77.83%
Expected revenue per potential customer: $31.03
(Seed 8: the result is reproducible)
```

The **PMF Score** is the share of agents who buy. Multiply by the price and you get revenue; add `--cost 20` and you get profit. The same seed always gives the same result. (With `npm link` you can type `abs 49` directly.)

### The same for the rate of a loan

```bash
node src/credit-cli.js 15 60 --step 5 --seed 1 --cap 45
```

```
  rate  take-up  avg PD   interest   funding      loss      opex    profit/applicant
 15.0%  100.0%    6.4%     779.99 -  418.26 -  203.50 -   80.00       78.23  <- max volume
 ...
 35.0%   62.4%   10.8%    1159.26 -  267.46 -  223.97 -   49.94      617.89  <- max profit
 ...
Best rate by profit: 35.0% -> 617.89 per applicant, take-up 62.4%, avg PD of booked loans 10.8%
```

As the rate goes up, take-up falls **and** the average default probability of the loans actually booked rises (6.4% at 15%, 14.2% at 45%): that is adverse selection. These numbers come from illustrative defaults, not from a real portfolio. → [Credit](docs/credit.md)

![Bars of profit by rate: take-up falls and the risk of booked loans rises as the rate goes up](docs/credit.gif)

## How to use it for a price in five steps

1. **Rehearse a price.** Say how much you think customers pay: `abs 49 --wtp 30,80`.
2. **Find the best price.** `abs sweep 20 100 --cost 20` draws the price curve and marks the optimum by revenue and by profit. → [Pricing](docs/pricing.md)
3. **Test your assumption.** `abs sweep 20 100 --cost 20 --wtp-grid "20,70;30,80;40,100"` shows which price survives if the WTP range is wrong. → [Calibration](docs/calibration.md)
4. **Bring evidence.** Replace the assumption with survey answers (`--wtp-file`, `abs survey`) and compare the model with a real conversion (`abs check`), or learn from real results how far your assumption is off (`abs learn`). → [Calibration](docs/calibration.md)
5. **Decide, then verify.** Use the simulator to pick two or three prices, and test those with real customers.

When the market is less simple: skewed WTP and segments, a competitor your customers use today, features that matter more or less, or a subscription with churn. → [The market](docs/market.md) · [Subscriptions](docs/subscriptions.md)

## How to use it for a loan rate

1. **Sweep the rate.** `abs-credit 15 70` shows take-up, the risk of the booked loans and the profit per applicant at each rate, and marks the best one.
2. **Put in your economics.** `--funding 9 --lgd 0.7 --term 36 --amount 8000 --opex 100`: cost of funds, loss given default, term, principal and cost per loan.
3. **Say who your applicants are.** `--rmax 25,70` (rates they would accept), `--pd 5` (median default probability) and `--rho 0.5` (how strongly riskier applicants tolerate higher rates; `0` turns adverse selection off).
4. **Add the constraints.** `--cap 36` for a legal maximum rate and `--max-pd 8` to reject applicants above a default probability.
5. **Check the assumptions, then verify.** The slope of default against rate moves the optimum the most and a single snapshot of a portfolio cannot measure it. Use the result to choose rates to test with real applicants. → [Credit](docs/credit.md)

## Which command do I use?

| I want to know… | Command | Guide |
|---|---|---|
| What share would buy at this price? | `abs 49 --wtp 30,80` | [Concepts](docs/concepts.md) |
| Which price earns the most? | `abs sweep 20 100 --cost 20` | [Pricing](docs/pricing.md) |
| Do I cover my fixed costs? | `abs 49 --cost 20 --fixed-cost 5000 --market-size 1000` | [Pricing](docs/pricing.md) |
| How sure is that answer? | `abs 49 --runs 200 --cost 20` (P10 / P50 / P90) | [Pricing](docs/pricing.md) |
| Which price survives a wrong assumption? | `abs sweep … --wtp-grid "…"` | [Calibration](docs/calibration.md) |
| What do my survey answers say? | `abs sweep … --wtp-file answers.csv`, `abs survey …` | [Calibration](docs/calibration.md) |
| Does the model agree with what really happened? | `abs check 49 --buyers 31 --total 200` | [Calibration](docs/calibration.md) |
| How many visitors does a price test need? | `abs experiment 30 80 --wtp 30,80 --visitors 2000` | [Pricing](docs/pricing.md) |
| What do real results say about WTP and the best price? | `abs learn 30 100 --observed "49:31/200,59:22/190"` | [Calibration](docs/calibration.md) |
| Which feature should I build next? | `abs impact 40 --features "A,B"` | [The market](docs/market.md) |
| What if customers use an alternative today? | `abs 49 --switching-cost 20 --incumbent-share 0.6` | [The market](docs/market.md) |
| What is a subscriber worth? | `abs 29 --cost 6 --churn 0.05 --cac 80` | [Subscriptions](docs/subscriptions.md) |
| Which annual rate earns the most on a loan? | `abs-credit 15 70 --cap 36` | [Credit](docs/credit.md) |
| What do I lose if my riskiest applicants tolerate the highest rates? | `abs-credit 15 70 --rho 0.8` (vs `--rho 0`) | [Credit](docs/credit.md) |
| What if I reject risky applicants or have a legal cap? | `abs-credit 15 70 --max-pd 8 --cap 36` | [Credit](docs/credit.md) |
| Use it from Node.js | `quickValidate`, `sweepPrices`, … | [Library](docs/library.md) |

Every option: [Reference](docs/reference.md) or `abs --help`. For each command, what you are assuming and what to verify with real customers: [Assumptions](docs/assumptions.md).

## What it does not do

- It **does not predict sales**: it compares scenarios with each other, and the answer depends on your assumption about willingness to pay.
- It **does not fit purchase history**; it can be calibrated with surveys and learn one correction to your WTP assumption from real results (`abs learn`).
- It **does not model** competitors that react, seasonality, capacity limits, or churn that changes with price.
- For loans, `abs-credit` is **one period and one product** (no prepayment, refinancing or delinquency stages), its defaults are **illustrative assumptions**, and it has **no calibration command yet** (unlike `abs learn` for prices). The central bank rate is an input through `--funding`, not something the model explains.

More in [Limitations](docs/limitations.md).

## Documentation

- [Concepts](docs/concepts.md): how the agents decide and how to read a result
- [Pricing](docs/pricing.md): sweeps, revenue and profit, fixed costs, spread
- [Calibration](docs/calibration.md): from assumption to evidence
- [The market](docs/market.md): segments, competition, features
- [Subscriptions](docs/subscriptions.md): retention and lifetime value
- [Credit](docs/credit.md): choose the rate of a loan (adverse selection and default loss)
- [Library](docs/library.md) · [Reference](docs/reference.md) · [Assumptions](docs/assumptions.md) · [Limitations](docs/limitations.md) · [Development](docs/development.md)

[Changelog](CHANGELOG.md) · [MIT license](LICENSE) · [Code of conduct](CODE_OF_CONDUCT.md)
