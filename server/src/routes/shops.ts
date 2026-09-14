import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { validateParams } from "../middleware/validate";

export interface ShopRow {
  id: string;
  name: string;
  lat: number;
  lng: number;
  rating: string; // numeric comes back as string from pg
  rating_count: number;
  price: "$" | "$$" | "$$$";
  attrs: string[];
  hours: unknown;
  city: string;
  neighborhood: string;
}

const SHOP_COLUMNS =
  "id, name, lat, lng, rating, rating_count, price, attrs, hours, city, neighborhood";

export async function fetchAllShops(): Promise<ShopRow[]> {
  return query<ShopRow>(`SELECT ${SHOP_COLUMNS} FROM shops`);
}

export const shopsRouter = Router();

shopsRouter.get("/", async (_req, res) => {
  res.json({ shops: await fetchAllShops() });
});

/**
 * Browse every shop grouped by its designated neighborhood — independent of
 * location or ranking, so the full set is always viewable (public: works for
 * guests). Ordered city → neighborhood, and shops best-rated first within a
 * group.
 */
shopsRouter.get("/by-neighborhood", async (_req, res) => {
  const rows = await query<ShopRow>(
    `SELECT ${SHOP_COLUMNS} FROM shops ORDER BY city, neighborhood, rating DESC, rating_count DESC`,
  );
  const groups: { neighborhood: string; city: string; shops: ShopRow[] }[] = [];
  const byKey = new Map<string, (typeof groups)[number]>();
  for (const shop of rows) {
    const key = `${shop.city}//${shop.neighborhood}`;
    let group = byKey.get(key);
    if (!group) {
      group = { neighborhood: shop.neighborhood, city: shop.city, shops: [] };
      byKey.set(key, group);
      groups.push(group);
    }
    group.shops.push(shop);
  }
  res.json({ neighborhoods: groups });
});

shopsRouter.get(
  "/:id",
  validateParams(z.object({ id: z.string().uuid() })),
  async (req, res) => {
    const rows = await query<ShopRow>(
      `SELECT ${SHOP_COLUMNS} FROM shops WHERE id = $1`,
      [req.params.id],
    );
    const shop = rows[0];
    if (!shop) {
      res.status(404).json({ error: "not_found" });
      return;
    }
    res.json({ shop });
  },
);
