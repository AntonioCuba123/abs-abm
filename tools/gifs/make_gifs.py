"""Builds the README GIFs from REAL engine numbers (tools/gifs/gather.js) and real CLI output.

Maintainer tooling, not part of the npm package. Needs Python 3 with Pillow and imageio-ffmpeg and the
Windows fonts Georgia, Segoe UI and Consolas (the look follows SeeCode's dark skin).

    python tools/gifs/make_gifs.py <outdir> [name ...]
"""
import json, math, os, subprocess, sys, tempfile
from PIL import Image, ImageDraw, ImageFont
import imageio_ffmpeg

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.abspath(os.path.join(HERE, "..", ".."))
OUTDIR = sys.argv[1] if len(sys.argv) > 1 else os.path.join(REPO, "docs")
ONLY = sys.argv[2:]
W, H, FPS = 1280, 720, 12
FD = "C:/Windows/Fonts/"
def font(n, s): return ImageFont.truetype(FD + n, s)
f_title = font("georgia.ttf", 46); f_big = font("georgiab.ttf", 84); f_h = font("georgia.ttf", 34)
f_sub = font("segoeui.ttf", 30); f_mid = font("segoeuib.ttf", 28); f_small = font("segoeui.ttf", 24); f_tiny = font("segoeui.ttf", 20)
f_mono = font("consola.ttf", 19); f_mono_s = font("consola.ttf", 16); f_mono_b = font("consolab.ttf", 22); f_sym = font("seguisym.ttf", 17); f_emoji = font("seguiemj.ttf", 17)

# SeeCode dark skin
BG = (26, 26, 26); NODE = (34, 34, 34); LINE = (62, 62, 60); INK = (232, 230, 227); STRONG = (247, 246, 244)
MUTED = (169, 166, 161); SOFT = (117, 114, 110); ACC = (123, 147, 255); LINK = (60, 198, 196)
GRN = (143, 179, 148); AMB = (217, 169, 95); PUR = (169, 147, 204); RED = (208, 128, 107); BLU = (134, 165, 196)

# ---------------------------------------------------------------- data
DATA_PATH = os.path.join(tempfile.gettempdir(), "abs-abm-gif-data.json")
subprocess.run(["node", os.path.join(HERE, "gather.js"), DATA_PATH], check=True, cwd=REPO, stdout=subprocess.DEVNULL)
D = json.load(open(DATA_PATH, encoding="utf-8"))

def cli(*args, head=None):
    out = subprocess.run(["node", "src/cli.js", *args], cwd=REPO, capture_output=True, text=True, encoding="utf-8").stdout.rstrip("\n").split("\n")
    return out[:head] if head else out

def sh(cmd, head=None):
    out = subprocess.run(cmd, cwd=REPO, capture_output=True, text=True, encoding="utf-8", shell=True).stdout.rstrip("\n").split("\n")
    return out[:head] if head else out

# ---------------------------------------------------------------- toolkit
def ease(t): t = max(0.0, min(1.0, t)); return 1 - (1 - t) ** 3
def prog(t, t0, dur=0.6): return ease((t - t0) / dur)
def mix(a, b, k): return tuple(int(a[i] + (b[i] - a[i]) * k) for i in range(3))
def fade(c, a): return mix(BG, c, max(0.0, min(1.0, a)))
def tw(d, s, f): return d.textlength(s, font=f)
def center(d, y, s, f, fill, cx=W / 2): d.text((cx - tw(d, s, f) / 2, y), s, font=f, fill=fill)
def right(d, x, y, s, f, fill): d.text((x - tw(d, s, f), y), s, font=f, fill=fill)
def wrap(d, text, f, maxw):
    lines, cur = [], ""
    for w in text.split():
        trial = (cur + " " + w).strip()
        if tw(d, trial, f) <= maxw: cur = trial
        else: lines.append(cur); cur = w
    if cur: lines.append(cur)
    return lines
def money(v): return ("-" if v < 0 else "") + "$" + f"{abs(v):,.0f}"

