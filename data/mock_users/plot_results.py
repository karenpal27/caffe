#!/usr/bin/env python3
"""
Turn the offline-evaluation results into charts you can open in a browser.

Reads  out/results/sim_results.json   (written by `npm run eval:sim`)
Writes out/results/sim_dashboard.html (self-contained: data, SVG charts and script inline)

Run:   python3 plot_results.py            then  open out/results/sim_dashboard.html
       python3 plot_results.py --fragment  writes the page body only (for publishing as an artifact)

Standard library only. SYNTHETIC USERS: every number is a simulation / sensitivity analysis.
"""
import argparse, html, json, math
from datetime import date
from pathlib import Path

HERE = Path(__file__).resolve().parent
RESULTS = HERE / 'out' / 'results' / 'sim_results.json'
OUT = HERE / 'out' / 'results' / 'sim_dashboard.html'

LABEL = {'random': 'Random', 'popular': 'Popular', 'baseline (live app)': 'Live app', 'explore': 'Explore', 'cosra': 'CosRA',
         'live app, v1 questions': 'Live app, old questions'}
ARCH = {'budget_student': 'Budget student', 'local_car_dog': 'Local, car + dog', 'quick_grab_commuter': 'Quick-grab commuter',
        'social': 'Social', 'specialty_enthusiast': 'Specialty fan', 'studier': 'Studier', 'tea_matcha_drinker': 'Tea / matcha'}
SEQ = ['#cde2fb', '#b7d3f6', '#9ec5f4', '#86b6ef', '#6da7ec', '#5598e7', '#3987e5', '#2a78d6', '#256abf', '#1c5cab', '#184f95', '#104281']

def label(name):
    if name.startswith('tecosra_λ='):
        return f'TECosRA λ {name.split("=")[1]}'
    return LABEL.get(name, name)

esc = lambda s: html.escape(str(s), quote=True)
f3 = lambda x: f'{x:.3f}'

def nice_max(v):
    for m in (0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1.0):
        if v <= m:
            return m
    return math.ceil(v * 10) / 10

# ---------------------------------------------------------------- charts
def line_chart(xs, series, x_title, y_title, y_max, chart_id, x_labels=None, x_scale='linear'):
    """series: [(name, css_var, [(mean, sd)...], dashed)]. Direct labels at the right end + legend above."""
    W, H, L, R, T, B = 740, 330, 54, 190, 16, 46
    pw, ph = W - L - R, H - T - B
    if x_scale == 'linear':
        lo, hi = min(xs), max(xs)
        X = lambda x: L + (x - lo) / (hi - lo) * pw
    else:
        X = lambda x: L + xs.index(x) / (len(xs) - 1) * pw
    Y = lambda y: T + ph - y / y_max * ph
    out = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-labelledby="{chart_id}-t" class="chart">']
    step = 0.1 if y_max >= 0.4 else 0.05
    ticks = [i * step for i in range(int(round(y_max / step)) + 1)]
    for t in ticks:
        out.append(f'<line x1="{L}" x2="{L + pw}" y1="{Y(t):.1f}" y2="{Y(t):.1f}" class="grid"/>')
        out.append(f'<text x="{L - 8}" y="{Y(t) + 4:.1f}" class="tick" text-anchor="end">{t:.2f}</text>')
    out.append(f'<line x1="{L}" x2="{L + pw}" y1="{Y(0):.1f}" y2="{Y(0):.1f}" class="axis"/>')
    for i, x in enumerate(xs):
        lab = x_labels[i] if x_labels else x
        out.append(f'<text x="{X(x):.1f}" y="{T + ph + 18}" class="tick" text-anchor="middle">{esc(lab)}</text>')
    out.append(f'<text x="{L + pw / 2:.1f}" y="{H - 6}" class="axis-title" text-anchor="middle">{esc(x_title)}</text>')
    out.append(f'<text x="14" y="{T + ph / 2:.1f}" class="axis-title" text-anchor="middle" transform="rotate(-90 14 {T + ph / 2:.1f})">{esc(y_title)}</text>')
    # end labels, nudged apart so they never collide
    ends = sorted(((Y(pts[-1][0]), name, var) for name, var, pts, _ in series), key=lambda e: e[0])
    placed = []
    for y, name, var in ends:
        y = max(y, placed[-1] + 15) if placed else y
        placed.append(y)
    end_y = {name: y for (_, name, _), y in zip(ends, placed)}
    for name, var, pts, dashed in series:
        d = ' '.join(f'{"M" if i == 0 else "L"}{X(x):.1f},{Y(m):.1f}' for i, (x, (m, s)) in enumerate(zip(xs, pts)))
        dash = ' stroke-dasharray="5 4"' if dashed else ''
        out.append(f'<g class="series"><path d="{d}" fill="none" stroke="var({var})" stroke-width="2"{dash} stroke-linejoin="round"/>')
        for x, (m, s) in zip(xs, pts):
            if s > 0:
                out.append(f'<line x1="{X(x):.1f}" x2="{X(x):.1f}" y1="{Y(m - s):.1f}" y2="{Y(m + s):.1f}" stroke="var({var})" stroke-width="1.5" opacity=".55"/>')
            out.append(f'<circle cx="{X(x):.1f}" cy="{Y(m):.1f}" r="4.5" fill="var({var})" stroke="var(--surface)" stroke-width="2"/>')
        for i, (x, (m, s)) in enumerate(zip(xs, pts)):
            lab = x_labels[i] if x_labels else x
            tip = f'{label(name)} · {x_title.split(" (")[0]} {lab}: NDCG {f3(m)} ± {f3(s)}'
            out.append(f'<circle cx="{X(x):.1f}" cy="{Y(m):.1f}" r="11" class="hit" tabindex="0" data-tip="{esc(tip)}"/>')
        ly = end_y[name]
        out.append(f'<line x1="{X(xs[-1]) + 7:.1f}" x2="{X(xs[-1]) + 15:.1f}" y1="{ly:.1f}" y2="{ly:.1f}" stroke="var({var})" stroke-width="2"/>')
        out.append(f'<text x="{X(xs[-1]) + 19:.1f}" y="{ly + 4:.1f}" class="direct">{esc(label(name))} <tspan class="val">{f3(pts[-1][0])}</tspan></text></g>')
    out.append('</svg>')
    legend = ''.join(f'<span class="key"><i style="background:var({var})"{" class=dash" if dashed else ""}></i>{esc(label(n))}</span>'
                     for n, var, _, dashed in series)
    return f'<div class="legend">{legend}</div>' + ''.join(out)

