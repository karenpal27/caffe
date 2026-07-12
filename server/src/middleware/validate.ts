import type { NextFunction, Request, Response } from "express";
import type { ZodType } from "zod";

/**
 * zod validation at the boundary (AGENTS.md §8). Parsed values REPLACE the
 * raw ones so handlers only ever see validated data.
 */
export function validateBody(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        error: "invalid_request",
        details: result.error.issues.map((i) => ({
          path: i.path.join("."),
          message: i.message,
        })),
      });
      return;
    }
    req.body = result.data;
    next();
  };
}

export function validateParams(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      res.status(400).json({ error: "invalid_request" });
      return;
    }
    Object.assign(req.params, result.data);
    next();
  };
}