def render(name, dur, draw, fadeio=0.3):
    if ONLY and name not in ONLY: return
    os.makedirs(OUTDIR, exist_ok=True)
    ff = imageio_ffmpeg.get_ffmpeg_exe()
    mp4 = os.path.join(tempfile.gettempdir(), name + ".mp4"); gif = os.path.join(OUTDIR, name + ".gif")
    p = subprocess.Popen([ff, "-y", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                          "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "16", mp4], stdin=subprocess.PIPE, stderr=subprocess.DEVNULL)
    n = int(dur * FPS)
    base = Image.new("RGB", (W, H), BG)
    for k in range(n):
        t = k / FPS
        img = base.copy(); d = ImageDraw.Draw(img)
        draw(d, t)
        a = min(1, t / fadeio, (dur - t) / fadeio)
        if a < 1: img = Image.blend(base, img, max(0, a))
        p.stdin.write(img.tobytes())
    p.stdin.close(); p.wait()
    subprocess.run([ff, "-y", "-loglevel", "error", "-i", mp4, "-vf",
                    f"fps={FPS},scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=40:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle",
                    "-loop", "0", gif], check=True)
    print(f"{name}: {n} frames, {os.path.getsize(gif) // 1024} KB")

def head(d, t, eyebrow, title):
    d.text((70, 34), eyebrow.upper(), font=f_mono_s, fill=fade(SOFT, prog(t, 0.0)))
    d.text((70, 58), title, font=f_title, fill=fade(STRONG, prog(t, 0.1)))
    d.text((W - 70 - tw(d, "abs-abm", f_mono_s), H - 34), "abs-abm", font=f_mono_s, fill=SOFT)

def caption(d, t, t0, text, color=MUTED, y=660):
    a = prog(t, t0, 0.7)
    if a > 0: center(d, y, text, f_small, fade(color, a))

class Chart:
    """Linear chart area with axes; x/y in data units."""
    def __init__(self, box, xr, yr, xticks=(), yticks=(), xfmt=lambda v: f"${v:g}", yfmt=lambda v: f"{v:g}"):
        self.x0, self.y0, self.x1, self.y1 = box; self.xr, self.yr = xr, yr
        self.xticks, self.yticks, self.xfmt, self.yfmt = xticks, yticks, xfmt, yfmt
    def X(self, v): return self.x0 + (v - self.xr[0]) / (self.xr[1] - self.xr[0]) * (self.x1 - self.x0)
    def Y(self, v): return self.y1 - (v - self.yr[0]) / (self.yr[1] - self.yr[0]) * (self.y1 - self.y0)
    def axes(self, d, a=1.0):
        for v in self.yticks:
            y = self.Y(v); d.line([self.x0, y, self.x1, y], fill=fade(LINE, a), width=1)
            right(d, self.x0 - 10, y - 11, self.yfmt(v), f_mono_s, fade(SOFT, a))
        for v in self.xticks:
            x = self.X(v); d.text((x - tw(d, self.xfmt(v), f_mono_s) / 2, self.y1 + 10), self.xfmt(v), font=f_mono_s, fill=fade(SOFT, a))
        d.line([self.x0, self.y1, self.x1, self.y1], fill=fade(MUTED, a), width=2)
    def line(self, d, xs, ys, upto, color, width=4):
        pts = [(self.X(x), self.Y(y)) for x, y in zip(xs, ys)]
        n = max(2, int(len(pts) * upto)) if upto > 0 else 0
        if n >= 2: d.line(pts[:n], fill=color, width=width, joint="curve")
        return pts[:max(n, 1)][-1] if pts else None

def dot(d, x, y, r, color): d.ellipse([x - r, y - r, x + r, y + r], fill=color)
def pill(d, x, y, s, f, fg, bg=NODE, pad=12, outline=None):
    w = tw(d, s, f) + pad * 2; d.rounded_rectangle([x, y, x + w, y + 36], radius=18, fill=bg, outline=outline)
    d.text((x + pad, y + 5), s, font=f, fill=fg); return w

# ---- people (a little more realistic than dots)
SKIN = [(241, 194, 160), (224, 172, 125), (198, 134, 92), (141, 94, 66), (98, 64, 46)]
HAIR = [(40, 32, 30), (92, 60, 38), (150, 110, 60), (200, 170, 110), (120, 120, 125), (30, 30, 40)]
def person(d, cx, cy, s, i, shirt, mood="flat", alpha=1.0):
    skin = fade(SKIN[i * 7 % 5], alpha); hair = fade(HAIR[i * 11 % 6], alpha); style = i * 5 % 3
    sh = fade(shirt, alpha); dark = fade((40, 30, 28), alpha)
    d.rounded_rectangle([cx - 17 * s, cy + 5 * s, cx + 17 * s, cy + 36 * s], radius=int(12 * s), fill=sh)
    d.rectangle([cx - 4 * s, cy - 2 * s, cx + 4 * s, cy + 8 * s], fill=skin)
    if style == 2: d.ellipse([cx - 14 * s, cy - 26 * s, cx + 14 * s, cy + 8 * s], fill=hair)
    d.ellipse([cx - 12 * s, cy - 24 * s, cx + 12 * s, cy + 2 * s], fill=skin)
    d.pieslice([cx - 13 * s, cy - 28 * s, cx + 13 * s, cy - 3 * s], 180, 360, fill=hair)
    for ex in (-5, 5): dot(d, cx + ex * s, cy - 12 * s, max(1, 1.5 * s), dark)
    w = max(1, int(1.6 * s))
    if mood == "smile": d.arc([cx - 5 * s, cy - 11 * s, cx + 5 * s, cy - 2 * s], 20, 160, fill=dark, width=w)
    elif mood == "frown": d.arc([cx - 5 * s, cy - 7 * s, cx + 5 * s, cy + 1 * s], 200, 340, fill=dark, width=w)
    else: d.line([cx - 4 * s, cy - 4 * s, cx + 4 * s, cy - 4 * s], fill=dark, width=w)

def mini(d, cx, cy, s, i, shirt, alpha=1.0):
    # light-weight figure for crowds of hundreds: body + head, colour = decision
    skin = fade(SKIN[i * 7 % 5], alpha); sh = fade(shirt, alpha)
    d.rounded_rectangle([cx - 17 * s, cy + 5 * s, cx + 17 * s, cy + 36 * s], radius=int(10 * s), fill=sh)
    d.ellipse([cx - 12 * s, cy - 24 * s, cx + 12 * s, cy + 2 * s], fill=skin)

MOOD = {"b": ("smile", GRN), "m": ("flat", AMB), "n": ("frown", RED)}

# ---- terminal
SYMS = set("◀↳✓✘✔≈⚠")
def put_line(d, x, y, ln, color, f=f_mono):
    for ch in ln:
        if ord(ch) >= 0x1F000:   # emoji in the CLI/example output: draw with the emoji font
            d.text((x, y), ch, font=f_emoji, embedded_color=True); x += d.textlength("MM", font=f); continue
        ff = f_sym if ch in SYMS else f
        d.text((x, y + (2 if ch in SYMS else 0)), ch, font=ff, fill=color); x += d.textlength(ch, font=f)
def term_color(ln):
    if "max profit" in ln or ln.startswith("Price that maximizes profit") or ln.startswith("At $"): return GRN
    if "max revenue" in ln or ln.startswith("Price that maximizes revenue"): return BLU
    if ln.startswith(("(", "  ↳", "Spread")): return SOFT
    if ln.lstrip().startswith(("#", "//")): return SOFT
    return INK

def terminal(d, t, steps, title, rate=44, line_dt=0.16, y0=110, h=520, out_scale=1.0):
    """steps: [(command, [output lines])]. Types each command, then reveals its output."""
    x, y, w = 50, y0, W - 100
    d.rounded_rectangle([x, y, x + w, y + h], radius=14, fill=NODE, outline=LINE)
    d.rounded_rectangle([x, y, x + w, y + 40], radius=14, fill=(40, 40, 40)); d.rectangle([x, y + 24, x + w, y + 40], fill=(40, 40, 40))
    for i, c in enumerate([RED, AMB, GRN]): dot(d, x + 26 + i * 26, y + 20, 7, c)
    center(d, y + 9, title, f_tiny, SOFT)
    tx, ty, LH = x + 26, y + 58, 25
    clock = 0.4; row = 0
    for cmd, out in steps:
        n = int(max(0, t - clock) * rate); typed = cmd[:n]
        CH = 100
        parts = [typed[i:i + CH] for i in range(0, len(typed), CH)] or [""]
        off = tw(d, "$ ", f_mono)
        d.text((tx, ty + row * LH), "$ ", font=f_mono, fill=GRN)
        for k, part in enumerate(parts): d.text((tx + off, ty + (row + k) * LH), part, font=f_mono, fill=STRONG)
        typing = n < len(cmd) and t >= clock
        if typing or (t >= clock and t < clock + len(cmd) / rate + 0.9 and int(t * 2) % 2 == 0 and n >= len(cmd)):
            cw = off + tw(d, parts[-1], f_mono); d.rectangle([tx + cw + 2, ty + (row + len(parts) - 1) * LH + 2, tx + cw + 11, ty + (row + len(parts) - 1) * LH + 22], fill=INK)
        clock += len(cmd) / rate + 0.5
        row += (len(cmd) + CH - 1) // CH
        if t < clock: return
        for ln in out:
            if t < clock: return
            put_line(d, tx, ty + row * LH, ln, term_color(ln)); row += 1; clock += line_dt
        clock += 0.4; row += 0
    return clock

def term_len(steps, rate=44, line_dt=0.16):
    c = 0.4
    for cmd, out in steps: c += len(cmd) / rate + 0.5 + len(out) * line_dt + 0.4
    return c

# ================================================================ 1. the problem
def s_problem(d, t):
    if t < 3.2:
        center(d, 215, "You're about to launch.", f_big, fade(STRONG, prog(t, 0.1, 0.8)))
        center(d, 345, "One number decides whether people buy: the price.", f_sub, fade(MUTED, prog(t, 1.0, 0.8)))
        if t > 1.9: center(d, 420, "How do you pick it?", f_h, fade(AMB, prog(t, 1.9, 0.8)))
        return
    d.text((70, 34), "THE PROBLEM", font=f_mono_s, fill=SOFT); d.text((70, 58), "How do you pick it?", font=f_title, fill=STRONG)
    cards = [(3.4, "$19", "Too low", "Everyone buys, and you leave money on the table.", AMB),
             (5.2, "$99", "Too high", "Nobody buys. You find out after you built it.", RED),
             (7.0, "$49", "Gut feeling", "No data. Maybe it works. Maybe it doesn't.", MUTED)]
    for i, (t0, price, label, text, c) in enumerate(cards):
        a = prog(t, t0, 0.7)
        if a <= 0: continue
        x = 70 + i * 395; y = 150 + int((1 - a) * 40); w, h = 360, 360
        d.rounded_rectangle([x, y, x + w, y + h], radius=20, fill=fade(NODE, a), outline=fade(c, a), width=2)
        center(d, y + 30, price, f_big, fade(c if c != MUTED else STRONG, a), cx=x + w / 2)
        center(d, y + 150, label, f_mid, fade(c, a), cx=x + w / 2)
        for j, ln in enumerate(wrap(d, text, f_small, w - 50)): center(d, y + 205 + j * 34, ln, f_small, fade(INK, a), cx=x + w / 2)
        if i == 2: center(d, y + 280, "?", f_big, fade(SOFT, prog(t, 8.0, 0.7)), cx=x + w / 2)
    if t > 9.4: center(d, 545, "Surveys are slow. A/B tests need customers you don't have yet.", f_small, fade(MUTED, prog(t, 9.4)))
    if t > 11.2: center(d, 610, "What if you could rehearse the market first?", f_h, fade(GRN, prog(t, 11.2, 0.8)))

# ================================================================ 2. the agents (999 of them)
CROWD_W = D["crowd"]["wtp"]; NA = len(CROWD_W)
COLS, ROWS = 53, 19; CX0, CY0, CDX, CDY = 62, 152, 22.0, 17.4; CS = 0.27
def crowd_spots():
    spots = []
    for target in (36, 52, 68):
        best = min(range(NA), key=lambda i: abs(CROWD_W[i] - target) + (1000 if i in spots else 0)); spots.append(best)
    return spots
SPOTS = crowd_spots()
KF = [(0.0, 49), (3.4, 49), (4.4, 36), (7.0, 36), (8.0, 24), (10.2, 24), (11.4, 62), (14.0, 62), (15.2, 78), (17.6, 78), (18.8, 49), (99, 49)]
def price_at(t):
    for (t0, p0), (t1, p1) in zip(KF, KF[1:]):
        if t0 <= t < t1: return round(p0 + (p1 - p0) * ease((t - t0) / max(1e-6, min(0.9, t1 - t0))) if p0 != p1 else p0)
    return KF[-1][1]
HOLDS = [(3.4, 49), (4.4, 36), (8.0, 24), (11.4, 62), (15.2, 78)]
CAPS = [(0, "999 synthetic customers. Each one has a WTP, needs some features and has a tolerance."),
        (3.4, "Price ≤ WTP: buy.  A little over: maybe.  Too high: no-buy."),
        (4.4, "Lower the price and more of them say yes..."),
        (8.0, "...but at $24 you give everything away."),
        (11.4, "Raise it and the crowd thins out."),
        (17.8, "Somewhere in the middle is the price worth rehearsing.")]
def s_agents(d, t):
    head(d, t, "Meet the agents", "999 customers, one price")
    price = price_at(t); code = D["crowd"]["byPrice"][str(max(20, min(90, price)))]
    # price sign
    sx, sy, sw, sh = 640, 24, 250, 84
    d.rounded_rectangle([sx, sy, sx + sw, sy + sh], radius=16, fill=NODE, outline=ACC, width=2)
    d.text((sx + 18, sy + 8), "PRICE", font=f_mono_s, fill=SOFT); center(d, sy + 18, f"${price}", f_big if False else font("georgiab.ttf", 56), STRONG, cx=sx + sw / 2 + 24)
    # register
    rx, ry = 1010, 24
    buyers = code.count("b")
    d.rounded_rectangle([rx, ry, rx + 200, ry + 84], radius=16, fill=NODE, outline=LINE)
    d.text((rx + 16, ry + 8), "THIS COHORT", font=f_mono_s, fill=SOFT)
    d.text((rx + 16, ry + 32), f"{buyers} buy · ${price * buyers:,}", font=f_mono_b, fill=GRN)
    # crowd
    for i in range(NA):
        r, c = divmod(i, COLS); cx = CX0 + c * CDX; cy = CY0 + r * CDY
        a = prog(t, 0.3 + (i % COLS) * 0.012 + r * 0.04, 0.4)
        if a <= 0: continue
        mood, col = MOOD[code[i]] if t >= 3.4 else ("flat", MUTED)
        hop = 0
        if t >= 3.4 and code[i] == "b":
            for th, _ in HOLDS:
                if 0 < t - th < 0.5 and (i * 7) % 5 < 3: hop = -5 * math.sin(math.pi * (t - th) / 0.5)
        mini(d, cx, cy + hop, CS, i, col, a)
    # coins flying to the register on each hold
    for th, p in HOLDS:
        if 0 < t - th < 1.6:
            code_h = D["crowd"]["byPrice"][str(p)]; ids = [i for i in range(NA) if code_h[i] == "b"][::max(1, code_h.count("b") // 10)][:10]
            for k, i in enumerate(ids):
                u = (t - th - 0.15 - k * 0.08) / 0.9
                if 0 <= u <= 1:
                    r, c = divmod(i, COLS); x0, y0 = CX0 + c * CDX, CY0 + r * CDY
                    x = x0 + (rx + 100 - x0) * ease(u); y = y0 + (ry + 90 - y0) * ease(u) - 70 * math.sin(math.pi * u)
                    dot(d, x, y, 9, AMB); d.text((x - 4, y - 11), "$", font=f_mono_s, fill=BG)
    # spotlight cards
    for k, i in enumerate(SPOTS):
        x = 70 + k * 395; y = 500; w, h = 365, 122
        d.rounded_rectangle([x, y, x + w, y + h], radius=16, fill=NODE, outline=LINE)
        dec = code[i] if t >= 3.4 else "x"; mood, col = MOOD.get(dec, ("flat", MUTED))
        person(d, x + 52, y + 56, 1.15, i, col, mood)
        d.text((x + 110, y + 14), f"WTP ${CROWD_W[i]:.0f}", font=f_mid, fill=STRONG)
        verdict = {"b": ("buys", GRN), "m": ("hesitates", AMB), "n": ("walks away", RED), "x": ("deciding...", MUTED)}[dec]
        d.text((x + 110, y + 50), f"${price} → {verdict[0]}", font=f_small, fill=verdict[1])
        d.text((x + 110, y + 84), "compares price with WTP" if k == 0 else "features also matter" if k == 1 else "tolerance sets 'maybe'", font=f_tiny, fill=SOFT)
    cap = [c for t0, c in CAPS if t >= t0][-1]
    center(d, 650, cap, f_small, MUTED)

# ================================================================ 3. the real run (sweep with fixed cost)
RUN_CMD = "node src/cli.js sweep 30 80 --step 10 --cost 20 --fixed-cost 5000 --market-size 1000"
RUN_OUT = cli("sweep", "30", "80", "--step", "10", "--cost", "20", "--fixed-cost", "5000", "--market-size", "1000")
RUN_STEPS = [(RUN_CMD, RUN_OUT)]
def s_run(d, t):
    terminal(d, t, RUN_STEPS, "abs-abm: the real CLI output", y0=28, h=664, line_dt=0.26)
    tend = term_len(RUN_STEPS, line_dt=0.26)
    if t > tend:
        a = prog(t, tend, 0.8); d.rounded_rectangle([78, 618, W - 78, 672], radius=14, fill=fade((34, 52, 44), a))
        center(d, 628, "Price, profit, break-even and the odds of recovering your investment, in one command.", f_small, fade(GRN, a))

# ================================================================ 4. install (terminal)
INSTALL_STEPS = [("git clone https://github.com/AntonioCuba123/abs-abm", []), ("cd abs-abm", []),
                 ("node --version", sh("node --version")), ("npm test --silent 2>&1 | tail -1", sh("npm test --silent 2>&1 | tail -1"))]
def s_install(d, t):
    head(d, t, "Installation", "Zero dependencies: clone and run")
    terminal(d, t, INSTALL_STEPS, "install", y0=130, h=400, rate=36)
    caption(d, t, term_len(INSTALL_STEPS, rate=36) - 0.2, "Requires Node.js 14+. Nothing to install: there is no npm install step.", GRN, y=570)

# ================================================================ 5. quick start (terminal)
QS_STEPS = [("node src/cli.js 49 --seed 1", cli("49", "--seed", "1"))]
def s_quick(d, t):
    head(d, t, "Quick start · terminal", "One price, one answer")
    terminal(d, t, QS_STEPS, "node src/cli.js 49 --seed 1", y0=130, h=430, line_dt=0.3)
    caption(d, t, term_len(QS_STEPS, line_dt=0.3), "PMF Score: the share of agents who would buy at that price.", GRN, y=600)

# ================================================================ 6. from code
CODE_CMD = "node -e \"const {quickValidate:q}=require('./src/simulation');const r=q(49,15,{},{seed:42});console.log(r.pmfScore,r.buyCount,r.totalAgents)\""
CODE_STEPS = [(CODE_CMD, sh(CODE_CMD))]
def s_code(d, t):
    head(d, t, "Quick start · from code", "The same engine as a function")
    terminal(d, t, CODE_STEPS, "node", y0=130, h=250, rate=60)
    c = term_len(CODE_STEPS, rate=60)
    if t > c:
        a = prog(t, c, 0.6)
        out = CODE_STEPS[0][1][0].split()
        for k, (lab, val) in enumerate(zip(["pmfScore", "buyCount", "totalAgents"], out)):
            x = 90 + k * 380; d.rounded_rectangle([x, 420, x + 340, 540], radius=16, fill=fade(NODE, a), outline=fade(LINE, a))
            d.text((x + 24, 436), lab, font=f_mono, fill=fade(SOFT, a)); d.text((x + 24, 466), val, font=font("georgiab.ttf", 52), fill=fade(GRN if k == 0 else STRONG, a))
    caption(d, t, c + 1.0, "Returns an object: pmfScore, buyCount, expectedRevenue, expectedProfit and more.", MUTED, y=600)

# ================================================================ 7. reproducible
def pmf_of(*args):
    line = next(l for l in cli("49", *args) if l.startswith("PMF Score:"))
    return line.split(":")[1].split("%")[0].strip()
SEEDED_RUNS = [pmf_of("--seed", "42") for _ in range(2)]
FREE_RUNS = [pmf_of() for _ in range(3)]
def s_repro(d, t):
    head(d, t, "Reproducible results", "Same seed, same answer")
    seeded, free = SEEDED_RUNS, FREE_RUNS
    panels = [("--seed 42", seeded, GRN, "identical every time"), ("no seed", free, AMB, "a different cohort every time")]
    for k, (title, vals, col, note) in enumerate(panels):
        x = 90 + k * 560; w = 520
        a0 = prog(t, 0.4 + k * 2.6)
        d.rounded_rectangle([x, 160, x + w, 560], radius=18, fill=fade(NODE, a0), outline=fade(col, a0), width=2)
        d.text((x + 28, 178), f"abs 49 {title}" if k == 0 else "abs 49", font=f_mono_b, fill=fade(STRONG, a0))
        for j, v in enumerate(vals):
            a = prog(t, 1.0 + k * 2.6 + j * 0.7)
            y = 250 + j * 92; d.rounded_rectangle([x + 28, y, x + w - 28, y + 76], radius=12, fill=fade((40, 40, 40), a))
            d.text((x + 50, y + 20), f"run {j + 1}", font=f_small, fill=fade(SOFT, a)); right(d, x + w - 52, y + 8, f"{float(v):.2f}%", font("georgiab.ttf", 44), fade(col, a))
        if t > 3.4 + k * 2.6: center(d, 520, note, f_small, fade(col, prog(t, 3.4 + k * 2.6)), cx=x + w / 2)
    caption(d, t, 7.0, "Use --seed to compare scenarios fairly; drop it to see the natural noise.", MUTED)

# ================================================================ 8. the WTP range matters most
def s_range(d, t):
    head(d, t, "For your business · the input that matters most", "A different WTP range, a different best price")
    ch = Chart((150, 250, 1190, 570), (4, 18), (0, 3.8), xticks=range(4, 19, 2), yticks=(0, 1, 2, 3), yfmt=lambda v: f"${v:g}")
    ch.axes(d); right(d, 1190, 224, "profit per customer", f_mono_s, SOFT)
    cols = [GRN, AMB, PUR]; dur = 3.4
    for k, s in enumerate(D["sens"]):
        t0 = 0.6 + k * dur
        if t < t0: break
        xs = [p["price"] for p in s["points"]]; ys = [p["profit"] for p in s["points"]]
        u = prog(t, t0 + 0.5, 1.6)
        # WTP range bar
        lo, hi = s["wtp"]; yb = 190
        if t < t0 + dur or k == 2:
            d.rounded_rectangle([ch.X(lo), yb, ch.X(hi), yb + 14], radius=7, fill=fade(cols[k], prog(t, t0)))
            d.text((ch.X(lo), yb - 30), f"WTP ${lo}–${hi}", font=f_mono_b, fill=fade(cols[k], prog(t, t0)))
        end = ch.line(d, xs, ys, u, cols[k], 5 if k == 2 or t < t0 + dur else 3)
        if u >= 1:
            bp = next(p for p in s["points"] if p["price"] == s["best"])
            x, y = ch.X(s["best"]), ch.Y(bp["profit"]); dot(d, x, y, 9, cols[k]); d.line([x, y + 12, x, ch.y1], fill=fade(cols[k], 0.5), width=2)
            d.text((x - tw(d, f"${s['best']}", f_mono_b) / 2, ch.y1 + 34), f"${s['best']}", font=f_mono_b, fill=cols[k])
    caption(d, t, 8.6, "Best price: $7, then $9, then $11. Test several ranges, not just one.", AMB)

# ================================================================ 9. calibrate with survey data
def s_calib(d, t):
    head(d, t, "Calibrate with your real data", "40 survey answers become the market")
    vals = sorted(D["survey"]); lo, hi = math.floor(min(vals)), math.ceil(max(vals)); bins = {}
    for v in vals: bins[round(v)] = bins.get(round(v), 0) + 1
    ch = Chart((120, 200, 640, 560), (lo - 1, hi + 1), (0, max(bins.values()) + 1), xticks=range(lo, hi + 1, 2), yticks=(0, 2, 4, 6), yfmt=lambda v: f"{v:g}")
    ch.axes(d); d.text((120, 164), "answers per $1 (examples/wtp-survey.csv)", font=f_mono_s, fill=SOFT)
    shown = int(prog(t, 0.4, 3.2) * len(vals)); counts = {}
    for v in vals[:shown]:
        b = round(v); counts[b] = counts.get(b, 0) + 1
        x = ch.X(b); y = ch.Y(counts[b] - 0.5); d.rounded_rectangle([x - 15, y - 15, x + 15, y + 15], radius=7, fill=BLU)
    # right: resampled demand
    ch2 = Chart((740, 200, 1200, 560), (4, 16), (0, 100), xticks=range(4, 17, 4), yticks=(0, 50, 100), yfmt=lambda v: f"{v:g}%")
    a = prog(t, 4.6, 0.7)
    if a > 0:
        ch2.axes(d, a); d.text((740, 164), "% who would buy, by price", font=f_mono_s, fill=fade(SOFT, a))
        xs = [p["price"] for p in D["surveySweep"]]; ys = [p["pmf"] for p in D["surveySweep"]]
        ch2.line(d, xs, ys, prog(t, 4.8, 2.0), GRN, 5)
        if t > 7.2:
            best = max(D["surveySweep"], key=lambda p: p["profit"]); x, y = ch2.X(best["price"]), ch2.Y(best["pmf"]); k = prog(t, 7.2)
            dot(d, x, y, 10, fade(AMB, k)); d.text((x + 16, y - 36), f"best profit: ${best['price']}", font=f_mono_b, fill=fade(AMB, k))
        center(d, 600, "resampled with --wtp-file", f_mono, fade(SOFT, a), cx=970)
    caption(d, t, 8.2, "Your own answers replace an assumed range. No distribution to guess.", MUTED, y=665)

# ================================================================ 10. realistic markets
def hist(vals, lo, hi, step, key=None):
    n = int((hi - lo) / step); out = [dict() for _ in range(n)]
    for v in vals:
        w = v["wtp"] if isinstance(v, dict) else v; i = int((w - lo) / step)
        if 0 <= i < n: k = (v.get("seg") if key else "all"); out[i][k] = out[i].get(k, 0) + 1
    return out
def s_markets(d, t):
    head(d, t, "Realistic markets", "Uniform, lognormal or segments")
    panels = [("uniform", "WTP $20–$100", D["mUniform"], False), ("lognormal", "$20–$100 as P5–P95", D["mLognormal"], False), ("segments", "examples/market.json", D["mSegmented"], True)]
    segcol = {"price-sensitive": RED, "standard": BLU, "premium": GRN}
    ymax = 0.0
    for name, sub, data, seg in panels:
        h = hist(data, 0, 160, 8, seg); ymax = max(ymax, max(sum(b.values()) for b in h))
    for k, (name, sub, data, seg) in enumerate(panels):
        x0 = 70 + k * 400; t0 = 0.5 + k * 2.6; a = prog(t, t0)
        if a <= 0: continue
        ch = Chart((x0 + 30, 250, x0 + 360, 560), (0, 160), (0, ymax), xticks=(0, 40, 80, 120, 160), xfmt=lambda v: f"${v:g}")
        ch.axes(d, a); d.text((x0 + 30, 170), name, font=f_h, fill=fade(STRONG, a)); d.text((x0 + 30, 214), sub, font=f_mono_s, fill=fade(SOFT, a))
        h = hist(data, 0, 160, 8, seg); u = prog(t, t0 + 0.3, 1.4)
        for i, b in enumerate(h):
            base = 0
            for kk, v in sorted(b.items(), key=lambda kv: list(segcol).index(kv[0]) if seg else 0):
                col = segcol.get(kk, BLU); y1 = ch.Y(base); y2 = ch.Y(base + v * u)
                d.rectangle([ch.X(i * 8) + 1, y2, ch.X(i * 8 + 8) - 1, y1], fill=col); base += v * u
        if seg and t > t0 + 1.8:
            for j, (nm, col) in enumerate(segcol.items()): dot(d, x0 + 40, 595 + j * 24, 6, col); d.text((x0 + 56, 584 + j * 24), nm, font=f_mono_s, fill=fade(MUTED, prog(t, t0 + 1.8)))
    caption(d, t, 8.6, "Skewed or segmented markets change the best price. They are assumptions: test them.", MUTED, y=672)

# ================================================================ 11. how it works (agents with fields)
AG = D["agents"][:5]
def s_how(d, t):
    head(d, t, "How it works", "Each agent decides on its own")
    steps = [("1 · create", "WTP + needed features + tolerance"), ("2 · evaluate", "price ≤ WTP and features covered?"), ("3 · measure", "PMF, revenue, profit, spread")]
    for k, (a, b) in enumerate(steps):
        x = 70 + k * 400; al = prog(t, 0.3 + k * 3.0)
        d.rounded_rectangle([x, 160, x + 370, 250], radius=14, fill=fade(NODE, al), outline=fade(ACC if t >= 0.3 + k * 3.0 and t < 3.0 + k * 3.0 else LINE, al), width=2)
        d.text((x + 20, 170), a, font=f_mono_b, fill=fade(ACC, al)); d.text((x + 20, 205), b, font=f_tiny, fill=fade(MUTED, al))
    for i, a in enumerate(AG):
        y = 285 + i * 66; al = prog(t, 0.8 + i * 0.25)
        d.rounded_rectangle([70, y, W - 70, y + 56], radius=12, fill=fade(NODE, al))
        dec = a["decision"]; mood, col = {"buy": ("smile", GRN), "maybe": ("flat", AMB), "no-buy": ("frown", RED)}.get(dec, ("flat", RED))
        person(d, 112, y + 24, 0.55, 40 + i, col if t > 3.0 else MUTED, mood if t > 3.0 else "flat", al)
        d.text((160, y + 14), f"WTP ${a['wtp']:.0f}", font=f_mono_b, fill=fade(STRONG, al))
        d.text((330, y + 16), "needs " + ", ".join(f.replace("Feature ", "") for f in a["featuresNeeded"]), font=f_mono, fill=fade(MUTED, al))
        cov = prog(t, 3.2 + i * 0.25)
        d.text((620, y + 16), f"features covered {a['featuresCoverage'] * 100:.0f}%", font=f_mono, fill=fade(MUTED, cov))
        pr = prog(t, 3.4 + i * 0.25)
        d.text((900, y + 14), "$49 → " + dec, font=f_mono_b, fill=fade(col, pr))
    allv = D["agents"]; nb = sum(1 for a in allv if a["decision"] == "buy")
    if t > 7.4:
        a = prog(t, 7.4); d.rounded_rectangle([70, 630, W - 70, 690], radius=12, fill=fade((34, 52, 44), a))
        center(d, 640, f"{len(allv)} agents at $49, offering Features A and B:  {nb} buy  ·  PMF Score {nb / len(allv) * 100:.1f}%", f_small, fade(GRN, a))

# ================================================================ 12. reading the PMF
def s_pmf(d, t):
    head(d, t, "How to read the PMF Score", "High PMF at a low price is not a good business")
    rows = D["pmfRef"]
    for i, r in enumerate(rows):
        y = 190 + i * 74; a = prog(t, 0.4 + i * 0.5)
        d.text((90, y + 10), f"${r['price']}", font=f_mid, fill=fade(STRONG, a))
        d.rounded_rectangle([200, y, 1000, y + 52], radius=10, fill=fade(NODE, a))
        pmf = r["pmf"]; col = GRN if pmf >= 60 else AMB if pmf >= 40 else RED; wv = 800 * pmf / 100 * prog(t, 0.6 + i * 0.5, 1.0)
        if wv > 4: d.rounded_rectangle([200, y, 200 + wv, y + 52], radius=10, fill=fade(col, a))
        d.text((1020, y + 10), f"{pmf:.0f}%", font=f_mid, fill=fade(col, a))
        d.text((1110, y + 14), f"revenue ${r['price'] * pmf / 100:.0f}", font=f_mono_s, fill=fade(SOFT, a))
    if t > 4.0:
        for j, (txt, col) in enumerate([("≥ 60%  most of your segment can afford it", GRN), ("40–59%  middle zone: try another price", AMB), ("< 40%  few can afford it: review price or segment", RED)]):
            a = prog(t, 4.0 + j * 0.5); dot(d, 118, 590 + j * 32 + 11, 7, fade(col, a)); d.text((140, 578 + j * 32), txt, font=f_small, fill=fade(INK, a))
    right(d, W - 70, 670, "Average of 300 runs, default WTP $30–$80", f_mono_s, SOFT)

# ================================================================ 13. revenue, profit and cost
def s_profit(d, t):
    head(d, t, "Revenue, profit and the optimal price", "Cost pushes the best price up")
    ch = Chart((150, 190, 1190, 570), (20, 90), (-10, 40), xticks=range(20, 91, 10), yticks=(-10, 0, 10, 20, 30, 40), yfmt=lambda v: ("-" if v < 0 else "") + f"${abs(v):g}")
    ch.axes(d)
    rev = D["costs"][0]["points"]; xs = [p["price"] for p in rev]
    ch.line(d, xs, [p["rev"] for p in rev], prog(t, 0.4, 1.4), BLU, 3)
    d.text((ch.X(24), ch.Y(36)), "revenue", font=f_mono_s, fill=fade(BLU, prog(t, 0.8)))
    bestrev = max(rev, key=lambda p: p["rev"]);
    if t > 1.8:
        a = prog(t, 1.8); x = ch.X(bestrev["price"]); d.line([x, ch.Y(bestrev["rev"]), x, ch.y1], fill=fade(BLU, a * .6), width=2)
        d.text((x - 60, ch.Y(bestrev["rev"]) - 34), f"max revenue ${bestrev['price']}", font=f_mono_s, fill=fade(BLU, a))
    for k, c in enumerate(D["costs"][1:]):
        t0 = 2.4 + k * 2.8
        if t < t0: break
        col = [GRN, AMB, PUR][k]; xs = [p["price"] for p in c["points"]]
        last = (t >= t0 and (k == 2 or t < t0 + 2.8))
        ch.line(d, xs, [p["profit"] for p in c["points"]], prog(t, t0, 1.2), col, 5 if last else 2)
        if prog(t, t0 + 1.2, 0.5) > 0:
            bp = next(p for p in c["points"] if p["price"] == c["best"]); a = prog(t, t0 + 1.2, 0.5); x, y = ch.X(c["best"]), ch.Y(bp["profit"])
            dot(d, x, y, 8, fade(col, a));
            if last: d.text((x - 70, y - 40), f"cost ${c['cost']}: best ${c['best']}", font=f_mono_b, fill=fade(col, a))
    caption(d, t, 9.4, "The profit-optimal price rises with unit cost. The revenue-optimal one does not move.", AMB)

# ================================================================ 14. price sweep
def s_sweep(d, t):
    head(d, t, "Price sweep", "Try every price, keep the best one")
    pts = D["sweep"]; best = D["sweepBest"]; vmax = max(p["profit"] for p in pts)
    d.text((90, 150), "price", font=f_mono_s, fill=SOFT); d.text((260, 150), "PMF", font=f_mono_s, fill=SOFT); d.text((1010, 150), "profit", font=f_mono_s, fill=SOFT)
    for i, p in enumerate(pts):
        y = 185 + i * 52; a = prog(t, 0.4 + i * 0.45, 0.5)
        if a <= 0: continue
        d.text((90, y + 6), f"${p['price']}", font=f_mono_b, fill=fade(STRONG, a)); d.text((260, y + 8), f"{p['pmf']:.0f}%", font=f_mono, fill=fade(MUTED, a))
        isp, isr = p["price"] == best["profit"], p["price"] == best["rev"]
        col = GRN if isp else BLU if isr else (80, 84, 92)
        w = 560 * max(0.0, p["profit"]) / vmax
        d.rounded_rectangle([400, y, 400 + 560, y + 38], radius=8, fill=fade((40, 40, 40), a))
        if w > 3: d.rounded_rectangle([400, y, 400 + w, y + 38], radius=8, fill=fade(col, a))
        d.text((1010, y + 6), f"${p['profit']:.2f}", font=f_mono, fill=fade(INK, a))
        if t > 5.4 + (0.0):
            k = prog(t, 5.4)
            if isp: put_line(d, 1110, y + 8, "◀ max profit", fade(GRN, k), f_mono_s)
            elif isr: put_line(d, 1110, y + 8, "◀ max revenue", fade(BLU, k), f_mono_s)
    caption(d, t, 6.6, f"Best revenue at ${best['rev']}, best profit at ${best['profit']}: one command finds both.", MUTED, y=672)

# ================================================================ 15. fixed cost and break-even
def s_fixed(d, t):
    head(d, t, "Fixed costs and break-even", "Will the launch pay for itself?")
    pts = D["fixed"]; ch = Chart((150, 200, 1190, 520), (25, 85), (-6000, 14000), yticks=(-5000, 0, 5000, 10000), yfmt=lambda v: money(v))
    ch.axes(d)
    d.line([ch.x0, ch.Y(0), ch.x1, ch.Y(0)], fill=MUTED, width=2)
    d.text((ch.x0, 160), "net profit with $5,000 fixed cost, 1,000 potential customers, $20 unit cost", font=f_mono_s, fill=SOFT)
    for i, p in enumerate(pts):
        a = prog(t, 0.5 + i * 0.6, 0.8); x = ch.X(p["price"]); bw = 56
        y = ch.Y(p["net"] * a); col = GRN if p["net"] >= 0 and p["pbe"] >= 0.9 else AMB if p["net"] >= 0 else RED
        d.rounded_rectangle([x - bw / 2, min(y, ch.Y(0)), x + bw / 2, max(y, ch.Y(0))], radius=6, fill=fade(col, a))
        d.text((x - tw(d, f"${p['price']}", f_mono_b) / 2, 540), f"${p['price']}", font=f_mono_b, fill=fade(STRONG, a))
        d.text((x - tw(d, f"{p['be']} units", f_mono_s) / 2, 572), f"{p['be']} units", font=f_mono_s, fill=fade(MUTED, a))
        d.text((x - tw(d, f"{p['pbe'] * 100:.0f}%", f_mono_s) / 2, 600), f"{p['pbe'] * 100:.0f}%", font=f_mono_s, fill=fade(col, a))
    d.text((70, 572), "break-even", font=f_mono_s, fill=SOFT); d.text((70, 600), "P(covers)", font=f_mono_s, fill=SOFT)
    caption(d, t, 5.0, "$50 recovers the fixed cost in nearly every simulated cohort. At $80 almost nobody buys.", MUTED, y=665)

# ================================================================ 16. spread and agents
def s_spread(d, t):
    head(d, t, "Spread: P10 / P50 / P90", "More agents, steadier answer")
    ch = Chart((120, 200, 1200, 560), (20, 100), (0, 1), xticks=range(20, 101, 10), xfmt=lambda v: f"{v:g}%")
    ch.axes(d); d.text((120, 160), "PMF Score at $49 across 300 simulated cohorts", font=f_mono_s, fill=SOFT)
    def draw_hist(vals, col, u, label, ly):
        n = 40; w = 80 / n; counts = [0] * n
        for v in vals:
            i = int((v - 20) / w)
            if 0 <= i < n: counts[i] += 1
        m = 0.26 * len(vals) if col == AMB else 0.62 * len(vals) if False else max(counts)
        return counts, w
    c30, w30 = draw_hist(D["spread30"], AMB, 1, "", 0); c1k, w1k = draw_hist(D["spread1000"], GRN, 1, "", 0)
    top = max(max(c30), max(c1k)) * 1.05
    def bars(counts, w, col, u, alpha):
        for i, c in enumerate(counts):
            if c: d.rectangle([ch.X(20 + i * w) + 1, ch.Y(c / top * u), ch.X(20 + (i + 1) * w) - 1, ch.y1], fill=fade(col, alpha))
    def band(vals, col, a, ly, label):
        s = sorted(vals); q = lambda p: s[int(p * (len(s) - 1))]
        for p, nm in ((0.1, "P10"), (0.5, "P50"), (0.9, "P90")):
            x = ch.X(q(p)); d.line([x, ch.Y(1), x, ch.y1], fill=fade(col, a), width=2)
        d.text((ch.X(q(0.9)) + 12, ly), f"{label}: P10 {q(0.1):.0f}% · P50 {q(0.5):.0f}% · P90 {q(0.9):.0f}%", font=f_mono_s, fill=fade(col, a))
    u1 = prog(t, 0.5, 1.4); bars(c30, w30, AMB, u1, 0.9 * prog(t, 0.5))
    if t > 2.2: band(D["spread30"], AMB, prog(t, 2.2), 214, "30 agents")
    u2 = prog(t, 4.2, 1.4)
    if t > 4.2: bars(c1k, w1k, GRN, u2, 0.95);
    if t > 5.8: band(D["spread1000"], GRN, prog(t, 5.8), 244, "1000 agents")
    caption(d, t, 6.6, "Same price and market: more agents narrow the band. It is sampling noise only.", MUTED, y=665)

# ================================================================ 17. output formats
FMT_STEPS = [("node src/cli.js 49 --seed 1 --format json | head -12", sh("node src/cli.js 49 --seed 1 --format json | head -12")),
             ("node src/cli.js sweep 30 50 --step 10 --runs 20 --format csv", cli("sweep", "30", "50", "--step", "10", "--runs", "20", "--format", "csv"))]
def s_formats(d, t):
    head(d, t, "Output formats", "json and csv for your own tools")
    terminal(d, t, FMT_STEPS, "stdout is data only; notes go to stderr", y0=120, h=540, line_dt=0.2, rate=50)
    caption(d, t, term_len(FMT_STEPS, rate=50, line_dt=0.2) - 0.4, "Pipe it into a spreadsheet, a script or a dashboard.", GRN, y=672)

# ================================================================ 18. effect of features
def s_features(d, t):
    head(d, t, "Effect of features", "Missing features cost you buyers")
    ch = Chart((150, 200, 1190, 540), (0.4, 5.6), (0, 70), yticks=(0, 20, 40, 60), yfmt=lambda v: f"{v:g}%"); ch.axes(d)
    labels = ["A", "A, B", "A–C", "A–D", "A–E"]
    for i, f in enumerate(D["features"]):
        a = prog(t, 0.5 + i * 0.7, 0.9); x = ch.X(i + 1); pmf = f["pmf"]
        col = GRN if pmf >= 60 else AMB if pmf >= 40 else RED
        d.rounded_rectangle([x - 52, ch.Y(pmf * a), x + 52, ch.y1], radius=8, fill=fade(col, a))
        center(d, ch.Y(pmf * a) - 34, f"{pmf:.0f}%", f_mono_b, fade(col, a), cx=x); center(d, 556, labels[i], f_mono_b, fade(STRONG, a), cx=x)
    d.text((70, 556), "offer", font=f_mono_s, fill=SOFT)
    caption(d, t, 5.2, "PMF at $49 depending on the features you offer. The ceiling is the price-only result.", MUTED, y=640)

# ================================================================ 19. limitations
def s_limits(d, t):
    head(d, t, "What the simulator does not do (yet)", "Know the edges of the model")
    cards = [("No sales data", "Calibrates with survey answers, not with purchase history or experiments."),
             ("No competition, retention or capacity", "If you can only serve 40 customers, the real best price may be higher."),
             ("Relative, not absolute", "It compares scenarios with each other. It does not predict absolute sales.")]
    for i, (h, b) in enumerate(cards):
        x = 70 + i * 395; a = prog(t, 0.4 + i * 1.3, 0.7); y = 190 + int((1 - a) * 30)
        d.rounded_rectangle([x, y, x + 365, y + 300], radius=18, fill=fade(NODE, a), outline=fade(LINE, a))
        cx, cy = x + 60, y + 62; d.ellipse([cx - 28, cy - 28, cx + 28, cy + 28], outline=fade(RED, a), width=4); d.line([cx - 20, cy + 20, cx + 20, cy - 20], fill=fade(RED, a), width=4)
        for j, ln in enumerate(wrap(d, h, f_mid, 320)): d.text((x + 28, y + 112 + j * 34), ln, font=f_mid, fill=fade(STRONG, a))
        for j, ln in enumerate(wrap(d, b, f_small, 320)): d.text((x + 28, y + 190 + j * 30), ln, font=f_small, fill=fade(MUTED, a))
    caption(d, t, 5.0, "A tool to explore scenarios, not a substitute for talking to customers.", AMB, y=560)

# ================================================================ 20. examples + tests
EX_STEPS = [("node examples/price-validation.js | head -9", sh("node examples/price-validation.js | head -9")),
            ("node examples/features-test.js | head -6", sh("node examples/features-test.js | head -6"))]
def s_examples(d, t):
    head(d, t, "Examples", "Runnable scripts to copy from")
    terminal(d, t, EX_STEPS, "examples/", y0=120, h=520, line_dt=0.22, rate=48)
    caption(d, t, term_len(EX_STEPS, rate=48, line_dt=0.22) - 0.2, "Copy them as a starting point for your own scenarios.", GRN, y=665)


# ================================================================ extra scenes
def s_usecases(d, t):
    head(d, t, "What you can do with it", "Is a discount worth it?")
    pts = {p["price"]: p for p in D["sweep"]}; a50, a40 = pts[50], pts[40]
    cards = [(a50, "normal price", MUTED, 0.5), (a40, "discounted", AMB, 2.4)]
    for k, (p, label, col, t0) in enumerate(cards):
        x = 150 + k * 520; a = prog(t, t0, 0.7); y = 170 + int((1 - a) * 30)
        d.rounded_rectangle([x, y, x + 460, y + 330], radius=20, fill=fade(NODE, a), outline=fade(col, a), width=2)
        d.text((x + 32, y + 22), label.upper(), font=f_mono_s, fill=fade(SOFT, a)); d.text((x + 32, y + 46), f"${p['price']}", font=f_big, fill=fade(STRONG, a))
        d.text((x + 32, y + 168), "buyers", font=f_small, fill=fade(MUTED, a)); right(d, x + 428, y + 156, f"{p['pmf']:.0f}%", font("georgiab.ttf", 46), fade(GRN, prog(t, t0 + 0.6)))
        d.text((x + 32, y + 242), "profit per potential customer", font=f_small, fill=fade(MUTED, a)); right(d, x + 428, y + 268, f"${p['profit']:.2f}", font("georgiab.ttf", 46), fade(RED if k else GRN, prog(t, t0 + 1.0)))
    if t > 4.6:
        a = prog(t, 4.6); d.line([640 - 30, 330, 640 + 30, 330], fill=fade(AMB, a), width=4); d.polygon([(640 + 30, 330), (640 + 14, 320), (640 + 14, 340)], fill=fade(AMB, a))
    caption(d, t, 5.6, "More buyers, less profit: with a $20 cost, going from $50 to $40 does not pay.", AMB, y=585)
    d.text((70, 640), "node src/cli.js sweep 40 50 --step 10 --cost 20", font=f_mono_s, fill=SOFT)

RET = json.loads("\n".join(cli("49", "--seed", "8", "--cost", "20", "--format", "json")))
def s_returns(d, t):
    head(d, t, "What it returns", "A result you can read at a glance")
    items = [("pmfScore", RET["pmfScore"], "% of agents who buy"), ("qualityScore", RET["qualityScore"], "fit to what the customer expects, 0–100"),
             ("targetingEfficiency", RET["targetingEfficiency"], "buyers / total, 0–1"), ("expectedRevenue", RET["expectedRevenue"], "price × buyers / agents"),
             ("expectedProfit", RET["expectedProfit"], "with --cost: (price − cost) × buyers / agents"), ("buyCount", RET["buyCount"], "agents who buy"),
             ("maybeCount", RET["maybeCount"], "close, but not buying"), ("totalAgents", RET["totalAgents"], "cohort size")]
    for i, (name, val, meaning) in enumerate(items):
        r, c = divmod(i, 2); x = 70 + c * 590; y = 150 + r * 118; a = prog(t, 0.4 + i * 0.4, 0.6)
        d.rounded_rectangle([x, y, x + 560, y + 100], radius=14, fill=fade(NODE, a), outline=fade(LINE, a))
        d.text((x + 22, y + 14), name, font=f_mono_b, fill=fade(ACC, a)); d.text((x + 22, y + 56), meaning, font=f_tiny, fill=fade(MUTED, a))
        right(d, x + 540, y + 18, f"{val}", font("georgiab.ttf", 40), fade(STRONG, a))
    caption(d, t, 4.4, "Real values from: node src/cli.js 49 --seed 8 --cost 20 --format json", SOFT, y=640)

def s_assume(d, t):
    head(d, t, "Model limitations", "Simple on purpose")
    rows = ["Agents are synthetic and independent.", "WTP follows the distribution you choose: uniform, lognormal, segments or survey answers.",
            "Tolerance grows with the agent's WTP: those who pay more are more flexible.", "Features come from a Feature A … E catalog: no real feature semantics.",
            "A tool for exploring scenarios, not a substitute for talking to customers."]
    for i, r in enumerate(rows):
        y = 170 + i * 88; a = prog(t, 0.4 + i * 0.9, 0.6); last = i == len(rows) - 1
        d.rounded_rectangle([90, y, W - 90, y + 70], radius=14, fill=fade(NODE, a), outline=fade(AMB if last else LINE, a))
        dot(d, 130, y + 35, 12, fade(AMB if last else ACC, a))
        for j, ln in enumerate(wrap(d, r, f_small, 980)): d.text((166, y + 20 + j * 28), ln, font=f_small, fill=fade(STRONG if last else INK, a))

TEST_STEPS = [("npm test --silent 2>&1 | tail -1", sh("npm test --silent 2>&1 | tail -1"))]
def s_tests(d, t):
    head(d, t, "Tests", "What npm test guards")
    terminal(d, t, TEST_STEPS, "npm test", y0=120, h=150, rate=44)
    c = term_len(TEST_STEPS, rate=44)
    checks = ["PMF never rises as the price rises (averaged over many runs)", "the same seed reproduces the same result", "more features never lower the PMF",
              "expected revenue and profit add up; optimal price rises with cost", "CSV survey parsing, distributions and --config work", "invalid inputs are rejected"]
    for i, ch in enumerate(checks):
        a = prog(t, c + 0.3 + i * 0.6, 0.5); y = 305 + i * 52
        d.rounded_rectangle([90, y, 124, y + 34], radius=8, fill=fade(NODE, a), outline=fade(GRN, a)); d.line([99, y + 18, 106, y + 25, 117, y + 9], fill=fade(GRN, a), width=3)
        d.text((144, y + 3), ch, font=f_small, fill=fade(INK, a))

def s_license(d, t):
    head(d, t, "License and conduct", "Free to use, modify and share")
    for k, (h, b, col) in enumerate([("MIT License", "Use it in your business, change it, share it. Keep the license notice.", GRN), ("Code of conduct", "What we expect from everyone who takes part is written in CODE_OF_CONDUCT.md.", BLU)]):
        x = 110 + k * 550; a = prog(t, 0.5 + k * 1.2, 0.7); y = 190 + int((1 - a) * 30)
        d.rounded_rectangle([x, y, x + 500, y + 280], radius=20, fill=fade(NODE, a), outline=fade(col, a), width=2)
        d.text((x + 32, y + 36), h, font=font("georgiab.ttf", 40), fill=fade(col, a))
        for j, ln in enumerate(wrap(d, b, f_small, 440)): d.text((x + 32, y + 120 + j * 34), ln, font=f_small, fill=fade(INK, a))
    caption(d, t, 3.4, "github.com/AntonioCuba123/abs-abm", SOFT, y=560)

CHK_STEPS = [("node src/cli.js check 49 --buyers 31 --total 200", cli("check", "49", "--buyers", "31", "--total", "200"))]
def s_check(d, t):
    head(d, t, "Check against reality", "Does the simulation agree with what happened?")
    terminal(d, t, CHK_STEPS, "abs-abm: the real CLI output", y0=118, h=470, line_dt=0.3)
    caption(d, t, term_len(CHK_STEPS, line_dt=0.3), "Real conversion far below the simulation: the WTP assumption was too high. It says by how much.", AMB, y=620)
def s_sensitivity(d, t):
    head(d, t, "Sensitivity to your WTP assumption", "Which price survives being wrong?")
    G = D["sensGrid"]; xs = G["prices"]
    ch = Chart((150, 250, 1190, 560), (4, 18), (0, 4.4), xticks=range(4, 19, 2), yticks=(0, 1, 2, 3, 4), yfmt=lambda v: f"${v:g}")
    ch.axes(d); right(d, 1190, 224, "profit per customer", f_mono_s, SOFT)
    cols = [GRN, AMB, PUR]
    for k, sc in enumerate(G["scenarios"]):
        t0 = 0.5 + k * 1.3
        if t < t0: break
        ch.line(d, xs, sc["values"], prog(t, t0, 1.1), cols[k], 3)
        d.text((ch.X(sc["overrides"]["wtpRange"][0]) + 4, 190 + k * 0), "", font=f_mono_s, fill=cols[k])
        lab = sc["name"]; d.text((90 + k * 330, 188), lab, font=f_mono_b, fill=fade(cols[k], prog(t, t0)))
        if t > t0 + 1.0:
            a = prog(t, t0 + 1.0, 0.4); x, y = ch.X(sc["bestPrice"]), ch.Y(sc["bestValue"]); dot(d, x, y, 7, fade(cols[k], a))
            d.text((x - 20, y - 34), f"${sc['bestPrice']}", font=f_mono_b, fill=fade(cols[k], a))
    if t > 4.6:
        worst = [r["worst"] for r in G["table"]]
        ch.line(d, xs, worst, prog(t, 4.6, 1.4), STRONG, 6)
        d.text((ch.X(12.6), ch.Y(0.75)), "worst case", font=f_mono_b, fill=fade(STRONG, prog(t, 4.8)))
        if t > 6.2:
            a = prog(t, 6.2); m = G["robust"]["maximin"]; x = ch.X(m["price"])
            d.line([x, ch.Y(m["worst"]), x, ch.y1], fill=fade(STRONG, a), width=3); dot(d, x, ch.Y(m["worst"]), 10, fade(STRONG, a))
            d.rounded_rectangle([x - 150, 600, x + 150, 640], radius=10, fill=fade((40, 40, 40), a))
            center(d, 607, f"best worst case: ${m['price']:g}", f_mono_b, fade(STRONG, a), cx=x)
    if t > 8.0:
        a = prog(t, 8.0); r = G["robust"]["minRegret"]; x = ch.X(r["price"]); d.line([x, 250, x, ch.y1], fill=fade(AMB, a * 0.8), width=2)
        d.text((x + 12, ch.Y(1.6)), f"least regret ${r['price']:g}", font=f_mono_b, fill=fade(AMB, a))
    caption(d, t, 9.0, "The best price moves with the assumption. Pick one that holds up, then test it.", MUTED, y=665)


CMD_VW = ("node src/cli.js survey van-westendorp examples/van-westendorp.csv", cli("survey", "van-westendorp", "examples/van-westendorp.csv"))
def s_survey(d, t):
    head(d, t, "Import a pricing survey", "Van Westendorp: where people stop objecting")
    V = D["vw"]; xs = V["grid"]
    ch = Chart((120, 190, 1190, 560), (5, 80), (0, 100), xticks=range(10, 81, 10), yticks=(0, 50, 100), yfmt=lambda v: f"{v:g}%")
    ch.axes(d)
    a = prog(t, 6.0, 0.8)
    if a > 0:
        x0, x1 = ch.X(V["range"]["min"]), ch.X(V["range"]["max"])
        d.rectangle([x0, ch.Y(100), x1, ch.y1], fill=fade((34, 44, 40), a))
        center(d, ch.Y(100) + 6, f"acceptable ${V['range']['min']:.0f}–${V['range']['max']:.0f}", f_mono_b, fade(GRN, a), cx=(x0 + x1) / 2)
    names = [("tooCheap", "too cheap", BLU), ("cheap", "cheap", GRN), ("expensive", "expensive", AMB), ("tooExpensive", "too expensive", RED)]
    for k, (key, lab, col) in enumerate(names):
        t0 = 0.5 + k * 1.1
        if t < t0: break
        ch.line(d, xs, V[key], prog(t, t0, 1.0), col, 3)
        d.text((130 + k * 190, 160), lab, font=f_mono_b, fill=fade(col, prog(t, t0)))
    if t > 4.8:
        a2 = prog(t, 4.8, 0.4); P = V["points"]; x = ch.X((P["opp"] + P["ipp"]) / 2)
        d.line([x, ch.Y(100), x, ch.y1], fill=fade(STRONG, a2), width=2)
        d.text((x + 8, ch.Y(62)), f"OPP ${P['opp']:.0f} · IPP ${P['ipp']:.0f}", font=f_mono_b, fill=fade(STRONG, a2))
    caption(d, t, 7.4, "From 60 answers: the four price points. Then --wtp-file ... --survey feeds the same answers to the simulator.", MUTED, y=640)

def s_switching(d, t):
    head(d, t, "Competition as a switching cost", "Customers who already use an alternative")
    O, N = D["switch"]["off"], D["switch"]["on"]; xs = [p["price"] for p in O]
    ch = Chart((150, 220, 1190, 560), (20, 80), (0, 24), xticks=range(20, 81, 10), yticks=(0, 10, 20), yfmt=lambda v: f"${v:g}")
    ch.axes(d); d.text((150, 168), "profit per potential customer", font=f_mono_s, fill=SOFT)
    bo = max(O, key=lambda p: p["profit"]); bn = max(N, key=lambda p: p["profit"])
    d.text((150, 190), "nobody uses an alternative", font=f_mono_b, fill=fade(GRN, prog(t, 0.4)))
    ch.line(d, xs, [p["profit"] for p in O], prog(t, 0.5, 1.8), GRN, 3)
    if t > 2.4:
        a = prog(t, 2.4); dot(d, ch.X(bo["price"]), ch.Y(bo["profit"]), 7, fade(GRN, a))
        d.text((ch.X(bo["price"]) - 30, ch.Y(bo["profit"]) - 34), f"${bo['price']:g}", font=f_mono_b, fill=fade(GRN, a))
    if t > 3.4:
        d.text((560, 190), "60% use one and pay $20 to switch", font=f_mono_b, fill=fade(AMB, prog(t, 3.4)))
        ch.line(d, xs, [p["profit"] for p in N], prog(t, 3.5, 1.8), AMB, 3)
    if t > 5.5:
        a = prog(t, 5.5); dot(d, ch.X(bn["price"]), ch.Y(bn["profit"]), 7, fade(AMB, a))
        d.text((ch.X(bn["price"]) - 30, ch.Y(bn["profit"]) - 34), f"${bn['price']:g}", font=f_mono_b, fill=fade(AMB, a))
    if t > 6.6:
        a = prog(t, 6.6)
        d.text((150, 598), f"best price ${bo['price']:g} → ${bn['price']:g}   ·   profit ${bo['profit']:.1f} → ${bn['profit']:.1f} per customer", font=f_mono_b, fill=fade(STRONG, a))
    caption(d, t, 7.8, "Whoever uses an alternative sees your price plus the cost of moving: the best price falls.", MUTED, y=650)

def s_weighted(d, t):
    head(d, t, "Not every feature weighs the same", "Weights and must-haves, PMF at $40")
    rows = D["fw"]; x0, x1 = 430, 1150; y0 = 175
    cols = [MUTED, GRN, MUTED, RED, GRN]
    for k, r in enumerate(rows):
        t0 = 0.5 + k * 1.3
        if t < t0: break
        a = prog(t, t0, 0.4); y = y0 + k * 78
        d.text((80, y + 8), r["label"], font=f_small, fill=fade(STRONG if k in (0, 2) else SOFT, a))
        d.rounded_rectangle([x0, y, x1, y + 44], radius=10, fill=fade((38, 38, 38), a))
        w = (x1 - x0) * r["pmf"] / 100 * prog(t, t0 + 0.1, 0.9)
        if w > 4: d.rounded_rectangle([x0, y, x0 + w, y + 44], radius=10, fill=fade(cols[k], a))
        d.text((x0 + w + 12 if w < 560 else x0 + w - 110, y + 8), f"{r['pmf']:.0f}%", font=f_mono_b, fill=fade(STRONG if w >= 560 else cols[k], a))
    caption(d, t, 7.6, "Weights say how much a feature counts; a must-have is a deal-breaker whatever the price.", MUTED, y=640)

def s_ltv(d, t):
    head(d, t, "A customer is worth more than one payment", "LTV at $29, cost $6, CAC $80, 12 months")
    rows = D["ltv"]; x0, x1 = 330, 840; y0 = 175; top = max(r["ltv"] for r in rows) * 1.05
    for k, r in enumerate(rows):
        t0 = 0.5 + k * 1.2
        if t < t0: break
        a = prog(t, t0, 0.4); y = y0 + k * 86
        col = GRN if r["ratio"] >= 3 else (RED if r["ratio"] < 2 else MUTED)
        d.text((80, y + 8), f"churn {r['churn'] * 100:.0f}% a month", font=f_small, fill=fade(STRONG, a))
        d.rounded_rectangle([x0, y, x1, y + 44], radius=10, fill=fade((38, 38, 38), a))
        w = (x1 - x0) * r["ltv"] / top * prog(t, t0 + 0.1, 0.9)
        if w > 4: d.rounded_rectangle([x0, y, x0 + w, y + 44], radius=10, fill=fade(col, a))
        d.text((x1 + 18, y + 2), f"${r['ltv']:.0f}", font=f_mono_b, fill=fade(col, a))
        d.text((x1 + 18, y + 26), f"LTV/CAC {r['ratio']:.1f} · {r['payback']} mo payback", font=f_small, fill=fade(SOFT, a))
    caption(d, t, 6.5, "The same price looks very different once you count how long people stay.", MUTED, y=640)

def s_impact(d, t):
    head(d, t, "Which feature moves the most buyers?", "Impact at $40, offering A, B, C (D weighs 3x)")
    I = D["impact"]; rows = I["rows"]; mid = 600; scale = 380 / max(abs(r["delta"]) for r in rows)
    d.line([mid, 165, mid, 165 + 78 * len(rows)], fill=(90, 90, 90), width=2)
    for k, r in enumerate(rows):
        t0 = 0.5 + k * 0.9
        if t < t0: break
        a = prog(t, t0, 0.4); y = 175 + k * 78
        col = GRN if r["delta"] > 0 else RED
        d.text((80, y + 8), f"{r['feature']} ({r['action']})", font=f_small, fill=fade(STRONG, a))
        w = abs(r["delta"]) * scale * prog(t, t0 + 0.1, 0.8)
        x0, x1 = (mid, mid + w) if r["delta"] > 0 else (mid - w, mid)
        if w > 4: d.rounded_rectangle([x0, y, x1, y + 44], radius=10, fill=fade(col, a))
        sign = "+" if r["delta"] > 0 else ""
        tx = x1 + 12 if r["delta"] > 0 else x0 - 130
        d.text((tx, y + 8), f"{sign}{r['delta']:.1f} pts", font=f_mono_b, fill=fade(col, a))
    caption(d, t, 6.2, f"Baseline {I['baseline']:.0f}% buyers. Adding D, the feature that matters most, wins.", MUTED, y=660)

def s_learn(d, t):
    import math
    L = D["learn"]; sc = L["scale"]
    head(d, t, "Real results correct your assumption", "Learning the WTP scale: x1 is your assumption")
    x0, x1, y0, y1 = 120, 1160, 190, 470
    lo, hi = math.log(0.3), math.log(3.0)
    X = lambda k: x0 + (math.log(k) - lo) / (hi - lo) * (x1 - x0)
    d.line([x0, y1, x1, y1], fill=(90, 90, 90), width=2)
    for k in (0.5, 1, 2):
        d.line([X(k), y1, X(k), y1 + 8], fill=(90, 90, 90), width=2)
        d.text((X(k) - 18, y1 + 14), f"x{k:g}", font=f_small, fill=fade(SOFT, 1))
    # prior: normal on log k, scaled to the same height as the posterior peak
    a = prog(t, 0.4, 0.9)
    pts = []
    for i in range(121):
        lk = lo + (hi - lo) * i / 120
        pts.append((x0 + (x1 - x0) * i / 120, y1 - (y1 - y0) * 0.55 * math.exp(-0.5 * (lk / L["priorSd"]) ** 2)))
    d.line(pts, fill=fade(MUTED, a), width=4)
    if a > 0.5: d.text((x0 + 30, y0 + 90), "your prior: around x1, unsure", font=f_small, fill=fade(MUTED, a))
    b = prog(t, 2.2, 1.2)
    if b > 0:
        ws = L["grid"]["weight"]; ks = L["grid"]["k"]; peak = max(ws)
        post = [(X(k), y1 - (y1 - y0) * (w / peak) * b) for k, w in zip(ks, ws)]
        d.polygon([(post[0][0], y1)] + post + [(post[-1][0], y1)], fill=fade(GRN, b * 0.55))
        d.line(post, fill=fade(GRN, b), width=4)
        d.text((X(sc["high"]) + 24, y0 + 40), "after 2 real results", font=f_small, fill=fade(GRN, b))
    c = prog(t, 4.2, 0.5)
    if c > 0:
        d.text((120, 520), f"WTP x{sc['median']:.2f}  (95% credible interval x{sc['low']:.2f} to x{sc['high']:.2f})", font=f_mono_b, fill=fade(STRONG, c))
        o = L["obs"]
        d.text((120, 566), f"${o[0]['price']}: {o[0]['buyers']} of {o[0]['total']} bought   ${o[1]['price']}: {o[1]['buyers']} of {o[1]['total']} bought", font=f_small, fill=fade(SOFT, c))
    caption(d, t, 6.0, "Illustrative results. The model learns one number and says whether the shape of your market still fits.", MUTED, y=660)

CREDIT_TXT = {
    "en": dict(eyebrow="Credit rate sweep", title="Raise the rate: you earn more per loan, but who is left?",
               cols=("rate", "take-up", "risk (PD)", "profit per applicant"), best="◀ max profit",
               cap1=lambda r: f"Best rate {r}%. Above it, fewer people borrow and the ones who stay are riskier.",
               cap2="ILLUSTRATIVE assumptions (tolerance, risk, loss), not data. Calibrate with your portfolio."),
    "es": dict(eyebrow="Barrido de la tasa de un crédito", title="Sube la tasa: ganas más por crédito, ¿pero quién queda?",
               cols=("tasa", "lo toman", "riesgo (PD)", "ganancia por postulante"), best="◀ máx. ganancia",
               cap1=lambda r: f"Mejor tasa: {r}%. Por encima, menos gente se endeuda y quienes quedan son más riesgosos.",
               cap2="Supuestos ILUSTRATIVOS (tolerancia, riesgo, pérdida), no datos. Calibra con tu cartera."),
}

def s_credit(d, t, lang="en"):
    X = CREDIT_TXT[lang]
    head(d, t, X["eyebrow"], X["title"])
    C = D["credit"]; rows = C["rows"]; vmax = max(r["profit"] for r in rows)
    d.text((90, 150), X["cols"][0], font=f_mono_s, fill=SOFT); d.text((230, 150), X["cols"][1], font=f_mono_s, fill=SOFT); d.text((380, 150), X["cols"][2], font=f_mono_s, fill=SOFT)
    d.text((560, 150), X["cols"][3], font=f_mono_s, fill=SOFT)
    for i, r in enumerate(rows):
        y = 185 + i * 41; a = prog(t, 0.4 + i * 0.35, 0.5)
        if a <= 0: continue
        isb = r["rate"] == round(C["best"] * 100)
        d.text((90, y + 4), f"{r['rate']}%", font=f_mono_b, fill=fade(STRONG, a))
        d.text((230, y + 6), f"{r['takeUp']:.0f}%", font=f_mono, fill=fade(MUTED, a))
        pdcol = RED if r["pd"] > 14 else AMB if r["pd"] > 9 else MUTED
        d.text((380, y + 6), f"{r['pd']:.1f}%" if r["takeUp"] > 0 else "-", font=f_mono, fill=fade(pdcol, a))
        w = 430 * max(0.0, r["profit"]) / vmax
        d.rounded_rectangle([560, y, 560 + 430, y + 32], radius=8, fill=fade((40, 40, 40), a))
        if w > 3: d.rounded_rectangle([560, y, 560 + w, y + 32], radius=8, fill=fade(GRN if isb else (80, 84, 92), a))
        d.text((1010, y + 4), f"${r['profit']:.0f}", font=f_mono, fill=fade(INK, a))
        if isb and t > 4.6: put_line(d, 1110, y + 6, X["best"], fade(GRN, prog(t, 4.6)), f_mono_s)
    caption(d, t, 5.0, X["cap1"](round(C["best"] * 100)), MUTED, y=640)
    caption(d, t, 5.6, X["cap2"], AMB, y=676)

def s_credit_es(d, t): s_credit(d, t, "es")

def s_experiment(d, t):
    import math
    E = D["experiment"]
    head(d, t, "How many visitors does a price test need?", f"Best price ${E['best']['price']}: who finds it, and how fast")
    x0, x1, y0, y1 = 130, 1000, 170, 470
    lo, hi = math.log(25), math.log(2000)
    X = lambda v: x0 + (math.log(v) - lo) / (hi - lo) * (x1 - x0)
    Y = lambda p: y1 - (y1 - y0) * p
    for p in (0, 0.5, 0.9, 1):
        d.line([x0, Y(p), x1, Y(p)], fill=LINE, width=1)
        if p != 0.9: d.text((x0 - 62, Y(p) - 12), f"{int(p * 100)}%", font=f_small, fill=fade(SOFT, 1))
    for v in (25, 100, 500, 2000):
        d.line([X(v), y1, X(v), y1 + 8], fill=(90, 90, 90), width=2)
        d.text((X(v) - 22, y1 + 14), f"{v:,}", font=f_small, fill=fade(SOFT, 1))
    d.text((x0 + 250, y1 + 46), "visitors who saw one price each", font=f_small, fill=fade(SOFT, 1))
    d.text((x0, y0 - 38), "chance of recommending a near-best price", font=f_small, fill=fade(MUTED, 1))
    colors = {"thompson": GRN, "epsilon-greedy": AMB, "ab-test": RED}
    a = prog(t, 0.6, 4.2)
    for k, s in enumerate(E["strategies"]):
        col = colors[s["name"]]
        pts = [(X(c["visitors"]), Y(c["found"])) for c in s["curve"]]
        # draw the polyline up to the animated fraction of the visitors axis
        xmax = x0 + (x1 - x0) * a
        shown = [p for p in pts if p[0] <= xmax]
        if len(shown) >= 2: d.line(shown, fill=col, width=5, joint="curve")
        for p in shown: d.ellipse([p[0] - 5, p[1] - 5, p[0] + 5, p[1] + 5], fill=col)
        d.rectangle([1040, 200 + k * 46, 1062, 222 + k * 46], fill=col)
        d.text((1074, 198 + k * 46), s["name"], font=f_small, fill=fade(STRONG, 1))
    c = prog(t, 5.2, 0.5)
    if c > 0:
        by = {s["name"]: s for s in E["strategies"]}
        th, ab = by["thompson"], by["ab-test"]
        v90 = f"{th['visitorsFor90']:,}" if th["visitorsFor90"] else "more than 2,000"
        d.text((120, 566), f"thompson earns {th['pctOfBest']:.0f}% of the best and is sure after {v90} visitors", font=f_mono_b, fill=fade(GRN, c))
        d.text((120, 610), f"the A/B test earns {ab['pctOfBest']:.0f}% and finds the price {ab['found'] * 100:.0f}% of the time", font=f_small, fill=fade(RED, c))
    caption(d, t, 6.6, "Simulated in the market you assume: it shows the cost of testing, not the real market.", MUTED, y=668)

JOBS = {
    "story-1-problem": (15.0, s_problem), "story-2-agents": (21.0, s_agents),
    "story-3-run": (term_len(RUN_STEPS, line_dt=0.26) + 4.5, s_run),
    "install": (term_len(INSTALL_STEPS, rate=36) + 3.5, s_install), "quickstart-terminal": (term_len(QS_STEPS, line_dt=0.3) + 4.0, s_quick),
    "quickstart-code": (term_len(CODE_STEPS, rate=60) + 5.0, s_code), "reproducible": (10.5, s_repro),
    "wtp-range": (13.5, s_range), "sensitivity": (13.0, s_sensitivity), "survey": (11.0, s_survey), "weighted": (10.5, s_weighted), "ltv": (9.0, s_ltv), "impact": (8.5, s_impact), "learn": (9.0, s_learn), "experiment": (10.0, s_experiment), "switching": (11.0, s_switching), "check": (12.0, s_check), "calibrate": (12.5, s_calib), "markets": (12.5, s_markets), "how-it-works": (11.0, s_how),
    "pmf": (9.0, s_pmf), "profit": (13.5, s_profit), "sweep": (10.0, s_sweep), "credit": (9.5, s_credit), "credit-es": (9.5, s_credit_es), "fixed-cost": (9.0, s_fixed), "spread": (10.5, s_spread),
    "formats": (term_len(FMT_STEPS, rate=50, line_dt=0.2) + 4.0, s_formats), "features": (9.0, s_features), "limits": (8.5, s_limits),
    "examples": (term_len(EX_STEPS, rate=48, line_dt=0.22) + 4.5, s_examples),
    "use-cases": (9.0, s_usecases), "returns": (8.0, s_returns), "model-limits": (8.0, s_assume),
    "tests": (term_len(TEST_STEPS, rate=44) + 9.0, s_tests), "license": (6.5, s_license),
}
for name, (dur, fn) in JOBS.items():
    render(name, dur, fn)
