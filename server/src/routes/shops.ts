import { Router } from "express";
import { z } from "zod";
import { query } from "../db/pool";
import { requireAuth } from "../middleware/auth";
import { photoLimiter } from "../middleware/rateLimit";
import { validateParams } from "../middleware/validate";
import { getPlacePhoto } from "../services/geo";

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

/**
 * A live Google photo for the shop (AGENTS.md §8 amendment). Nothing is
 * stored: Google returns a short-lived image URL plus the photographer
 * credit, which the app must show with the photo. 404 = no photo (no key,
 * no Google photo, or Google errored) and the app shows its fallback tile.
 * Signed-in users only, rate-limited, since each call is billed.
 */
shopsRouter.get(
  "/:id/photo",
  photoLimiter,
  requireAuth,
  validateParams(z.object({ id: z.string().uuid() })),
  async (req, res) => {
    const [row] = await query<{ place_id: string | null }>(
      "SELECT place_id FROM shops WHERE id = $1",
      [req.params.id],
    );
    let photo = null;
    if (row?.place_id) {
      try {
        photo = await getPlacePhoto(row.place_id);
      } catch (err) {
        console.warn("Places photo error:", err instanceof Error ? err.name : "unknown");
      }
    }
    res.set("Cache-Control", "no-store");
    if (!photo) {
      res.status(404).json({ error: "no_photo" });
      return;
    }
    res.json(photo);
  },
);
