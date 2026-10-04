"""
Slide-ready PNG charts for one results version: Hybrid (live app), CosRA and TECosRA only.

Called by plot_results.py; not run on its own. Needs matplotlib (python3 -m pip install --user matplotlib).
Every chart is 16:9 at 2400 x 1350 px on a white background, so it drops straight into Keynote,
PowerPoint or Google Slides. Colors follow the model, never its rank:
TECosRA blue, Hybrid orange, CosRA green (validated for color-blind separation).
"""
from __future__ import annotations

import logging
from pathlib import Path

import matplotlib

matplotlib.use('Agg')
import matplotlib.pyplot as plt  # noqa: E402

logging.getLogger('matplotlib.font_manager').setLevel(logging.ERROR)

INK, INK2, MUTED, GRID, AXIS = '#0b0b0b', '#52514e', '#7a7873', '#e1e0d9', '#c3c2b7'
COLOR = {'tecosra': '#2a78d6', 'hybrid': '#eb6834', 'cosra': '#1baf7a'}
ARCH = {'budget_student': 'Budget student', 'local_car_dog': 'Local, car + dog', 'quick_grab_commuter': 'Quick-grab commuter',
        'social': 'Social', 'specialty_enthusiast': 'Specialty fan', 'studier': 'Studier', 'tea_matcha_drinker': 'Tea / matcha'}

plt.rcParams.update({
    'font.family': 'sans-serif',
    'font.sans-serif': ['Helvetica Neue', 'Helvetica', 'Arial', 'DejaVu Sans'],
    'axes.edgecolor': AXIS, 'axes.labelcolor': INK2, 'axes.labelsize': 14,
    'xtick.color': INK2, 'ytick.color': INK2, 'xtick.labelsize': 13, 'ytick.labelsize': 13,
    'axes.spines.top': False, 'axes.spines.right': False,
    'savefig.facecolor': 'white', 'figure.facecolor': 'white',
})


def nice_max(v):
    for m in (0.1, 0.2, 0.25, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 1.0):
        if v <= m:
            return m
    return 1.0


def _figure(title, subtitle, footer):
    fig = plt.figure(figsize=(12, 6.75), dpi=200)
    fig.text(0.055, 0.945, title, fontsize=22, weight='bold', color=INK, va='top')
    fig.text(0.055, 0.875, subtitle, fontsize=14, color=INK2, va='top')
    fig.text(0.055, 0.03, footer, fontsize=10.5, color=MUTED)
    return fig


def _style(ax, axis='y'):
    ax.grid(axis=axis, color=GRID, linewidth=1)
    ax.set_axisbelow(True)
    ax.tick_params(length=0, pad=8)
    if axis == 'y':
        ax.spines['left'].set_visible(False)
    else:
        ax.spines['bottom'].set_visible(False)


def _legend(ax, models):
    handles = [plt.Rectangle((0, 0), 1, 1, color=COLOR[sid]) for _, sid, _ in models]
    ax.legend(handles, [name for _, _, name in models], loc='lower left', bbox_to_anchor=(0, 1.01), ncol=len(models),
              frameon=False, fontsize=13, handlelength=1.1, handleheight=1.1, borderaxespad=0, columnspacing=1.6)


def _save(fig, path):
    fig.savefig(path)
    plt.close(fig)
    return path


def _spread(ys, gap):
    """Nudge end labels apart (in data units) so they never overlap."""
    order = sorted(range(len(ys)), key=lambda i: ys[i])
    out = list(ys)
    for a, b in zip(order, order[1:]):
        if out[b] - out[a] < gap:
            out[b] = out[a] + gap
    return out


