#!/usr/bin/env python3
"""
Charts for the trust-dynamics simulation (server/scripts/sim-trust.ts).

Reads out/results/trust_results.json and writes PNGs to out/results/charts/:
  trust_over_picks.png         mean simulated trust over 15 picks, main scenario (±1 sd across seeds)
  trust_over_picks_poster.png  the same, sized for the comps poster's right column

SYNTHETIC: simulated users with assumed trust dynamics. Needs matplotlib
(pip install matplotlib); prints a note and exits cleanly without it.
"""
import json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
RESULTS = HERE / 'out' / 'results' / 'trust_results.json'
CHARTS = HERE / 'out' / 'results' / 'charts'

SERIES = [  # (arm name in the results, legend label, color, line style)
    ('CosRA (λ = 0)', 'CosRA (no borrowing)', '#8C8C8C', '-'),
    ('C · static λ = 0.5', 'TECosRA, fixed λ', '#2F6DB5', '-'),
    ('D · dynamic (κ = 2)', 'Arm D, dynamic λ', '#D9622B', (0, (3, 2))),
]


def draw(res, path, width_in, height_in, font_pt, scenario='main'):
    import matplotlib
    matplotlib.use('Agg')
    import matplotlib.pyplot as plt
    from matplotlib import font_manager
    have = {f.name for f in font_manager.fontManager.ttflist}
    family = next((f for f in ('Calibri', 'Carlito', 'Arial', 'DejaVu Sans') if f in have), 'sans-serif')
    plt.rcParams.update({'font.size': font_pt, 'font.family': family})
    arms = res['scenarios'][scenario]['arms']
    rounds = range(1, res['rounds'] + 1)
    fig, ax = plt.subplots(figsize=(width_in, height_in), dpi=300)
    for key, label, color, style in SERIES:
        m = [r['mean'] for r in arms[key]['trust']]
        s = [r['sd'] for r in arms[key]['trust']]
        ax.fill_between(rounds, [a - b for a, b in zip(m, s)], [a + b for a, b in zip(m, s)], color=color, alpha=0.15, lw=0)
        ax.plot(rounds, m, color=color, ls=style, lw=1.1, label=label)
    ax.set_xlabel('Recommendation number', labelpad=1)
    ax.set_ylabel('Simulated trust', labelpad=1)
    ax.set_xlim(1, res['rounds'])
    ax.set_xticks([1, 5, 10, 15])
    for side in ('top', 'right'):
        ax.spines[side].set_visible(False)
    ax.tick_params(length=2, pad=1)
    # Legend above the plot so it never covers a line (D overlaps C by design of the result).
    ax.legend(frameon=False, loc='lower center', bbox_to_anchor=(0.5, 1.0), ncol=3, handlelength=1.8,
              columnspacing=0.8, handletextpad=0.4, borderaxespad=0.1)
    fig.tight_layout(pad=0.2)
    fig.savefig(path, dpi=300)
    plt.close(fig)


def main():
    try:
        import matplotlib  # noqa: F401
    except ImportError:
        print('plot_trust.py: matplotlib not installed (pip install matplotlib); skipping charts.')
        return 0
    res = json.loads(RESULTS.read_text())
    CHARTS.mkdir(parents=True, exist_ok=True)
    draw(res, CHARTS / 'trust_over_picks.png', 6.0, 3.2, 10)
    draw(res, CHARTS / 'trust_over_picks_poster.png', 2.14, 1.0, 4.6)
    print(f'wrote {CHARTS / "trust_over_picks.png"} and the poster version')
    return 0


if __name__ == '__main__':
    sys.exit(main())
