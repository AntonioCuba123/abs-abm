# Instructions for AI agents (prezzio)

prezzio rehearses a **price** or the **annual rate of a loan** with synthetic customers. It compares scenarios; it does not predict sales or defaults.

## The rule that matters

The user's **assumptions are inputs, not details you can fill in**: what customers would pay (the WTP range), the cost per unit, the cost of funds, the loss given default, the rates applicants would accept. If the user has not given one, **ask**. Never invent it, and never present a result without saying which assumptions produced it. The numbers depend mostly on them.

When you answer, give: the assumptions used, the best price or rate and what it earns, how wide the spread is (p10-p90), and what to check with real data. Warn if the best point sits at the edge of the range tested.

## If you have the MCP tools (`price_sweep`, `price_check`, `rate_sweep`, `rate_stress`, `rate_losses`, `rate_calibrate`)

Use them: they require the assumptions and echo them back. Setup in `docs/agents.md`.

## If you only have a terminal

Run from the repo root (Node 14+, no install). Add `--format json` and read stdout (the "Tip" line goes to stderr).

```bash
# one price (WTP range 3-8): share who buy
node src/cli.js 5 --wtp 3,8 --seed 1 --format json

# sweep prices 3..10, unit cost 1.5
node src/cli.js sweep 3 10 --step 0.25 --wtp 3,8 --cost 1.5 --seed 1 --format json

# sweep loan rates 15%..70%
node src/credit-cli.js 15 70 --step 1 --funding 8 --lgd 0.6 --rmax 20,60 --agents 1000 --runs 10 --seed 1 --format json
```

After `npm link` the commands are `prezzio` and `prezzio-credit` (aliases `abs`, `abs-credit`).

Units, a classic trap: in the credit CLI `--funding`, `--rmax`, `--pd`, `--cap` and `--max-pd` are **percent**, but `--lgd` is a **fraction 0-1** (`--lgd 0.6`). In the credit JSON the rates are fractions (`0.15` is 15%). In `abs-credit stress --scenario`, `funding=+3` and `pd=+2` are percentage **points**, `lgd` and `rho` are fractions, `x2` multiplies and a plain value sets it.

## Where things are

- `src/simulation.js`, `src/credit.js`: the engines. `src/data.js`: survey and CSV readers. `src/style.js`: green terminal style (never in json/csv or piped output).
- `src/cli.js` is only the entry point. The `abs` command lives in `src/cli/`: `args.js` (reads the command line and `--config`), `context.js` (validates every option once), `commands/*.js` (one file per command), `print.js` (human output), `usage.js` (the `--help` text), `lessons.js` (the data of `abs practice`).
- `abs practice` runs real commands; `test/practice.test.js` checks that every claim a lesson makes is true of the output. Change a lesson and the test tells you if the text stopped being true.
- `test/structure.test.js` keeps every module under 300 lines: split before it grows back.

## Working on this repo

- `npm test` must pass (Node 18, 20, 22 in CI). No dependencies: keep it that way.
- Results stay identical when an option is off. If you change the engine, compare against `main` with a fixed seed.
- Numbers quoted in the README and docs are pinned by tests (`test/icp.test.js`, `test/rules.test.js`); `docs/reference.md` must contain the current `--help`.