def cold_start(res, models, footer, path):
    cs = res['coldStart']
    cuts = sorted(cs, key=int)
    xs = [int(c) for c in cuts]
    fig = _figure('Cold start: ranking quality as users build history',
                  'NDCG@10 by number of visits before scoring. Left edge = a brand-new user. Band = ± 1 SD across seeds.', footer)
    ax = fig.add_axes([0.075, 0.15, 0.66, 0.64])
    top = nice_max(max(cs[c][k]['ndcg']['mean'] + cs[c][k]['ndcg']['sd'] for c in cuts for k, _, _ in models))
    ends = []
    for key, sid, name in models:
        m = [cs[c][key]['ndcg']['mean'] for c in cuts]
        s = [cs[c][key]['ndcg']['sd'] for c in cuts]
        ax.fill_between(xs, [a - b for a, b in zip(m, s)], [a + b for a, b in zip(m, s)], color=COLOR[sid], alpha=0.13, linewidth=0)
        ax.plot(xs, m, color=COLOR[sid], linewidth=2.5, marker='o', markersize=8, markeredgecolor='white', markeredgewidth=1.5)
        ends.append((m[-1], name, sid))
    for y, (v, name, sid) in zip(_spread([e[0] for e in ends], top * 0.06), ends):
        ax.annotate(f'{name}  {v:.3f}', xy=(xs[-1], v), xytext=(xs[-1] + 0.45, y), textcoords='data', va='center',
                    fontsize=14, color=INK, annotation_clip=False,
                    arrowprops=dict(arrowstyle='-', color=COLOR[sid], linewidth=2, shrinkA=0, shrinkB=6, relpos=(0, 0.5)))
    ax.set_xticks(xs)
    ax.set_xlim(min(xs) - 0.3, max(xs) + 0.3)
    ax.set_ylim(0, top)
    ax.set_xlabel('Visits the user has made before being scored')
    ax.set_ylabel('NDCG@10 (higher is better)')
    _style(ax)
    return _save(fig, path)


def overall(res, models, footer, path):
    ov = res['overall']
    fig = _figure('Overall ranking quality with full history',
                  'NDCG@10 after eight simulated weeks of visits. Whiskers = ± 1 SD across seeds.', footer)
    ax = fig.add_axes([0.075, 0.15, 0.88, 0.64])
    m = [ov[k]['ndcg']['mean'] for k, _, _ in models]
    s = [ov[k]['ndcg']['sd'] for k, _, _ in models]
    top = nice_max(max(a + b for a, b in zip(m, s)) * 1.12)
    xs = range(len(models))
    ax.bar(xs, m, width=0.55, color=[COLOR[sid] for _, sid, _ in models])
    ax.errorbar(xs, m, yerr=s, fmt='none', ecolor=INK2, elinewidth=1.5, capsize=7)
    for x, a, b in zip(xs, m, s):
        ax.text(x, a + b + top * 0.02, f'{a:.3f}', ha='center', va='bottom', fontsize=16, weight='bold', color=INK)
    ax.set_xticks(list(xs))
    ax.set_xticklabels([name for _, _, name in models], fontsize=15, color=INK)
    ax.set_ylim(0, top)
    ax.set_ylabel('NDCG@10 (higher is better)')
    _style(ax)
    return _save(fig, path)


def metrics(res, models, footer, path):
    ov = res['overall']
    mets = [('ndcg', 'NDCG@10'), ('precision', 'Precision@10'), ('recall', 'Recall@10'), ('hitRate', 'Hit rate@10')]
    fig = _figure('Four ranking metrics, full history',
                  'Same simulated users; each metric scores the top-10 list against the shops the user would like most.', footer)
    ax = fig.add_axes([0.075, 0.14, 0.88, 0.62])
    w = 0.26
    for i, (key, sid, name) in enumerate(models):
        xs = [g + (i - (len(models) - 1) / 2) * w for g in range(len(mets))]
        vals = [ov[key][mk]['mean'] for mk, _ in mets]
        sds = [ov[key][mk]['sd'] for mk, _ in mets]
        ax.bar(xs, vals, width=w - 0.02, color=COLOR[sid])
        ax.errorbar(xs, vals, yerr=sds, fmt='none', ecolor=INK2, elinewidth=1, capsize=3)
        for x, v, sd in zip(xs, vals, sds):
            ax.text(x, v + sd + 0.012, f'{v:.2f}', ha='center', va='bottom', fontsize=11, color=INK)
    ax.set_xticks(range(len(mets)))
    ax.set_xticklabels([lab for _, lab in mets], fontsize=15, color=INK)
    ax.set_ylim(0, 1.0)
    ax.set_ylabel('Score (higher is better)')
    _style(ax)
    _legend(ax, models)
    return _save(fig, path)


