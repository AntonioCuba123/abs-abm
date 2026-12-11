# Subscriptions: retention and lifetime value

When customers keep paying month after month, one sale is not the whole story.

## Retention and lifetime value (`--churn`, `--horizon`, `--discount`, `--cac`)

![LTV at $29 for monthly churn of 2%, 5%, 10% and 20%](ltv.gif)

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
