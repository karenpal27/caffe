/**
 * CosRA and TECosRA — bipartite resource diffusion.
 *
 * OFFLINE RESEARCH MODULE. Nothing here is wired into the live recommender;
 * it exists to be evaluated against the §6 blend (AGENTS.md) on benchmark data.
 *
 * CosRA is the parameter-free vertex similarity of Chen et al., "A vertex
 * similarity index for better personalized recommendation" (Physica A, 2017):
 *
 *     S_αβ = 1 / sqrt(k_α · k_β) · Σ_i (a_iα · a_iβ / k_i)
 *
 * where a_iα is 1 when user i selected item α, k_α and k_β are item degrees,
 * and k_i is the user's degree. It combines the cosine index (the normaliser)
 * with resource allocation (the 1/k_i weight), so popular items keep their
 * pull while niche items are not buried.
 *
 * TECosRA (Chen, Cheng, Wu, Chen & Wang, Applied Sciences 15(18):9935, 2025)
 * adds a trust term on top:
 *
 *     f'_i   = S · f_i                                 diffusion      (Eq. 3)
 *     f^T_iα = (1 / k_i) · Σ_{j ∈ trusted(i)} f'_jα    trust pool     (Eq. 4)
 *     f_iα   = λ · f^T_iα + f'_iα                      blend          (Eq. 5)
 *
 * λ = 0 degenerates to plain CosRA, which makes CosRA a built-in ablation
 * control rather than a separate implementation to keep in sync.
 *
 * Three ambiguities in the 2025 paper, each resolved toward the 2017 original
 * and flagged here so the choice is auditable:
 *
 *  1. Its Eq. 1 prints k_j in the normaliser. k_j is never defined — the text
 *     below it defines only k_α, k_β and k_i — and the 2017 paper has k_α.
 *     We use sqrt(k_α · k_β).
 *  2. k_i means the user's ITEM degree in Eq. 1 but the user's TRUST OUT-DEGREE
 *     in Eq. 4. Same symbol, two quantities. Kept separate here.
 *  3. Eq. 5 leaves the index j of b_ij unbound, since Eq. 4 already averaged
 *     over the trusted set. We read b_ij as "i trusts somebody", which f^T
 *     already encodes by being zero when the trust set is empty.
 *
 * Self-similarity S_αα is left as the formula yields it rather than forced to
 * 1: the diffusion in Eq. 3 sums over the user's own selections, so a forced 1
 * would silently privilege items they already have.
 *
 * Pure — no DB, no network (AGENTS.md §6). Complexity is O(|items| · |selected|
 * · overlap) per user, which is fine at research scale and would need a
 * precomputed similarity matrix before any live use.
 */

/** One implicit-feedback edge: user i selected item α (a_iα = 1). */
export interface Selection {
  userId: string;
  itemId: string;
}

/** A directed trust edge: `from` trusts `to` (b_ij = 1). */
export interface TrustEdge {
  from: string;
  to: string;
}

export interface ScoredItem {
  itemId: string;
  score: number;
}

export interface CosraModel {
  /** Every item in the bipartite graph, insertion-ordered. */
  readonly items: readonly string[];
  /** k_α — how many users selected this item. */
  itemDegree(itemId: string): number;
  /** k_i — how many items this user selected. */
  userDegree(userId: string): number;
  /** S_αβ, symmetric, 0 when the items share no user. */
  similarity(itemA: string, itemB: string): number;
  /** The items this user selected. */
  selectionsOf(userId: string): readonly string[];
}

/**
 * Index the user–item bipartite graph and expose CosRA similarity over it.
 * Duplicate selections collapse: the matrix is binary, per the paper's
 * preprocessing (ratings below 3 dropped, the rest treated as "selected").
 */
