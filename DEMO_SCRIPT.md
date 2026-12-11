# Demo Video Script: prezzio, rehearse your price before you launch (1 minute)

Every command and output below is real (`--seed 1`, so you can reproduce it). The story: a $49 tool with a $20 unit cost. You believe customers would pay between $40 and $90.

## Scene 1: The problem (0:00-0:07)
**Visual:** On-screen title: "Which price do I launch with?"
**Audio:** "You are about to launch a product. Guessing the price is expensive. Let's rehearse it with synthetic customers first."

## Scene 2: One price (0:07-0:20)
**Visual:** Terminal
**Code:**
```bash
git clone https://github.com/AntonioCuba123/prezzio && cd prezzio
node src/cli.js 49 --wtp 40,90 --cost 20 --seed 1
```
**Output (excerpt):**
```
PMF Score: 86.67%
Buy: 26 of 30 agents (maybe: 4, no-buy: 0)
Expected profit per potential customer: $25.13 (unit margin $29.00)
```
**Audio:** "One command: at $49, 26 of 30 synthetic customers buy and each potential customer is worth $25 of profit. No installation: it has no dependencies."

## Scene 3: The best price (0:20-0:33)
**Visual:** Terminal, the profit bars grow
**Code:**
```bash
node src/cli.js sweep 40 90 --step 10 --wtp 40,90 --cost 20 --seed 1
```
**Output (excerpt):**
```
     $50   80.2%    $40.08    $24.05  ████████████████████████ ◀ max revenue, max profit
     $60   58.9%    $35.34    $23.56  ████████████████████████
Price that maximizes profit:   $50  ($24.05 per potential customer)
```
**Audio:** "Sweep the whole range: profit peaks around $50. Notice $60 earns almost the same with fewer customers."

## Scene 4: What if I am wrong? (0:33-0:47)
**Visual:** Terminal, three WTP ranges appear
**Code:**
```bash
node src/cli.js sweep 40 90 --step 10 --cost 20 --wtp-grid "40,90;30,70;50,110" --seed 1
```
**Output (excerpt):**
```
Best worst case: $50 (profit is at least $14.97 in every scenario)
The best price moves from $50 to $60 depending on the WTP range: the assumption matters, so check it against real customers.
```
**Audio:** "The big assumption is how much people will pay. Try three versions of it: $50 holds up in all of them."

## Scene 5: After a real week (0:47-0:57)
**Visual:** Terminal
**Code:**
```bash
node src/cli.js check 49 --buyers 31 --total 200 --wtp 40,90
```
**Output (excerpt):**
```
✘ Mismatch: your real conversion is below almost every simulated cohort
  For example --wtp 23.87,53.71 instead of 40,90.
```
**Audio:** "Launch, then tell it what really happened: 31 of 200 bought. The simulation says your WTP assumption was too high, and by how much."

## Scene 6: Conclusion (0:57-1:00)
**Visual:** Back to the project title
**Closing text:** "prezzio on GitHub: github.com/AntonioCuba123/prezzio"
**Audio:** "A rehearsal, not a crystal ball: use it to pick two or three prices, then test them with real people."
