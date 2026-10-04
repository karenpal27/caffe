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
}

const SHOP_COLUMNS = "id, name, lat, lng, rating, rating_count, price, attrs, hours";

export async function fetchAllShops(): Promise<ShopRow[]> {
  // Inactive shops (not in the catalog) stay in the table for history but are never shown.
  return query<ShopRow>(`SELECT ${SHOP_COLUMNS} FROM shops WHERE active`);
}

export const shopsRouter = Router();

shopsRouter.get("/", async (_req, res) => {
  res.json({ shops: await fetchAllShops() });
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