def bar_chart(rows, chart_id):
    """rows: [(name, mean, sd, highlight)] sorted best first; one hue, ±sd whisker."""
    W, rowh, L, R, T = 720, 34, 150, 70, 8
    H = T + rowh * len(rows) + 30
    vmax = nice_max(max(m + s for _, m, s, _ in rows))
    pw = W - L - R
    X = lambda v: L + v / vmax * pw
    out = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-labelledby="{chart_id}-t" class="chart">']
    step = 0.1 if vmax >= 0.4 else 0.05
    for i in range(int(round(vmax / step)) + 1):
        t = i * step
        out.append(f'<line x1="{X(t):.1f}" x2="{X(t):.1f}" y1="{T}" y2="{T + rowh * len(rows)}" class="grid"/>')
        out.append(f'<text x="{X(t):.1f}" y="{H - 10}" class="tick" text-anchor="middle">{t:.2f}</text>')
    for i, (name, m, s, hl) in enumerate(rows):
        y = T + i * rowh + 7
        h = rowh - 14
        w = max(X(m) - L, 0)
        fill = 'var(--bar-hl)' if hl else 'var(--bar)'
        out.append(f'<text x="{L - 10}" y="{y + h / 2 + 4:.1f}" class="cat{" strong" if hl else ""}" text-anchor="end">{esc(label(name))}</text>')
        out.append(f'<path d="M{L},{y} h{w - 4:.1f} a4,4 0 0 1 4,4 v{h - 8} a4,4 0 0 1 -4,4 h{-(w - 4):.1f} z" fill="{fill}"/>')
        out.append(f'<line x1="{X(m - s):.1f}" x2="{X(m + s):.1f}" y1="{y + h / 2:.1f}" y2="{y + h / 2:.1f}" class="whisker"/>')
        out.append(f'<text x="{X(m + s) + 8:.1f}" y="{y + h / 2 + 4:.1f}" class="val">{f3(m)}</text>')
        out.append(f'<rect x="{L}" y="{y - 6}" width="{pw}" height="{rowh}" class="hit" tabindex="0" data-tip="{esc(label(name))}: NDCG@10 {f3(m)} ± {f3(s)}"/>')
    out.append(f'<line x1="{L}" x2="{L}" y1="{T}" y2="{T + rowh * len(rows)}" class="axis"/></svg>')
    return ''.join(out)

