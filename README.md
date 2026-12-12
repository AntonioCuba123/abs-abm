# prezzio: Rehearse a price or a loan rate before you launch

[![CI](https://github.com/AntonioCuba123/prezzio/actions/workflows/ci.yml/badge.svg)](https://github.com/AntonioCuba123/prezzio/actions/workflows/ci.yml)

<table>
<tr>
<td width="50%" valign="top" align="center">
<b>A price</b><br>
<img src="docs/story-2-agents.gif" alt="999 synthetic customers turn green, amber or red as the price moves; the buyers send coins to the register" width="100%"><br>
<sub>Which price earns the most?<br><code>node src/cli.js sweep 20 100 --cost 20</code></sub>
</td>
<td width="50%" valign="top" align="center">
<b>The interest rate of a loan</b><br>
<img src="docs/credit.gif" alt="Bars of profit by rate: take-up falls and the risk of booked loans rises as the rate goes up" width="100%"><br>
<sub>Which annual rate earns the most?<br><code>node src/credit-cli.js 15 70 --step 1</code></sub>
</td>
</tr>
</table>

A price, or the interest rate of a loan, is cheap to change in theory and expensive to get wrong in practice. Surveys take weeks and real tests need customers (or a portfolio) you may not have yet. **prezzio** lets you rehearse first: it creates synthetic customers or applicants, sweeps the variable you control, and shows how much the answer moves if your assumptions are wrong.

| | Price | Loan rate |
|---|---|---|
| The question | Which price earns the most? | Which annual rate earns the most? |
| What goes wrong | Too low and everyone buys while you leave money on the table. Too high and nobody buys, and you find out *after* you built the product | Too low and you lend at a loss once funding costs and defaults are counted. Too high and the **good borrowers leave first** (adverse selection): you find out months later, in the portfolio |
| Who is simulated | Customers with a **willingness to pay**, features they need and a tolerance | Applicants with the **highest rate they would accept** and a **default probability** |
| Command | `prezzio` (also `abs`) | `prezzio-credit` (also `abs-credit`) |
| What you get | The prices that maximize **revenue** and **profit**, how sure the answer is, which price survives a wrong assumption | Take-up, the risk of the loans actually booked and the **profit** per rate; which rate holds up under stress; how wide the profit is if defaults move together; a fit to your portfolio |
| Start here | [Price](#price-the-first-run) | [Loan rate](#loan-rate-the-first-run) |

In both, it shows what to verify with real data. Command line and library, no dependencies, just Node.js.

It is for a **new idea**, for a **running business** that wants to raise, lower or launch something, and for **small businesses** (a cafe, a workshop, a professional service).

> **This is a tool for exploring scenarios, not a market study or a credit model.** Customers and applicants are synthetic. Willingness to pay is **your assumption** (or your survey), not measured behavior: $30–$80 by default; set it with `--wtp`. For loans, the rate applicants tolerate, their default probability and the loss on default are also **assumptions**: the defaults are illustrative and must be replaced with your portfolio. Treat every result as a hypothesis to check with real data.

## Contents

[Try it](#try-it) · [Install](#install-and-requirements) · [See it in action](#see-it-in-action) · [Price in five steps](#how-to-use-it-for-a-price-in-five-steps) · [Your ideal customer](#define-who-you-sell-to-your-ideal-customer-icp) · [Loan rate step by step](#how-to-use-it-for-a-loan-rate) · [From code](#use-it-from-code) · [AI agents](#use-it-with-ai-agents) · [Which command](#which-command-do-i-use) · [Limits](#what-it-does-not-do) · [Project layout](#project-layout) · [Tests](#tests) · [Documentation](#documentation)

## Try it

The package is not published on npm yet. Clone the repo (Node.js 14+). Pick the question you have; each takes seconds.

```bash
git clone https://github.com/AntonioCuba123/prezzio
cd prezzio
```

### Price: the first run

```bash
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

### Loan rate: the first run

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

### Learn it by doing (price and loan rates)

```bash
node src/cli.js practice      # the list of lessons
node src/cli.js practice 1    # start here
```

Eight short lessons: one price, a price curve, a wrong assumption, how sure a number is, features, subscriptions, loan rates and checking against reality. Each one runs a real command with a fixed seed (your output matches the text), explains how to read it, suggests variations to try and names the mistake it prevents. Nothing to install and no files needed.

## Install and requirements

- **Node.js 14 or newer.** No dependencies to install: the package has none.
- **Not on npm yet.** Clone the repository and run the scripts from it: `node src/cli.js` (price), `node src/credit-cli.js` (loan rate) and `node src/mcp.js` (agents).
- **Shorter commands.** `npm link` inside the clone installs `prezzio` and `abs` (price), `prezzio-credit` and `abs-credit` (loan rate) and `prezzio-mcp` (agent server).
- **PowerShell.** Through the `npm link` commands, an unquoted list such as `--wtp 100,300` reaches the program separated by a space. Ranges (`--wtp`, `--rmax`) and the lists `--observed`, `--strategies` and `--scenarios` accept a comma or a space. For `--features`, `--must-have`, `--feature-weights`, `--scenario` and `--wtp-grid`, whose items may contain spaces or a `;`, put the value in quotes: `abs 5 --features "a,b,c"`.
- **Runs locally.** The engine makes no network calls and your assumptions never leave your machine. A run with 5 scenarios, 26 rates and 20 replicas each takes a few seconds on a laptop.

![Terminal: clone the repository and run the first command](docs/install.gif)

## See it in action

The animations are built from the real output of the engine and the CLI (`tools/gifs` generates them), not drawn by hand. The credit stress animation also renders the output of a live run; its generator is not in this repository.

### The price

**How it works.** Each synthetic customer decides on its own: it buys if the price is within its willingness to pay, hesitates ("maybe") when the price is slightly over or a feature is missing, and walks away beyond that. Guide: [Concepts](docs/concepts.md).

![Each agent decides on its own whether to buy, hesitate or leave](docs/how-it-works.gif)

**How to read the PMF Score.** A high PMF Score at a low price is not a good business: revenue and profit are what decide. Guide: [Concepts](docs/concepts.md).

![Reading the PMF Score at different prices](docs/pmf.gif)

**Price sweep.** Try every price in a range and keep the best one by revenue and by profit. Guide: [Pricing](docs/pricing.md).

![A price sweep marking the optimum](docs/sweep.gif)

**Revenue, profit and the optimal price.** A higher unit cost pushes the profit-maximizing price up; the revenue-maximizing one does not move. Guide: [Pricing](docs/pricing.md).

![Unit cost moves the best price by profit](docs/profit.gif)

**Fixed costs and break-even.** Will the launch pay for itself? `--fixed-cost` and `--market-size` add break-even units and net profit. Guide: [Pricing](docs/pricing.md).

![Break-even units at each price](docs/fixed-cost.gif)

**How sure is the answer.** More agents and more runs give a steadier answer; P10, P50 and P90 show the spread. Guide: [Pricing](docs/pricing.md).

![The spread of the PMF Score with few and many agents](docs/spread.gif)

**The input that matters most.** A different willingness-to-pay range gives a different best price. Describe your customers with `--wtp`. Guide: [Calibration](docs/calibration.md).

![Three WTP ranges, three different best prices](docs/wtp-range.gif)

**Which price survives being wrong.** `--wtp-grid` runs the sweep under several WTP ranges and finds the price that holds up in all of them. Guide: [Calibration](docs/calibration.md).

![A sensitivity grid across WTP ranges](docs/sensitivity.gif)

**Calibrate with your own data.** Survey answers become the market (`--wtp-file`), with a smoothing option for small samples. Guide: [Calibration](docs/calibration.md).

![Forty survey answers become the simulated market](docs/calibrate.gif)

**Check against reality.** `abs check` tells you whether the simulation agrees with a real conversion. Guide: [Calibration](docs/calibration.md).

![Comparing the simulation with an observed conversion](docs/check.gif)

**Real results correct your assumption.** `abs learn` learns one correction to your WTP scale from observed results; x1 means your assumption was right. Guide: [Calibration](docs/calibration.md).

![Learning the WTP scale from real results](docs/learn.gif)

**Import a pricing survey.** Gabor-Granger and Van Westendorp surveys: where people stop objecting. Guide: [Calibration](docs/calibration.md).

![Importing a Van Westendorp survey](docs/survey.gif)

**Which feature moves the most buyers.** `abs impact` ranks the features you could add (or lose) by the buyers they bring. Guide: [The market](docs/market.md).

![Ranking features by their impact on buyers](docs/impact.gif)

**Competition as a switching cost.** Customers who already use an alternative need a reason to move. Guide: [The market](docs/market.md).

![A switching cost and an incumbent share](docs/switching.gif)

**A customer is worth more than one payment.** With churn, the simulator reports lifetime value and payback against your acquisition cost. Guide: [Subscriptions](docs/subscriptions.md).

![Lifetime value, churn and payback](docs/ltv.gif)

**How many visitors does a price test need.** `abs experiment` shows who finds the best price by testing it, and how fast. Guide: [Pricing](docs/pricing.md).

![Simulated price tests and the visitors they need](docs/experiment.gif)

### The rate of a loan

![Bars of profit by rate: take-up falls and the risk of booked loans rises as the rate goes up](docs/credit.gif)

`abs-credit` sweeps the annual rate and shows take-up, the risk of the loans actually booked and the profit per applicant. The next animation is a live run of the stress test, with captions in Spanish: [which risk hurts the most](docs/credit-stress-example.md).

![Live run of abs-credit stress: a command, four scenarios, the profit by rate and the rate that holds up](docs/credit-stress.gif)

## How to use it for a price in five steps

1. **Rehearse a price.** Say how much you think customers pay: `abs 49 --wtp 30,80`.
2. **Find the best price.** `abs sweep 20 100 --cost 20` draws the price curve and marks the optimum by revenue and by profit. → [Pricing](docs/pricing.md)
3. **Test your assumption.** `abs sweep 20 100 --cost 20 --wtp-grid "20,70;30,80;40,100"` shows which price survives if the WTP range is wrong. → [Calibration](docs/calibration.md)
4. **Bring evidence.** Replace the assumption with survey answers (`--wtp-file`, `abs survey`) and compare the model with a real conversion (`abs check`), or learn from real results how far your assumption is off (`abs learn`). → [Calibration](docs/calibration.md)
5. **Decide, then verify.** Use the simulator to pick two or three prices, and test those with real customers.

When the market is less simple: skewed WTP and segments, a competitor your customers use today, features that matter more or less, or a subscription with churn. → [The market](docs/market.md) · [Subscriptions](docs/subscriptions.md)

## Define who you sell to: your ideal customer (ICP)

By default the simulator uses a generic market (customers who would pay $30–$80). That says nothing about *your* customers: a $99 product shows 0% there. Describe your **ideal customer profile** with the three persona parameters and simulate only them.

| Parameter | What it is | What it does in the model |
|---|---|---|
| `wtpRange` | `[min, max]` your ICP would pay | The one that moves the result most. In the CLI: `--wtp 50,150` |
| `featuresNeeded` | Features this customer needs | They only count if you also declare `featuresOffered`. Agents buy if you cover at least 50% of what they need |
| `toleranceMultiplier` | Scales the price tolerance of this customer | Changes how many non-buyers fall in "maybe" instead of "no-buy". It does **not** change who buys, so the PMF Score does not move |

```js
const { runMonteCarlo } = require('./src/simulation');

const features = ['Gestión de inventario', 'Optimización de rutas', 'Pedidos a proveedores', 'Reporte de mermas'];

// SaaS for restaurants at $99/month: owners who would pay $50-$150 and need those four features
const r = runMonteCarlo({
  price: 99, tolerance: 12, runs: 200, seed: 1, numAgents: 30,
  persona: { wtpRange: [50, 150], featuresNeeded: features },
  featuresOffered: features
});
console.log(r.pmfScore); // { mean: 51.75, p10: 40, p50: 50, p90: 63.66 }
```

What changes when you describe the customer (all with `seed: 1`, 200 runs of 30 agents; the same snippet reproduces every row):

| Who you simulate, at $99 | PMF Score (mean) |
|---|---|
| The default market ($30–$80) | 0% |
| Your ICP, WTP $50–$150 (price only, no features declared) | 51% |
| Your ICP, WTP $50–$150, and you cover all 4 features they need | 52% |
| ...and you cover only 2 of the 4 | 52% (half the features is enough to buy) |
| ...and you cover only 1 of the 4 | 0% |

The same ICP across prices (all four features offered): **$79 → 71%**, **$99 → 52%**, **$129 → 21%**. To find the best price for that customer: `node src/cli.js sweep 60 160 --wtp 50,150 --cost 30`.

> **It is still your assumption.** The ICP's willingness to pay and needs are what *you* believe about those customers, not data about restaurants. The PMF Score compares scenarios; it is not a probability of success. Check the range against real customers (`abs check`, `abs learn`). To simulate several groups at once (a price-sensitive one and a premium one), use `segments`: see [The market](docs/market.md).

## How to use it for a loan rate

The loan path goes from a first sweep to a stress test, a view of the worst years and a fit to your portfolio. Each step answers a different question and every default is an assumption to replace with your own.

1. **Sweep the rate.** `abs-credit 15 70` shows take-up, the risk of the booked loans and the profit per applicant at each rate, and marks the best one.
2. **Put in your economics.** `--funding 9 --lgd 0.7 --term 36 --amount 8000 --opex 100`: cost of funds, loss given default, term, principal and cost per loan.
3. **Say who your applicants are.** `--rmax 25,70` (rates they would accept), `--pd 5` (median default probability) and `--rho 0.5` (how strongly riskier applicants tolerate higher rates; `0` turns adverse selection off).
4. **Add the constraints.** `--cap 36` for a legal maximum rate and `--max-pd 8` to reject applicants above a default probability.
5. **Stress it.** `abs-credit stress` runs the same sweep under worse assumptions and finds the rate that holds up (below).
6. **Look at the bad years.** `abs-credit losses` simulates defaults that can move together and shows the spread of the profit, not only the average (below).
7. **Fit it to your portfolio.** `abs-credit calibrate portfolio.csv` estimates the acceptance range, the median default and `rho` from your numbers by rate band, and says what they cannot tell (below).
8. **Check the assumptions, then verify.** The slope of default against rate moves the optimum the most and a single snapshot of a portfolio cannot measure it. Use the result to choose rates to test with real applicants. → [Credit](docs/credit.md)

### Stress test: which rate holds up

`abs-credit stress` runs the same sweep under worse assumptions and shows which rate still earns money in all of them.

```bash
node src/credit-cli.js stress 10 35 --step 1 --amount 160000 --term 48 \
  --funding 8 --pd 4 --lgd 0.35 --opex 2500 --rmax 12,35 --rho 0.5 --seed 42 \
  --scenario "funding_up:funding=+3" --scenario "default_x2:pd=x2" \
  --scenario "collateral_loses_value:lgd=+0.15" --scenario "all_three:funding=+3,pd=x2,lgd=+0.15"
```

With those illustrative assumptions the best rate barely moves (23% to 25%) while the profit falls up to 61%; the rate that best survives the worst case is 25% and the one with the least regret is 24%. No rate holding up is also a valid answer, and the command says so. Full reading, with every number and what it does not do: [Credit stress: which risk hurts the most](docs/credit-stress-example.md). A second case, vehicle loans to businesses: [worked case](docs/credit-b2b-vehicle.md).

### Simulated defaults: how wide is the profit

The sweeps return expected values, so a portfolio always earns the average. `abs-credit losses` builds many portfolios in which each loan defaults or not, and `--default-corr` sets how much defaults move together through a shared shock.

```bash
node src/credit-cli.js losses 15 45 --step 5 --seed 1 --default-corr 0.3 --sim-runs 400
```

The correlation does not change the expected loss, only its spread. With the illustrative defaults, at a 30% rate the mean profit stays near 585 per applicant while the 5th percentile falls from 556 (independent defaults) to 133 (correlation 0.3), and the best rate in a bad year moves from 35% to 45%. The correlation is an assumption: a snapshot of a portfolio does not measure it. → [Credit](docs/credit.md#simulated-defaults-how-wide-is-the-profit)

### Calibrate with your portfolio

```bash
node src/credit-cli.js calibrate examples/credit-portfolio-synthetic.csv
```

Give one row per rate band you really offered (rate in %, applicants, booked, defaulted within 12 months). It estimates the acceptance range, the median default probability and `rho` with standard errors, tells you if the model reproduces your bands, and prints the command to run with those numbers. Aggregates cannot separate the dispersion of risk, the slope of default against the rate and `rho`, so the first two are assumptions you provide and the output shows how much the estimates move when you change them. The example file is synthetic. → [Credit](docs/credit.md#calibrate-from-your-portfolio)

How this sits next to a scoring model, and what it does not claim: [next to a scoring model](docs/credit-hybrid.md).

## Use it from code

```js
const { quickValidate, sweepPrices } = require('./src/simulation');

quickValidate(49, 15, {}, { unitCost: 20, seed: 8 }).expectedProfit;                 // profit per potential customer
sweepPrices({ minPrice: 20, maxPrice: 100, step: 10, unitCost: 20 }).best.profit.price; // best price by profit
```

The loan engine is in `src/credit.js` (`sweepRates`, `stressRates`, `simulateSweep`) and the calibration in `src/credit-calibrate.js` (`calibrate`). Full guide, with the persona, the options and the result shape: [Library](docs/library.md).

## Use it with AI agents

`prezzio-mcp` is an MCP server over stdio. The agent gets six tools and you ask in plain language:

| Tool | What it answers |
|---|---|
| `price_sweep` | Which price maximizes revenue, and which maximizes profit |
| `price_check` | What share of customers buys at one price |
| `rate_sweep` | Which annual rate of a loan earns the most per applicant |
| `rate_stress` | Which loan rate still earns money under worse conditions |
| `rate_losses` | How wide the profit is with simulated defaults that can move together |
| `rate_calibrate` | Fit the loan model to your portfolio by rate band |

The assumptions are required: without them the tool returns an error that tells the agent to ask you instead of guessing.

```bash
claude mcp add prezzio -- node /path/to/prezzio/src/mcp.js
```

Setup for Claude Desktop, Cursor and opencode, and how a terminal agent uses `AGENTS.md`: [AI agents](docs/agents.md).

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
| Which loan rate survives worse conditions? | `abs-credit stress 15 70` | [Credit](docs/credit.md) |
| What do I lose if my riskiest applicants tolerate the highest rates? | `abs-credit 15 70 --rho 0.8` (vs `--rho 0`) | [Credit](docs/credit.md) |
| What if I reject risky applicants or have a legal cap? | `abs-credit 15 70 --max-pd 8 --cap 36` | [Credit](docs/credit.md) |
| How wide is the profit if defaults move together? | `abs-credit losses 15 45 --default-corr 0.3` | [Credit](docs/credit.md) |
| Can I fit the model to my portfolio? | `abs-credit calibrate portfolio.csv` | [Credit](docs/credit.md) |
| Use it from Node.js | `quickValidate`, `sweepPrices`, … | [Library](docs/library.md) |
| Ask in plain language from Claude, Cursor, opencode… | `prezzio-mcp` (MCP server) | [AI agents](docs/agents.md) |

Every option: [Reference](docs/reference.md) or `abs --help`. For each command, what you are assuming and what to verify with real customers: [Assumptions](docs/assumptions.md).

## What it does not do

- It **does not predict sales**: it compares scenarios with each other, and the answer depends on your assumption about willingness to pay.
- It **does not fit purchase history**; it can be calibrated with surveys and learn one correction to your WTP assumption from real results (`abs learn`).
- It **does not model** competitors that react, seasonality, capacity limits, or churn that changes with price.
- For loans, `abs-credit` is **one period and one product** (no prepayment, refinancing or delinquency stages), its defaults are **illustrative assumptions**, and `abs-credit calibrate` fits it only to **aggregates by rate band**, which leave some numbers unidentified. The central bank rate is an input through `--funding`, not something the model explains.

More in [Limitations](docs/limitations.md).

## Project layout

```
src/
  simulation.js     price engine: agents, Monte Carlo, sweeps, experiments, learning
  credit.js         loan-rate engine: adverse selection, default loss, stress scenarios, simulated defaults
  credit-calibrate.js  fit of the loan model to a portfolio by rate band
  stats.js          normal distribution helpers
  data.js           surveys and WTP files (CSV, Gabor-Granger, Van Westendorp)
  cli.js            entry of abs / prezzio        cli/  its commands (price, sweep, check, impact, learn, survey, experiment, practice)
  credit-cli.js     entry of abs-credit / prezzio-credit
  mcp.js            MCP server (six tools)
  style.js          terminal colors
docs/               guides, reference and the animations
examples/           runnable scripts and sample CSV files
test/               the test suites (run by npm test)
tools/              maintainer tooling: gifs, video and anchors (not part of the package)
site/               landing page
```

## Tests

```bash
npm test
```

The suites run in a row: the price engine, the loan engine, the ideal-customer section of this README, the rules of the model, the MCP server, the terminal style, the practice lessons, the repository structure, and the numbers and commands quoted by the credit pages. Documentation is tested too: every link and image must exist, `docs/reference.md` must contain the current `abs --help`, and the figures quoted in the credit pages are recomputed from the engine. More in [Development](docs/development.md).

## Documentation

- [Concepts](docs/concepts.md): how the agents decide and how to read a result
- [Pricing](docs/pricing.md): sweeps, revenue and profit, fixed costs, spread
- [Calibration](docs/calibration.md): from assumption to evidence
- [The market](docs/market.md): segments, competition, features
- [Subscriptions](docs/subscriptions.md): retention and lifetime value
- [Credit](docs/credit.md): choose the rate of a loan (adverse selection and default loss)
- [Library](docs/library.md) · [Reference](docs/reference.md) · [Assumptions](docs/assumptions.md) · [Limitations](docs/limitations.md) · [Development](docs/development.md)

[Changelog](CHANGELOG.md) · [MIT license](LICENSE) · [Code of conduct](CODE_OF_CONDUCT.md)
