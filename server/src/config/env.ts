import path from "node:path";
import dotenv from "dotenv";
import { z } from "zod";

dotenv.config({ path: path.resolve(__dirname, "../../.env") });

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().url(),
  JWT_ACCESS_SECRET: z.string().min(32, "JWT_ACCESS_SECRET must be at least 32 chars"),
  JWT_REFRESH_SECRET: z.string().min(32, "JWT_REFRESH_SECRET must be at least 32 chars"),
  PORT: z.coerce.number().int().positive().default(3000),
  CORS_ORIGIN: z.string().min(1),
  // Server-side ONLY (AGENTS.md §8) — used by services/geo.ts, never sent to
  // the client. Placeholder default so the app boots without Places; while it's
  // the placeholder, geo.ts reports "not configured" and the /places routes 503.
  GOOGLE_PLACES_API_KEY: z.string().default("PLACEHOLDER_NOT_USED_YET"),
  // Founder dashboard access. When unset, all /admin routes return 503.
  ADMIN_TOKEN: z.string().min(32, "ADMIN_TOKEN must be at least 32 chars").optional(),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("❌ Invalid environment configuration:");
  for (const issue of parsed.error.issues) {
    console.error(`  ${issue.path.join(".")}: ${issue.message}`);
  }
  process.exit(1);
}

export const env = parsed.data;