def heatmap(strategies, archetypes, value, chart_id):
    vals = [value(a, s) for a in archetypes for s in strategies]
    lo, hi = min(v for v, _ in vals), max(v for v, _ in vals)
    head = ''.join(f'<th scope="col">{esc(ARCH.get(a, a))}</th>' for a in archetypes)
    body = []
    for s in strategies:
        cells = []
        for a in archetypes:
            m, sd = value(a, s)
            k = 0 if hi == lo else round((m - lo) / (hi - lo) * (len(SEQ) - 1))
            ink = '#ffffff' if k >= 6 else '#0b0b0b'
            cells.append(f'<td tabindex="0" style="background:{SEQ[k]};color:{ink}" data-tip="{esc(label(s))} · {esc(ARCH.get(a, a))}: NDCG {f3(m)} ± {f3(sd)}">{m:.2f}</td>')
        body.append(f'<tr><th scope="row">{esc(label(s))}</th>{"".join(cells)}</tr>')
    scale = ''.join(f'<i style="background:{c}"></i>' for c in SEQ)
    return (f'<div class="scroll"><table class="heat" aria-labelledby="{chart_id}-t"><thead><tr><th></th>{head}</tr></thead>'
            f'<tbody>{"".join(body)}</tbody></table></div>'
            f'<div class="ramp"><span>{lo:.2f}</span><span class="bar">{scale}</span><span>{hi:.2f}</span><span class="muted">NDCG@10, lighter = lower</span></div>')

def table(headers, rows):
    h = ''.join(f'<th scope="col">{esc(x)}</th>' for x in headers)
    b = ''.join('<tr>' + ''.join((f'<th scope="row">{esc(c)}</th>' if i == 0 else f'<td>{esc(c)}</td>') for i, c in enumerate(r)) + '</tr>' for r in rows)
    return f'<div class="scroll"><table class="data"><thead><tr>{h}</tr></thead><tbody>{b}</tbody></table></div>'

