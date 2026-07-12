/**
 * CLI snapshot of the founder metrics — run with: npm run metrics
 * Same data as GET /admin/metrics; see src/metrics.ts.
 */

import { pool } from "../src/db/pool";
import { getMetrics } from "../src/metrics";

getMetrics(14)
  .then((m) => {
    console.log(JSON.stringify(m, null, 2));
    return pool.end();
  })
  .catch((err) => {
    console.error("metrics failed:", err);
    process.exit(1);
  });
