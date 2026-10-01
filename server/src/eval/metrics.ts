/**
 * Offline ranking metrics for the evaluation harness. Pure functions: a ranked
 * list of shop ids in, a number in [0, 1] out (distance is the one exception,
 * in miles). Relevance is binary: a shop is either in the user's relevant set
 * (held-out or known-liked shops) or it is not.
 *
 * Conventions, fixed here so every reported number means the same thing:
 * - `ranked` is best-first and already excludes shops the user has seen in training.
 * - Cut-off k counts list positions, not relevant items. If the list is shorter
 *   than k, missing positions count as misses (precision divides by k, not length).
 * - A user with an empty relevant set is skipped by the caller, never scored 0.
 */

function topK(ranked: readonly string[], k: number): string[] {
  if (!Number.isInteger(k) || k <= 0) throw new Error(`k must be a positive integer, got ${k}`);
  return ranked.slice(0, k);
}

/** Share of the top-k positions that are relevant. "Of 10 suggestions, how many were right?" */
export function precisionAtK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
  return topK(ranked, k).filter((id) => relevant.has(id)).length / k;
}

/** Share of the relevant shops that made the top k. "Of the places they like, how many did we find?" */
export function recallAtK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
  if (relevant.size === 0) return 0;
  return topK(ranked, k).filter((id) => relevant.has(id)).length / relevant.size;
}

/** 1 if any relevant shop is in the top k, else 0. With one held-out shop this equals recall@k. */
export function hitRateAtK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
  return topK(ranked, k).some((id) => relevant.has(id)) ? 1 : 0;
}

/**
 * NDCG@k with binary gains: DCG = Σ_{i<k, rel} 1/log2(i+2), normalized by the DCG
 * of a perfect list (all relevant shops first). Rewards putting the right shop
 * near the TOP, not just anywhere in the list — position 1 counts 1.0, position
 * 2 counts 0.63, position 10 counts 0.29.
 */
export function ndcgAtK(ranked: readonly string[], relevant: ReadonlySet<string>, k: number): number {
  if (relevant.size === 0) return 0;
  let dcg = 0;
  topK(ranked, k).forEach((id, i) => {
    if (relevant.has(id)) dcg += 1 / Math.log2(i + 2);
  });
  let ideal = 0;
  for (let i = 0; i < Math.min(k, relevant.size); i++) ideal += 1 / Math.log2(i + 2);
  return dcg / ideal;
}

/** Share of the catalog that appears in at least one user's top k. Low = the same few shops for everyone. */
export function catalogCoverage(lists: readonly (readonly string[])[], catalogSize: number, k: number): number {
  if (catalogSize <= 0) return 0;
  const shown = new Set<string>();
  for (const list of lists) for (const id of topK(list, k)) shown.add(id);
  return shown.size / catalogSize;
}

/**
 * Intra-list diversity: mean pairwise (1 − Jaccard similarity) of the shops'
 * attribute tags within one top-k list. 0 = every suggestion is the same kind of
 * shop, 1 = no two suggestions share a tag. Lists with fewer than 2 shops score 0.
 */
export function intraListDiversity(
  ranked: readonly string[],
  attrsById: ReadonlyMap<string, readonly string[]>,
  k: number,
): number {
  const ids = topK(ranked, k);
  let pairs = 0;
  let total = 0;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = new Set(attrsById.get(ids[i] ?? "") ?? []);
      const b = new Set(attrsById.get(ids[j] ?? "") ?? []);
      const union = new Set([...a, ...b]).size;
      const inter = [...a].filter((x) => b.has(x)).length;
      total += union === 0 ? 0 : 1 - inter / union;
      pairs++;
    }
  }
  return pairs === 0 ? 0 : total / pairs;
}

/** Mean of a list; 0 for an empty list (callers report n alongside, so 0 is never ambiguous). */
export function mean(xs: readonly number[]): number {
  return xs.length === 0 ? 0 : xs.reduce((s, x) => s + x, 0) / xs.length;
}