def by_user_type(res, models, footer, path):
    ba = res['byArchetype']
    tec = next(k for k, sid, _ in models if sid == 'tecosra')
    archs = sorted(ba, key=lambda a: ba[a][tec]['ndcg']['mean'])  # best at the top
    fig = _figure('Ranking quality by type of user',
                  'NDCG@10 with full history for each persona in the synthetic population.', footer)
    ax = fig.add_axes([0.2, 0.165, 0.76, 0.6])
    h = 0.26
    for i, (key, sid, name) in enumerate(models):
        ys = [r + ((len(models) - 1) / 2 - i) * h for r in range(len(archs))]
        vals = [ba[a][key]['ndcg']['mean'] for a in archs]
        ax.barh(ys, vals, height=h - 0.03, color=COLOR[sid])
        for y, v in zip(ys, vals):
            ax.text(v + 0.008, y, f'{v:.2f}', va='center', fontsize=10.5, color=INK2)
    ax.set_yticks(range(len(archs)))
    ax.set_yticklabels([ARCH.get(a, a) for a in archs], fontsize=14, color=INK)
    ax.set_xlim(0, nice_max(max(ba[a][k]['ndcg']['mean'] for a in archs for k, _, _ in models) * 1.1))
    ax.set_xlabel('NDCG@10 (higher is better)')
    _style(ax, axis='x')
    _legend(ax, models)
    return _save(fig, path)


def progress(history, footer, path):
    """history: [(info, res, models)] oldest first, ending with this version."""
    labels = [info['version'] for info, _, _ in history]
    xs = list(range(len(history)))
    fig = _figure('Results across versions',
                  'NDCG@10 for every saved run. Each version = one run of the simulation after a change.', footer)
    panels = [('Full history', lambda r, k: r['overall'][k]['ndcg']),
              ('Brand-new user (0 visits)', lambda r, k: r['coldStart'][min(r['coldStart'], key=int)][k]['ndcg'])]
    names = {sid: name.split(' (λ')[0] for _, sid, name in history[-1][2]}
    tops = []
    axes = []
    for p, (title, get) in enumerate(panels):
        ax = fig.add_axes([0.075 + p * 0.47, 0.15, 0.4, 0.6])
        axes.append(ax)
        for sid in ('hybrid', 'cosra', 'tecosra'):
            pts = []
            for info, res, models in history:
                key = next(k for k, s, _ in models if s == sid)
                pts.append(get(res, key))
            m = [d['mean'] for d in pts]
            ax.plot(xs, m, color=COLOR[sid], linewidth=2.5, marker='o', markersize=7, markeredgecolor='white', markeredgewidth=1.5)
            tops.append(max(d['mean'] + d['sd'] for d in pts))
        ax.set_title(title, loc='left', fontsize=15, color=INK, pad=10)
        ax.set_xticks(xs)
        ax.set_xticklabels(labels, rotation=45 if len(xs) > 8 else 0, ha='right' if len(xs) > 8 else 'center')
        ax.set_xlim(-0.3, max(xs) + 0.3)
        _style(ax)
    for ax in axes:
        ax.set_ylim(0, nice_max(max(tops)))
    axes[0].set_ylabel('NDCG@10 (higher is better)')
    order = ('hybrid', 'cosra', 'tecosra')
    handles = [plt.Line2D([], [], color=COLOR[s], linewidth=3) for s in order]
    fig.legend(handles, [names[s] for s in order], loc='upper right', bbox_to_anchor=(0.96, 0.95),
               ncol=3, frameon=False, fontsize=13)
    return _save(fig, path)


def draw_all(out_dir: Path, res, models, footer, history):
    out_dir.mkdir(parents=True, exist_ok=True)
    paths = [cold_start(res, models, footer, out_dir / '01_cold_start.png'),
             overall(res, models, footer, out_dir / '02_overall_ndcg.png'),
             metrics(res, models, footer, out_dir / '03_metrics.png'),
             by_user_type(res, models, footer, out_dir / '04_by_user_type.png')]
    if len(history) >= 2:
        paths.append(progress(history, footer, out_dir / '05_progress_by_version.png'))
    return paths
