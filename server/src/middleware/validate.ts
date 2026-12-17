import type { RequestHandler, Response } from "express";
import type { ZodType } from "zod";

export interface RequestSchemas {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
}

/**
 * Validates params, query and body with the given strict Zod schemas. In
 * Express 5 `req.query` is read-only, so the parsed (and coerced) values are
 * stored on res.locals and read by controllers via `validatedBody` etc.
 * A failure throws ZodError, which the central handler turns into
 * VALIDATION_ERROR with per-field details.
 */
export function validate(schemas: RequestSchemas): RequestHandler {
  return (req, res, next) => {
    if (schemas.params) res.locals.params = schemas.params.parse(req.params);
    if (schemas.query) res.locals.query = schemas.query.parse(req.query);
    if (schemas.body) res.locals.body = schemas.body.parse(req.body);
    next();
  };
}

export function validatedBody<T>(res: Response): T {
  return res.locals.body as T;
}

export function validatedQuery<T>(res: Response): T {
  return res.locals.query as T;
}

export function validatedParams<T>(res: Response): T {
  return res.locals.params as T;
}
