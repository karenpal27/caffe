import { Pool, type QueryResultRow } from "pg";
import { env } from "../config/env";

export const pool = new Pool({ connectionString: env.DATABASE_URL });

/**
 * The only sanctioned way to run SQL. Parameterized queries only —
 * never interpolate values into `text` (AGENTS.md §2, §8).
 */
export async function query<T extends QueryResultRow>(
  text: string,
  params: readonly unknown[] = [],
): Promise<T[]> {
  const result = await pool.query<T>(text, params as unknown[]);
  return result.rows;
}
