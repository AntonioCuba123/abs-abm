# Credit: how it fits next to a scoring model

`abs-credit` and a credit scoring model answer different questions. This page says which one each answers, where they meet, and what this tool does not claim. It does not claim to be better than a scoring model, and it does not predict who will default.

## What each one is for

| | Scoring model (statistical, on loan-level history) | `abs-credit` (portfolio scenarios) |
|---|---|---|
| Question | How likely is **this applicant** to default? | Which **rate** should I offer, and what happens to the profit if conditions worsen? |
| Unit | The applicant | The portfolio and its rate |
| Input | Loan-level history with observed outcomes | Assumptions you state, optionally fitted to aggregates by rate band |
| Output | A score or a probability per applicant | Take-up, risk of the loans booked and profit per applicant, per rate and per scenario |
| Validated by | Out-of-time performance (discrimination, calibration) | It is not validated against outcomes; it compares scenarios |

## What this tool does

- **Chooses between rates** under stated assumptions: `abs-credit` sweeps the rate and shows take-up, the risk of the loans actually booked and the profit.
- **Stress-tests the answer**: `stress` runs the same sweep under worse funding, default or loss given default, and says which rate holds up. See [which risk hurts the most](credit-stress-example.md).
- **Shows the spread of the outcome**, not only the average: `losses` simulates defaults, optionally moving together, and reports a bad year as well as the mean. See [credit](credit.md).
- **Fits to aggregates** by rate band with `calibrate`, and says which numbers the aggregates cannot identify.

## What this tool does not do

- **It does not score applicants.** It has no per-applicant model and its synthetic applicants are not your customers. Do not use its output to approve or reject a person.
- **It does not predict.** The effect of a rate on take-up and default is an assumption, or a fit to the bands you give it. A fit that reproduces your bands says the model can describe them, not that it forecasts the next ones.
- **It has no out-of-time validation.** Nothing here has been checked against outcomes that happened after the data used to fit it.
- **One product, one period.** No prepayment, no delinquency stages, no path through time.

## How they can work together

A scoring model and this tool do not compete for the same job, so they can be used in sequence. These are suggestions for how to combine them; none of them has been tested here.

1. **The score decides who, the rate scenarios decide at what price.** Take the score bands your model produces, and run the rate sweep per band with that band's observed default and take-up as the assumptions. The sweep then shows how each band's best rate moves under stress.
2. **Use the score's own error as a stress.** If the score underestimates default in a bad year, run `stress` with the default probability multiplied (`--scenario "worse-scores:pd=x1.5"`) and see which rates still earn money.
3. **Ask what the score cutoff costs.** The tool can show how profit changes when you reject applicants above a default probability (`--max-pd`). It does not say whether the score ranks well.

## What would be needed to go further

The step from a scenario tool to a model that could be compared with a scoring model needs data this repository does not have:

- Loan-level history with outcomes, to calibrate and to validate out of time.
- Applicant attributes, to model per-applicant risk and behavior.
- A comparison on the same held-out loans, against the scoring model, with agreed metrics decided before looking at the result.

Until then, treat the output as a way to see how much an answer depends on its assumptions, as the other pages do. See [limitations](limitations.md).
