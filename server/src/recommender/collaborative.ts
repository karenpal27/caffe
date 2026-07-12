/**
 * Item-item collaborative filtering, v1: co-interaction similarity
 * ("users who saved X also saved Y") per AGENTS.md §6.3. With no data it
 * returns a neutral 0 — and α ≈ 0 anyway, so cold-start degrades gracefully.
 *
 * The interface (build a model, then score) is deliberately clean so this
 * can be swapped for matrix factorization later without touching callers.
 */

import type { InteractionRecord } from "./types";

export interface ItemSimilarityModel {
  /** sim(i, j) in [0, 1], cosine-normalized co-occurrence. */
  similarity(shopA: string, shopB: string): number;
}

export function buildItemSimilarity(
  interactions: InteractionRecord[],
): ItemSimilarityModel {
  // usersByShop: shopId → set of userIds who interacted with it.
  const usersByShop = new Map<string, Set<string>>();
  for (const { userId, shopId } of interactions) {
    let users = usersByShop.get(shopId);
    if (!users) {
      users = new Set<string>();
      usersByShop.set(shopId, users);
    }
    users.add(userId);
  }

  return {
    similarity(shopA: string, shopB: string): number {
      if (shopA === shopB) return 1;
      const a = usersByShop.get(shopA);
      const b = usersByShop.get(shopB);
      if (!a || !b || a.size === 0 || b.size === 0) return 0;
      let overlap = 0;
      const [small, large] = a.size <= b.size ? [a, b] : [b, a];
      for (const user of small) if (large.has(user)) overlap++;
      return overlap / Math.sqrt(a.size * b.size);
    },
  };
}

/**
 * collab(u, s): the strongest similarity between shop s and any shop the
 * user has already interacted with. 0 when the user has no history.
 */
export function collabScore(
  userShopIds: string[],
  shopId: string,
  model: ItemSimilarityModel,
): number {
  let best = 0;
  for (const owned of userShopIds) {
    if (owned === shopId) continue; // don't recommend a shop because of itself
    const sim = model.similarity(owned, shopId);
    if (sim > best) best = sim;
  }
  return best;
}
