# Credit stress: which risk hurts the most

A worked example of `abs-credit stress`: the same loan rate sweep under worse conditions, one risk at a time and then all together. It uses the case of [vehicle loans to businesses](credit-b2b-vehicle.md), so the assumptions are the ones of that page.

> **Scenario tool, not a credit model, and not legal advice.** Every number below comes from illustrative assumptions, not from a portfolio. Use the page to learn how to read a stress test, and replace the assumptions with your own before drawing any conclusion.

## The question

Which rate still earns money if funding gets more expensive, if borrowers default more, or if the collateral recovers less? And which of those three risks costs the most?

## Run it

```bash
node src/credit-cli.js stress 10 35 --step 1 --amount 160000 --term 48 \
  --funding 8 --pd 4 --lgd 0.35 --opex 2500 --rmax 12,35 --rho 0.5 --seed 42 \
  --scenario "funding_up:funding=+3" --scenario "default_x2:pd=x2" \
  --scenario "collateral_loses_value:lgd=+0.15" --scenario "all_three:funding=+3,pd=x2,lgd=+0.15"
```

Each scenario shifts your base assumptions: `+3` adds three points, `x2` multiplies by two, `+0.15` adds fifteen points of loss given default. The first three shift one thing each, to see which one hurts. The last shifts the three together. Adverse selection (`--rho`) is not shifted here.

## Which risk hurts the most

Profit per applicant at the best rate of each scenario:

| Scenario | Funding | Default prob. | LGD | Best rate | Take-up | Profit per applicant | Against base |
|---|---|---|---|---|---|---|---|
| `base` | 8.0% | 4.0% | 0.35 | 23% | 52.5% | 21,440 | n/a |
| `funding_up` | 11.0% | 4.0% | 0.35 | 24% | 48.1% | 16,210 | -24% |
| `default_x2` | 8.0% | 8.0% | 0.35 | 23% | 52.5% | 15,754 | -27% |
| `collateral_loses_value` | 8.0% | 4.0% | 0.50 | 23% | 52.5% | 19,725 | -8% |
| `all_three` | 11.0% | 8.0% | 0.50 | 25% | 43.8% | 8,278 | -61% |

- **The best rate barely moves, the profit does.** The best rate goes from 23% to 25%, while the profit falls up to 61%. The risk is in the level of profit, not in the rate you would pick.
- **With these shifts, doubling defaults costs more than losing recovery.** Defaults x2 cost 27% of the profit. A collateral that recovers 15 points less costs 8%. The ranking depends on how big each shift is, and you choose that: pick shifts that are equally likely, not equally round.
- **The three together cost a little more than the sum of the three alone.** The single losses add up to 59% and the three together cost 61%: the risks reinforce each other. The lender still earns money in `all_three`. The `severe` preset of the [vehicle case](credit-b2b-vehicle.md) is harsher: it shifts the three more and adverse selection as well, and no rate is profitable there.

## Which rate holds up

Profit per applicant of some rates in every scenario. `Worst` is the lowest of the row. `Regret` is the most that the rate falls below the best rate of any scenario:

| Rate | `base` | `funding_up` | `default_x2` | `collateral_loses_value` | `all_three` | Worst | Regret |
|---|---|---|---|---|---|---|---|
| 15% | 13,459 | 4,678 | 8,054 | 11,450 | -3,949 | -3,949 | 12,227 |
| 17% | 17,122 | 9,161 | 11,488 | 15,144 | 377 | 377 | 7,901 |
| 20% | 20,564 | 13,864 | 14,761 | 18,684 | 5,097 | 5,097 | 3,180 |
| 23% | 21,440 | 16,045 | 15,754 | 19,725 | 7,689 | 7,689 | 589 |
| 24% | 21,163 | 16,210 | 15,597 | 19,522 | 8,097 | 8,097 | 276 |
| 25% | 20,607 | 16,096 | 15,199 | 19,045 | 8,278 | 8,278 | 833 |
| 28% | 17,034 | 13,896 | 12,432 | 15,779 | 7,389 | 7,389 | 4,406 |
| 32% | 8,507 | 7,190 | 5,880 | 7,829 | 3,567 | 3,567 | 12,933 |

- **The best worst case is 25%.** At that rate the profit is at least 8,278 per applicant in every scenario. In the base case it earns 20,607, about 4% less than the best rate (23%), and it places fewer loans.
- **The least regret is 24%.** It is never more than 276 below the best rate of any scenario.
- **Low rates lose money.** In `all_three`, every rate up to 16% loses money and 17% barely breaks even.
- **Not every stress test has an answer.** If no rate earns money in all the scenarios, the command says so, and the least-regret rate is not a recommendation to lend.

## Use it with your own numbers

Replace `--amount`, `--funding`, `--pd`, `--lgd`, `--opex`, `--rmax` and `--rho` with yours, and write the scenarios you fear in `--scenario`. Units: `--funding` and `--pd` are percent, `--lgd` is a fraction from 0 to 1, and in a scenario `funding=+3` and `pd=+2` are percentage points. Use `--seed` so everyone on the team sees the same numbers, and `--config` to keep the assumptions in a file that can be reviewed.

## What it does not do

- **It does not predict defaults or losses.** It shows how much the answer moves when the assumptions move.
- **The shocks are independent.** A sector crisis that hits funding, defaults and collateral for the same cause is not modeled; `all_three` only applies the three at once.
- **The default probability is over 12 months** and profit is over the life of the loan, not discounted, as in the [vehicle case](credit-b2b-vehicle.md#what-it-does-not-model).
