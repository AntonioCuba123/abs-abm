# Credit: a worked case, vehicle loans to businesses

Three exercises on one synthetic case: a lender that finances vehicles for companies. They show what the credit simulator can answer today, and where it stops.

> **Scenario tool, not a credit model, and not legal advice.** Everything below is an illustrative assumption: the applicants, the risk, the loss on default and the rates they would accept are not measured. Nothing here is a regulatory limit, and this page does not give legal rules (the last section says what the official sources cover and what was read): rules, legal caps and provisioning depend on the type of lender and operation, and need the official text and a legal review. If a legal maximum rate applies to your operation, verify it and pass it with `--cap`.

## The case

| Assumption | Value | Where it comes from |
|---|---|---|
| Loan | 160,000 (vehicle 200,000, 20% down) over 48 months | illustrative |
| Cost of funds | 8% a year | `--funding 8` |
| Median default probability | 4% **over 12 months** (the engine converts it to the 48-month term) | `--pd 4` |
| Loss given default | 35% of the outstanding balance | `--lgd 0.35`: a number **you** choose, it is not derived from the loan-to-value |
| Cost per loan granted | 2,500 | `--opex 2500` |
| Highest rate each applicant would accept | between 12% and 35% | `--rmax 12,35`: an assumption, not data |
| Adverse selection | 0.5 (0 = none, 1 = risky applicants tolerate much higher rates) | `--rho 0.5` |

Profit is the expected profit over the life of the loan, per applicant (those who do not take the loan count as zero), **not discounted**. "Profit / amount" divides it by the amount lent, so loans of different size can be compared.

## Exercise 1: the rate and adverse selection

```bash
node src/credit-cli.js 10 35 --step 1 --amount 160000 --term 48 --funding 8 --pd 4 --lgd 0.35 --opex 2500 --rmax 12,35 --rho 0.5 --seed 42
```

Repeat with `--rho 0` and `--rho 0.8`:

| Scenario | Best rate | Approved | Take-up | PD of booked | Profit per applicant | Profit / amount |
|---|---|---|---|---|---|---|
| `--rho 0` (no adverse selection) | 23% | 100.0% | 52.5% | 5.0% | 22,931 | 14.3% |
| `--rho 0.5` (base) | 23% | 100.0% | 52.5% | 6.4% | 21,440 | 13.4% |
| `--rho 0.8` (strong) | 22% | 100.0% | 56.5% | 6.8% | 20,582 | 12.9% |

- The best rate barely moves with `--rho` (23% to 22%), but how much you **earn** does: 22,931 without adverse selection against 20,582 with strong adverse selection. Adverse selection changes your profit more than your price.
- **18% against 22%** (base case):

| Rate | Take-up | PD of booked | Profit per applicant |
|---|---|---|---|
| 18% | 74.1% | 5.2% | 18,537 |
| 22% | 56.6% | 6.2% | 21,357 |

  Charging 22% loses a quarter of the borrowers who would accept 18% (take-up 56.6% against 74.1%), but the ones who stay pay enough to earn more per applicant. The loan book is also riskier (6.2% against 5.2%).

## Exercise 2: loan size and loss on default

```bash
node src/credit-cli.js 10 35 --step 1 --amount 180000 --term 48 --funding 8 --pd 4 --lgd 0.45 --opex 2500 --rmax 12,35 --rho 0.5 --seed 42
```

Repeat with `--amount 160000 --lgd 0.35` and `--amount 140000 --lgd 0.25`:

| Scenario | Best rate | Approved | Take-up | PD of booked | Profit per applicant | Profit / amount |
|---|---|---|---|---|---|---|
| 180,000 and LGD 0.45 | 23% | 100.0% | 52.5% | 6.4% | 22,997 | 12.8% |
| 160,000 and LGD 0.35 (base) | 23% | 100.0% | 52.5% | 6.4% | 21,440 | 13.4% |
| 140,000 and LGD 0.25 | 23% | 100.0% | 52.5% | 6.4% | 19,596 | 14.0% |

- Compare **profit / amount**, not the absolute profit: the absolute figure rises with the loan size and says nothing about which loan is better.
- The best rate is the same in the three cases, because the applicants' acceptance does not depend on the amount or on the LGD in this model.
- **The LGD is an input.** A bigger down payment does not lower it by itself: you choose a smaller LGD, and the table shows what that choice is worth (14.0% against 12.8%). The engine does not model the value of the vehicle, its depreciation or the cost of recovering it.

## Exercise 3: stress

| | Funding | PD | LGD | Rho |
|---|---|---|---|---|
| Base | 8% | 4% | 0.35 | 0.5 |
| Adverse | 11% | 8% | 0.50 | 0.7 |
| Severe | 14% | 15% | 0.65 | 0.9 |

```bash
node src/credit-cli.js 10 35 --step 1 --amount 160000 --term 48 --funding 14 --pd 15 --lgd 0.65 --opex 2500 --rmax 12,35 --rho 0.9 --seed 42
```

The three scenarios in one command, with the rate that holds up across them (the `adverse` and `severe` presets are exactly these shifts):

```bash
node src/credit-cli.js stress 10 35 --step 1 --amount 160000 --term 48 --funding 8 --pd 4 --lgd 0.35 --opex 2500 --rmax 12,35 --rho 0.5 --seed 42
```

A defensive response to the severe case: a smaller loan, a lower assumed loss (a better guarantee) and a cap on the risk you accept: `--amount 140000 --lgd 0.55 --max-pd 8`.

