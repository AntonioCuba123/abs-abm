# Assumptions

Customers are synthetic: every result rests on assumptions you make. This table says, for each command, which one matters most and how to check it against the real world.

| Command | What you are assuming | How to verify it with real customers |
|---|---|---|
| `abs 49`, `abs sweep` | How much customers are willing to pay (`--wtp`, $30–$80 by default) | Ask what they pay today and what they would pay; or compare with a real conversion (`abs check`) |
| `--wtp-grid` | That one of your scenarios contains the real WTP range | Check which price holds up in all scenarios, then test that price |
| `abs experiment` | Your WTP assumption is the real market: it measures the cost and speed of testing prices in that market | Run it with a narrower and a wider `--wtp` and see whether the conclusion (visitors needed, best strategy) changes |
| `abs learn` | That one multiplier on every WTP explains your real results, and the prior width (`--prior-sd`) says how unsure you were | The fit check per result; add results at other prices and see whether the shape still fits |
| `--wtp-file`, `abs survey` | That people answer a survey the way they would buy | Compare the simulated conversion with a real one (`abs check`) |
| `--distribution`, segments | The shape of WTP (skewed) and the share of each segment | Segment sizes from your own customers; compare per segment |
| `--features`, `--feature-weights`, `--must-have` | Which features customers need, how much each weighs, and which are deal-breakers | Ask which feature would make them not buy; watch which features trials actually use |
| `abs impact` | The same weights and must-haves, applied to one change at a time | Build the cheapest version of the top feature and measure |
| `--switching-cost`, `--incumbent-share`, `--incumbent-price` | How many use an alternative, what it costs them to move, and what they pay it | Ask current users; read the alternative's real price |
| `--churn`, `--horizon`, `--discount`, `--cac` | A constant monthly churn, the months you count and what a buyer costs to win | Your own retention data or an early pilot; your real marketing spend per buyer |
| `tools/anchors` | That shelf prices of comparable products are a reasonable anchor | They are what sellers charge, not what buyers are willing to pay: confirm with customers |
| Any command | That the model's simplifications do not matter ([Limitations](limitations.md)) | A small real price test |

A useful rule: if the best price changes a lot when you change an assumption, do not decide with the simulator. Use it to choose two or three prices and test them.