# ---------------------------------------------------------------- page
CSS = """
:root{
  /* Layout: one reading column of figures, summary tiles first, tables folded below each chart. */
  --bg:#f6f6f3;--surface:#fcfcfb;--ink:#0b0b0b;--ink-2:#52514e;--muted:#7a7873;--grid:#e1e0d9;--axis:#c3c2b7;
  --line:rgba(11,11,11,.10);--s1:#2a78d6;--s2:#eb6834;--s3:#1baf7a;--s4:#eda100;--s5:#e87ba4;--s0:#898781;
  --bar:#9ec5f4;--bar-hl:#2a78d6;--warn-bg:#fff3d6;--warn-ink:#6b4a00;
  --sans:"Public Sans",system-ui,-apple-system,"Segoe UI",sans-serif;--mono:"IBM Plex Mono",ui-monospace,Menlo,monospace;
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--bg:#0f0f0e;--surface:#1a1a19;--ink:#ffffff;--ink-2:#c3c2b7;--muted:#9a988f;
  --grid:#2c2c2a;--axis:#383835;--line:rgba(255,255,255,.10);--s1:#3987e5;--s2:#d95926;--s3:#199e70;--s4:#c98500;--s5:#d55181;--s0:#898781;
  --bar:#1c5cab;--bar-hl:#6da7ec;--warn-bg:#3a2e10;--warn-ink:#ffd27a;color-scheme:dark}}
:root[data-theme="dark"]{--bg:#0f0f0e;--surface:#1a1a19;--ink:#ffffff;--ink-2:#c3c2b7;--muted:#9a988f;
  --grid:#2c2c2a;--axis:#383835;--line:rgba(255,255,255,.10);--s1:#3987e5;--s2:#d95926;--s3:#199e70;--s4:#c98500;--s5:#d55181;--s0:#898781;
  --bar:#1c5cab;--bar-hl:#6da7ec;--warn-bg:#3a2e10;--warn-ink:#ffd27a;color-scheme:dark}
body{background:var(--bg);color:var(--ink);font-family:var(--sans);font-size:15px;line-height:1.5;margin:0}
.wrap{max-width:980px;margin:0 auto;padding:32px 20px 64px;display:grid;gap:28px}
header{display:grid;gap:8px}
.eyebrow{font:600 12px/1 var(--mono);letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
h1{font-size:clamp(26px,4vw,34px);line-height:1.15;margin:0;text-wrap:balance;letter-spacing:-.01em}
h2{font-size:19px;margin:0;text-wrap:balance}
.meta{color:var(--ink-2);margin:0;max-width:70ch}
.flag{justify-self:start;display:inline-flex;gap:8px;align-items:center;background:var(--warn-bg);color:var(--warn-ink);
  border-radius:999px;padding:5px 12px;font-size:13px;font-weight:600}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:12px}
.tile{background:var(--surface);border:1px solid var(--line);border-radius:10px;padding:14px 16px;display:grid;gap:4px;min-width:0}
.tile .k{font-size:13px;color:var(--ink-2)}
.tile .v{font:600 22px/1.15 var(--sans)}
.tile .s{font-size:13px;color:var(--muted)}
section.fig{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:20px;display:grid;gap:12px;min-width:0}
.lede{margin:0;color:var(--ink-2);max-width:72ch}
.chart{width:100%;height:auto;display:block;overflow:visible}
.grid{stroke:var(--grid);stroke-width:1}.axis{stroke:var(--axis);stroke-width:1}
.tick{fill:var(--muted);font:12px var(--mono);font-variant-numeric:tabular-nums}
.axis-title{fill:var(--ink-2);font-size:12px}
.direct{fill:var(--ink);font-size:12.5px;font-weight:600}.direct .val,.val{fill:var(--ink-2);font:12px var(--mono);font-weight:400}
.cat{fill:var(--ink-2);font-size:13px}.cat.strong{fill:var(--ink);font-weight:700}
.whisker{stroke:var(--ink-2);stroke-width:1.5}
.hit{fill:transparent;cursor:default}.hit:focus{outline:none;stroke:var(--ink);stroke-width:1.5}
.legend{display:flex;flex-wrap:wrap;gap:6px 16px;font-size:13px;color:var(--ink-2)}
.key{display:inline-flex;align-items:center;gap:6px}.key i{width:16px;height:3px;border-radius:2px;display:inline-block}
.key i.dash{background:repeating-linear-gradient(90deg,var(--s0) 0 5px,transparent 5px 8px)!important}
details{border-top:1px solid var(--line);padding-top:10px}summary{cursor:pointer;color:var(--ink-2);font-size:14px}
.scroll{overflow-x:auto}
table{border-collapse:collapse;font-size:13px;font-variant-numeric:tabular-nums;width:100%}
.data th,.data td{padding:6px 10px;border-bottom:1px solid var(--line);text-align:right;white-space:nowrap}
.data th[scope=row],.data thead th:first-child{text-align:left}
.data thead th{color:var(--ink-2);font-weight:600}
.heat th,.heat td{padding:8px 10px;text-align:center;white-space:nowrap}
.heat th[scope=row]{text-align:left;font-weight:600;color:var(--ink)}.heat thead th{font-weight:500;color:var(--ink-2);font-size:12px}
.heat td{font:600 13px var(--mono);border:2px solid var(--surface);border-radius:4px}
.heat td:focus{outline:2px solid var(--ink);outline-offset:-2px}
.ramp{display:flex;align-items:center;gap:8px;font:12px var(--mono);color:var(--ink-2);flex-wrap:wrap}
.ramp .bar{display:inline-flex}.ramp .bar i{width:14px;height:10px;display:inline-block}
.muted{color:var(--muted);font-family:var(--sans)}
ul.read{margin:0;padding-left:18px;color:var(--ink-2);display:grid;gap:4px;max-width:75ch}
#tip{position:fixed;pointer-events:none;background:var(--ink);color:var(--surface);font-size:12.5px;padding:6px 9px;border-radius:6px;
  max-width:280px;z-index:10;box-shadow:0 2px 8px rgba(0,0,0,.18)}
@media (prefers-reduced-motion:no-preference){.hit,.heat td{transition:outline-color .1s}}
"""