| Scenario | Best rate | Approved | Take-up | PD of booked | Profit per applicant | Profit / amount |
|---|---|---|---|---|---|---|
| Base | 23% | 100.0% | 52.5% | 6.4% | 21,440 | 13.4% |
| Adverse: funding 11, PD 8, LGD 0.50, rho 0.7 | 25% | 100.0% | 43.7% | 15.4% | 6,932 | 4.3% |
| Severe: funding 14, PD 15, LGD 0.65, rho 0.9 | none is profitable | | | | |
| Defensive (severe, amount 140,000, LGD 0.55, `--max-pd 8`) | 20% | 21.6% | 1.6% | 5.9% | 84 | 0.1% |

- In the severe case **no rate in the range is profitable**: the simulator says so (`WARNING`, and `profitable: false` in the json). Read it as "there is no viable region with these assumptions", not as "the best rate is 35%".
- The defensive response only gets to break-even: it approves 21.6% of applicants, 1.6% end up booked, and the profit is 84 per applicant. It is a result about **not lending**, not about pricing.
- The stress is parametric. It changes funding, risk, loss and adverse selection together; it does not model fuel prices, the customers' revenue, or the correlation between defaults in a portfolio.

## Where to check the rules (reviewed on 2026-12-11, not legal advice)

This page does not summarize regulation as a whole. The sources below were read on the sites of the issuing bodies, and the table says **what was read and what was not**: some were read in full, others only in part, and one only through its official listing. Rules are amended; confirm the current text for your type of lender and operation with a legal review.

| Source | What was read | What it says (scope, not limits) | Not read |
|---|---|---|---|
| SBS, Resolution 3780-2011 | The original text, in a copy from the SBS site that already carries a later note on one chapter | [Regulation on credit risk management](https://intranet2.sbs.gob.pe/dv_int_cn/774/v3.0/Adjuntos/3780-2011.r.pdf), dated 31 March 2011. Its scope lists the financial-system companies, the state development banks and funds, and some cooperatives and benefit funds. Lending companies registered only for money-laundering prevention do not appear in that list | Amendments after that copy: use the consolidated version on the SBS site |
| SBS, Resolution 00053-2023 | The full text | [Regulation on model risk management](https://intranet2.sbs.gob.pe/dv_int_cn/2240/v1.0/Adjuntos/0053-2023.R.pdf), dated 6 January 2023. It applies to the companies in its scope that use models to manage risk. It defines a model broadly: a quantitative method that turns assumptions and data into estimates used to decide. It has staged compliance dates | Later amendments |
| SBS, Resolution 00650-2024 | The opening of the text on El Peruano: considerations, scope and definitions | [Registry norm](https://busquedas.elperuano.pe/dispositivo/NL/2264383-1), dated 22 February 2024. It covers exchange houses and lending or pawn companies, and its title says they are supervised for money-laundering and terrorism-financing prevention | The rest of the text (registration requirements, cancellation) |
| Law 31143 | The full text on El Peruano | [Law](https://busquedas.elperuano.pe/dispositivo/NL/1936151-1), published 18 March 2021. It makes the BCRP maximum rates apply **exclusively** to consumer credit, low-amount consumer credit, and credit for small and micro businesses | Later amendments |
| BCRP, maximum compensatory rate | The BCRP [page with the rates in force](https://www.bcrp.gob.pe/sistema-financiero/tasas-maximas-de-interes-compensatorio.html), checked on 10 December 2026 | The BCRP publishes it for soles and for dollars and recalculates it every six months. No figure is copied here | Circular 0008-2021-BCRP itself: the PDF could not be read |
| SUNARP, Resolution 013-2025-SUNARP/SN | The [resolution page](https://www.gob.pe/institucion/sunarp/normas-legales/6400970-013-2025-sunarp-sn) and the [collection of rules](https://www.gob.pe/institucion/sunarp/colecciones/66905-marco-normativo-del-sistema-informativo-de-garantias-mobiliarias-sigm) | Approves, on 22 January 2025, the directive on access to the movable-collateral information system (SIGM). The collection lists a separate resolution that starts the system on 2 March 2025, and others after it | The text of the directive |

What this means for the case, to confirm with legal advice:

- **The maximum rate may not apply to your borrowers.** According to the law, it covers consumer credit and credit for small and micro businesses. A vehicle loan to a medium or large company is outside those categories, unless the borrower falls in one of them. Do not pass `--cap` just because the option exists: pass it only if the cap applies to the operation.
- **Which regime your lender is in decides which rules apply.** The credit-risk regulation lists the supervised financial companies; a lending company registered only for money-laundering prevention is under a different norm.
- **A simulator used to manage risk can be a "model".** If a supervised company used a tool like this one to take risk decisions, the broad definition in the model-risk regulation may apply to it, with its validation and monitoring duties. This page does not say it does: ask your compliance team.

No limit or figure from these sources is copied here: they change, and they must come from the current official text.

## What it does not model

- The collateral: its value, depreciation, the loan-to-value and the cost of recovery. The LGD is typed in.
- Concentration by company, group or sector, and defaults that move together.
- The cost of capital and any risk-adjusted return measure.
- Discounting: the sums are not discounted.
- Accounting provisions, expected-credit-loss measures and regulation of any kind.
- Anything measured: calibrating the acceptance, the risk and the loss with the lender's own portfolio is the next step before any of this informs a decision. See [Credit](credit.md) for the assumptions the engine makes.