export function buildCosra(selections: readonly Selection[]): CosraModel {
  const usersByItem = new Map<string, Set<string>>();
  const itemsByUser = new Map<string, Set<string>>();

  for (const { userId, itemId } of selections) {
    let users = usersByItem.get(itemId);
    if (!users) {
      users = new Set<string>();
      usersByItem.set(itemId, users);
    }
    users.add(userId);

    let items = itemsByUser.get(userId);
    if (!items) {
      items = new Set<string>();
      itemsByUser.set(userId, items);
    }
    items.add(itemId);
  }

  const items = [...usersByItem.keys()];
  const itemDegree = (itemId: string): number => usersByItem.get(itemId)?.size ?? 0;
  const userDegree = (userId: string): number => itemsByUser.get(userId)?.size ?? 0;

  return {
    items,
    itemDegree,
    userDegree,
    selectionsOf(userId) {
      return [...(itemsByUser.get(userId) ?? [])];
    },
    similarity(itemA, itemB) {
      const a = usersByItem.get(itemA);
      const b = usersByItem.get(itemB);
      if (!a || !b || a.size === 0 || b.size === 0) return 0;

      // Σ_i (a_iα · a_iβ / k_i) — only co-selecting users contribute, so walk
      // the smaller set and probe the larger.
      const [small, large] = a.size <= b.size ? [a, b] : [b, a];
      let sum = 0;
      for (const userId of small) {
        if (!large.has(userId)) continue;
        const k = userDegree(userId);
        if (k > 0) sum += 1 / k;
      }
      if (sum === 0) return 0;

      return sum / Math.sqrt(a.size * b.size);
    },
  };
}

/**
 * Eq. 3 — f'_i = S · f_i. Spreads the user's own selections across every item
 * by similarity. Returns 0 for every item when the user has selected nothing,
 * which is what makes the trust term the whole signal for a cold-start user.
 */
export function diffuse(model: CosraModel, userId: string): Map<string, number> {
  const owned = model.selectionsOf(userId);
  const resources = new Map<string, number>();
  for (const item of model.items) {
    let total = 0;
    for (const source of owned) total += model.similarity(source, item);
    resources.set(item, total);
  }
  return resources;
}

/**
 * Eq. 4 — f^T_iα, the MEAN diffused resource across the users i trusts.
 * Empty when i trusts nobody, which is exactly how b_ij = 0 should behave.
 */
export function trustPool(
  model: CosraModel,
  userId: string,
  trust: readonly TrustEdge[],
): Map<string, number> {
  const trusted = [...new Set(trust.filter((e) => e.from === userId).map((e) => e.to))];
  const pool = new Map<string, number>();
  if (trusted.length === 0) return pool;

  for (const other of trusted) {
    const theirs = diffuse(model, other);
    for (const [item, value] of theirs) {
      pool.set(item, (pool.get(item) ?? 0) + value);
    }
  }
  // k_i — the target user's trust out-degree, NOT their item degree.
  for (const [item, value] of pool) pool.set(item, value / trusted.length);
  return pool;
}

export interface TecosraInput {
  selections: readonly Selection[];
  /** Directed trust edges. Empty for a plain CosRA run. */
  trust?: readonly TrustEdge[];
  userId: string;
  /** λ ∈ [0, 1]. 0 is plain CosRA. */
  lambda: number;
  /** Cap on the returned list (the papers report at L = 10). */
  limit?: number;
}

/**
 * Eq. 5 — rank items for one user by λ · f^T + f'.
 *
 * Items the user already selected are filtered out, per the paper. Ties break
 * on itemId so a run is reproducible; without that, Map order would leak into
 * the metrics.
 */
export function tecosra(input: TecosraInput): ScoredItem[] {
  const { selections, trust = [], userId, lambda, limit } = input;
  if (!Number.isFinite(lambda) || lambda < 0) {
    throw new Error(`lambda must be a finite number >= 0, got ${lambda}`);
  }

  const model = buildCosra(selections);
  const own = diffuse(model, userId);
  const pool = lambda === 0 ? new Map<string, number>() : trustPool(model, userId, trust);
  const owned = new Set(model.selectionsOf(userId));

  const ranked: ScoredItem[] = [];
  for (const item of model.items) {
    if (owned.has(item)) continue;
    ranked.push({
      itemId: item,
      score: (own.get(item) ?? 0) + lambda * (pool.get(item) ?? 0),
    });
  }

  ranked.sort((x, y) => y.score - x.score || x.itemId.localeCompare(y.itemId));
  return limit === undefined ? ranked : ranked.slice(0, limit);
}

/** Plain CosRA — TECosRA at λ = 0. The ablation control. */
export function cosra(
  selections: readonly Selection[],
  userId: string,
  limit?: number,
): ScoredItem[] {
  return tecosra({ selections, userId, lambda: 0, limit });
}