JS = """
(function(){var t=document.getElementById('tip');
function show(e){var el=e.target.closest('[data-tip]');if(!el){t.hidden=true;return;}t.textContent=el.getAttribute('data-tip');t.hidden=false;
var r=el.getBoundingClientRect(),x=(e.clientX!==undefined&&e.type!=='focusin')?e.clientX:r.left+r.width/2,y=(e.clientY!==undefined&&e.type!=='focusin')?e.clientY:r.top;
var w=t.offsetWidth;t.style.left=Math.max(8,Math.min(window.innerWidth-w-8,x-w/2))+'px';t.style.top=Math.max(8,y-t.offsetHeight-12)+'px';}
document.addEventListener('pointermove',show);document.addEventListener('focusin',show);
document.addEventListener('pointerleave',function(){t.hidden=true});document.addEventListener('focusout',function(){t.hidden=true});})();
"""

def build(res):
    ov, cs, ba = res['overall'], res['coldStart'], res['byArchetype']
    names = list(ov)
    nd = lambda d, n: (d[n]['ndcg']['mean'], d[n]['ndcg']['sd'])
    cuts = sorted(cs, key=int)
    xs = [int(c) for c in cuts]
    tec = [n for n in names if n.startswith('tecosra')]
    best_tec = max(tec, key=lambda n: sum(cs[c][n]['ndcg']['mean'] for c in cuts)) if tec else None
    line_names = [('random', '--s0', True), ('popular', '--s3', False), ('live app, v1 questions', '--s5', False),
                  ('baseline (live app)', '--s2', False), ('cosra', '--s4', False)] + ([(best_tec, '--s1', False)] if best_tec else [])
    line_series = [(n, var, [nd(cs[c], n) for c in cuts], dashed) for n, var, dashed in line_names if n in ov]
    y_max = nice_max(max(m + s for _, _, pts, _ in line_series for m, s in pts))

    ranked = sorted(names, key=lambda n: -ov[n]['ndcg']['mean'])
    bars = [(n, *nd(ov, n), n == ranked[0]) for n in ranked]

    lam = sorted([(0.0, 'cosra')] + [(float(n.split('=')[1]), n) for n in tec])
    lam_series = [('New user (0 visits)', '--s1', [nd(cs[cuts[0]], n) for _, n in lam], False),
                  ('Full history', '--s2', [nd(ov, n) for _, n in lam], False)]
    lam_chart = line_chart([l for l, _ in lam], [(a, b, c, d) for a, b, c, d in lam_series], 'trust weight λ (λ 0 = CosRA)',
                           'NDCG@10', nice_max(max(m + s for _, _, p, _ in lam_series for m, s in p)), 'lam',
                           x_labels=[f'{l:g}' for l, _ in lam], x_scale='ordinal')

    heat_names = [n for n, _, _ in line_names if n in ov][::-1]
    archs = list(ba)

    # tiles
    n0 = {n: cs[cuts[0]][n]['ndcg']['mean'] for n in names}
    top0 = max(n0, key=n0.get)
    pop0 = n0.get('popular', 0)
    live_full, pop_full = ov['baseline (live app)']['ndcg']['mean'], ov['popular']['ndcg']['mean']
    tiles = [
        ('Best for a brand-new user', label(top0), f'NDCG {f3(n0[top0])} at 0 visits vs Popular {f3(pop0)}'),
        ('Best with full history', label(ranked[0]), f'NDCG {f3(ov[ranked[0]]["ndcg"]["mean"])} vs Random {f3(ov["random"]["ndcg"]["mean"])}'),
        ('Live app vs Popular (full history)', f'{live_full - pop_full:+.3f}', 'NDCG difference; negative means Popular wins'),
    ] + ([('New onboarding questions, new user', f"{n0['baseline (live app)'] - n0['live app, v1 questions']:+.3f}",
           'Live app NDCG at 0 visits, v2 minus v1 questions')] if 'live app, v1 questions' in n0 else []) + [
    ]
    tiles_html = ''.join(f'<div class="tile"><span class="k">{esc(k)}</span><span class="v">{esc(v)}</span><span class="s">{esc(s)}</span></div>' for k, v, s in tiles)

    M = [('ndcg', 'NDCG@10'), ('precision', 'Precision@10'), ('recall', 'Recall@10'), ('hitRate', 'Hit rate@10'),
         ('coverage', 'Coverage'), ('diversity', 'Diversity'), ('avgDistanceMi', 'Avg distance (mi)')]
    ov_table = table(['Strategy'] + [h for _, h in M],
                     [[label(n)] + [f"{ov[n][k]['mean']:.{2 if k == 'avgDistanceMi' else 3}f} ± {ov[n][k]['sd']:.{2 if k == 'avgDistanceMi' else 3}f}" for k, _ in M] for n in ranked])
    cs_table = table(['Strategy'] + [f'n = {c}' for c in cuts], [[label(n)] + [f"{cs[c][n]['ndcg']['mean']:.3f} ± {cs[c][n]['ndcg']['sd']:.3f}" for c in cuts] for n in names])

    k = res.get('k', 10)
    seeds = len(res.get('seeds', []))
    return f"""<title>Caffe Offline Evaluation</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;600&family=Public+Sans:wght@400;500;600;700&display=swap">
<style>{CSS}</style>
<div class="wrap">
<header>
  <span class="eyebrow">Caffe · offline evaluation</span>
  <h1>How each recommender ranks shops for simulated users</h1>
  <p class="meta">{esc(res.get('dataset', ''))}. Ranking quality is NDCG@{k}: 1.0 means the user's true favorite shops sit at the top of a 10-shop list. Bars and points are the mean of {seeds} simulation seeds; whiskers show ± 1 standard deviation.</p>
  <span class="flag" role="note">⚠ Synthetic users: a simulation / sensitivity analysis, not evidence about real people</span>
</header>
<div class="tiles">{tiles_html}</div>

<section class="fig" aria-labelledby="cold-t">
  <h2 id="cold-t">Cold start: ranking quality by how many visits a user has made</h2>
  <p class="lede">New users join a population of established users. The headline claim is the left edge: what each method can do for someone with no history.</p>
  {line_chart(xs, line_series, 'visits before scoring (n)', 'NDCG@10', y_max, 'cold')}
  <details><summary>Show the numbers (all strategies)</summary>{cs_table}</details>
</section>

<section class="fig" aria-labelledby="ov-t">
  <h2 id="ov-t">Overall: NDCG@{k} with full simulated history</h2>
  <p class="lede">Every user keeps eight weeks of simulated visits; each method is scored on the five shops the user would like most but has not visited.</p>
  {bar_chart(bars, 'ov')}
  <details><summary>Show every metric</summary>{ov_table}</details>
</section>

<section class="fig" aria-labelledby="lam-t">
  <h2 id="lam-t">What the trust weight λ adds</h2>
  <p class="lede">λ 0 is plain CosRA. A flat line from 0.25 to 1 means the amount of trust matters less than whether any trust is used.</p>
  {lam_chart}
</section>

<section class="fig" aria-labelledby="arch-t">
  <h2 id="arch-t">NDCG@{k} by user type (full history)</h2>
  <p class="lede">Darker cells rank that user type's favorite shops higher. Each column is one archetype from the synthetic population.</p>
  {heatmap(heat_names, archs, lambda a, s: (ba[a][s]['ndcg']['mean'], ba[a][s]['ndcg']['sd']), 'arch')}
</section>

<section class="fig" aria-labelledby="read-t">
  <h2 id="read-t">How to read this</h2>
  <ul class="read">
    <li>A difference counts only if it is larger than the ± spread across seeds.</li>
    <li>Random is the floor. Popular recommends the same well-known shops to everyone; a personalized method should beat it.</li>
    <li>Coverage is the share of the catalog that appears in anyone's top 10. High NDCG with low coverage means a method wins by showing everyone the same few shops.</li>
    <li>For a new user, TECosRA's trust links come from matching onboarding answers, so describe it as "people who answered like you", not a social network.</li>
  </ul>
</section>
<p class="meta muted">Generated {date.today().isoformat()} from out/results/sim_results.json by data/mock_users/plot_results.py.</p>
</div>
<div id="tip" hidden></div>
<script>{JS}</script>"""

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--fragment', action='store_true', help='write the page body only (artifact publishing)')
    ap.add_argument('--out', type=Path, default=OUT)
    a = ap.parse_args()
    res = json.loads(RESULTS.read_text(encoding='utf-8'))
    page = build(res)
    if not a.fragment:
        page = ('<!doctype html><html lang="en"><head><meta charset="utf-8">'
                '<meta name="viewport" content="width=device-width,initial-scale=1">' + page + '</html>')
    a.out.parent.mkdir(parents=True, exist_ok=True)
    a.out.write_text(page, encoding='utf-8')
    print(f'wrote {a.out}')

if __name__ == '__main__':
    main()
