# Using prezzio from an AI agent

Two ways, depending on what your agent can do:

- **MCP server** (`src/mcp.js`): the agent gets six tools and you talk to it in plain language. Works with any client that runs local MCP servers over stdio.
- **Terminal**: an agent that can run commands reads [`AGENTS.md`](../AGENTS.md) and calls the CLI with `--format json`.

## The tools

| Tool | What it answers | It requires (ask the user) |
|---|---|---|
| `price_sweep` | Which price maximizes revenue, and which maximizes profit | `wtp_min`, `wtp_max`, `min_price`, `max_price` |
| `price_check` | What share of customers buys at one price | `price`, `wtp_min`, `wtp_max` |
| `rate_sweep` | Which annual rate of a loan earns the most per applicant | `min_rate_pct`, `max_rate_pct`, `funding_cost_pct`, `lgd_pct`, `rmax_min_pct`, `rmax_max_pct` |
| `rate_stress` | Which loan rate still earns money under worse conditions | the same as `rate_sweep`, plus your own `scenarios` (or the illustrative `presets`) |
| `rate_losses` | How wide the profit is with simulated defaults, and which rate holds up in a bad year | the same as `rate_sweep`, plus `default_correlation` |
| `rate_calibrate` | Fit the loan model to your portfolio from aggregates by rate band | `bands` (rate, applicants, booked, defaulted), `pd_sigma`, `pd_sensitivity` |

The assumptions are **required**: without them the tool returns an error that tells the agent to ask you instead of guessing. Every answer repeats the assumptions used (for the loan rate, separating what you gave from the defaults in effect) and ends with a caveat. It warns when the best point sits at the edge of the range tested.

`rate_stress` takes scenarios that **shift** your assumptions (`{"name": "fuel", "funding_cost_pct": {"add": 2}, "pd_median_pct": {"mul": 1.5}}`). If you give none it uses the presets `adverse` and `severe`, which are illustrative and are flagged as such in the answer: the agent should ask you which conditions you fear. If no rate earns money in every scenario, the answer says so.

`rate_losses` needs `default_correlation` (0 = independent), which a snapshot of a portfolio cannot measure: if you have no figure the agent should try several values and say they are illustrative. `rate_calibrate` needs `pd_sigma` and `pd_sensitivity` because aggregates cannot identify them: the answer shows how the estimates move when they change, says whether the model reproduces your bands (`fit_ok`), and returns `inputs_for_rate_tools` ready for the other loan tools. See [Credit](credit.md).

Try it by hand, without any agent:

```bash
printf '%s\n' '{"jsonrpc":"2.0","id":1,"method":"tools/list"}' | node src/mcp.js
```

## Connect it

Use the absolute path of your clone. These are the usual forms; client configuration changes between versions, so check your client's MCP documentation if one does not load.

**Claude Code**

```bash
claude mcp add prezzio -- node /path/to/prezzio/src/mcp.js
```

**Claude Desktop** (`claude_desktop_config.json`), **Cursor** (`.cursor/mcp.json`)

```json
{ "mcpServers": { "prezzio": { "command": "node", "args": ["/path/to/prezzio/src/mcp.js"] } } }
```

**opencode** (`opencode.json`)

```json
{ "mcp": { "prezzio": { "type": "local", "command": ["node", "/path/to/prezzio/src/mcp.js"] } } }
```

## Agents that cannot run a local server

- **Devin and other cloud agents** work in their own machine: point them to the repo and `AGENTS.md`, they run the CLI there. They cannot reach a server on your computer.
- **ChatGPT** connects to remote (HTTPS) servers, not to a process on your machine. Using prezzio there needs the server hosted somewhere reachable, which this repo does not do yet.

## A conversation

> **You:** What should I charge for my coffee? Cost $1.50; I think people pay between $3 and $8.
>
> **Agent** (calls `price_sweep` with those assumptions): *Under your assumptions ($3-$8, cost $1.50), revenue peaks at $4.00 and profit at $4.75, where about 65% of customers buy. The best profit price moves with the range you assume, so I would test $4 and $5 with real customers before choosing.*

If you had not given the range, the agent should have asked first.
