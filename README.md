# abs-abm: Rehearse your price before you launch

[![CI](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml/badge.svg)](https://github.com/AntonioCuba123/abs-abm/actions/workflows/ci.yml)

**[Interactive demo and landing page (in Spanish)](https://abs-abm.acuba0103.workers.dev)**

![999 synthetic customers turn green, amber or red as the price moves; the buyers send coins to the register](docs/story-2-agents.gif)

Price is the cheapest thing to change in theory and one of the most expensive to get wrong in practice. Too low and everyone buys while you leave money on the table. Too high and nobody buys, and you find out *after* you built the product. Surveys take weeks and A/B tests need customers you do not have yet.

**abs-abm** lets you rehearse the market first. It creates synthetic customers, each with a **willingness to pay (WTP)**, some **features they need** and a **tolerance**, and shows who would buy at each price. It tells you the price that maximizes **revenue** and the one that maximizes **profit**, how much that answer moves if your assumptions are wrong, and what to verify with real customers. Command line and library, no dependencies, just Node.js.

It is for a **new idea**, for a **running business** that wants to raise, lower or launch something, and for **small businesses** (a cafe, a workshop, a professional service).

> ⚠️ **This is a tool for exploring scenarios, not a market study.** Customers are synthetic and their willingness to pay is **your assumption** (or your survey), not measured behavior: $30–$80 by default. If you know your market, set the range with `--wtp`; if not, treat the results as hypotheses to check with real customers.

## Try it

With Node.js 14+, nothing to install:

```bash
npx abs-abm 49 --seed 8
```

Or install it (`npm install -g abs-abm`) and type `abs 49 --seed 8`. To work on the code, clone the repository and run `node src/cli.js 49 --seed 8`.

```
Price: $49
PMF Score: 63.33%
Buy: 19 of 30 agents (maybe: 10, no-buy: 1)
Quality Score: 77.83%
Expected revenue per potential customer: $31.03
(Seed 8: the result is reproducible)
```

The **PMF Score** is the share of agents who buy. Multiply by the price and you get revenue; add `--cost 20` and you get profit. The same seed always gives the same result. (Installed globally you type `abs 49`; from a clone, `npm link` does the same.)

## How to use it in five steps

1. **Rehearse a price.** Say how much you think customers pay: `abs 49 --wtp 30,80`.
2. **Find the best price.** `abs sweep 20 100 --cost 20` draws the price curve and marks the optimum by revenue and by profit. → [Pricing](docs/pricing.md)
3. **Test your assumption.** `abs sweep 20 100 --cost 20 --wtp-grid "20,70;30,80;40,100"` shows which price survives if the WTP range is wrong. → [Calibration](docs/calibration.md)
4. **Bring evidence.** Replace the assumption with survey answers (`--wtp-file`, `abs survey`) and compare the model with a real conversion (`abs check`), or learn from real results how far your assumption is off (`abs learn`). → [Calibration](docs/calibration.md)
5. **Decide, then verify.** Use the simulator to pick two or three prices, and test those with real customers.

When the market is less simple: skewed WTP and segments, a competitor your customers use today, features that matter more or less, or a subscription with churn. → [The market](docs/market.md) · [Subscriptions](docs/subscriptions.md)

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
| Which rate should I charge on a loan? | `abs-credit 15 70 --cap 36` | [Credit](docs/credit.md) |
| Use it from Node.js | `quickValidate`, `sweepPrices`, … | [Library](docs/library.md) |

Every option: [Reference](docs/reference.md) or `abs --help`. For each command, what you are assuming and what to verify with real customers: [Assumptions](docs/assumptions.md).

## What it does not do

- It **does not predict sales**: it compares scenarios with each other, and the answer depends on your assumption about willingness to pay.
- It **does not fit purchase history**; it can be calibrated with surveys and learn one correction to your WTP assumption from real results (`abs learn`).
- It **does not model** competitors that react, seasonality, capacity limits, or churn that changes with price.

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
