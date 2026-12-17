import express from "express";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { httpLogger } from "./lib/logger";
import { cors } from "./middleware/cors";
import { originCheck } from "./middleware/originCheck";
import { notFoundHandler, errorHandler } from "./middleware/errorHandler";
import { healthRouter } from "./modules/health/health.routes";
import { apiV1Router } from "./routes";
import { openApiDocument } from "./docs/openapi";
import { httpsOnly } from "./middleware/httpsOnly";

export function buildApp() {
  const app = express();

  // Behind proxies (Vercel + Render), trust the configured number of hops so
  // req.ip and rate limiting see the real client address.
  app.set("trust proxy", env.TRUST_PROXY);
  app.disable("x-powered-by");

  // Security headers. The API serves JSON and Swagger UI only.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        baseUri: ["'self'"],
        connectSrc: ["'self'"],
        fontSrc: ["'self'", "data:"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        imgSrc: ["'self'", "data:"],
        objectSrc: ["'none'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        upgradeInsecureRequests: env.isProduction ? [] : null,
      },
    },
    frameguard: { action: "deny" },
    hsts: env.isProduction ? { maxAge: 31_536_000, includeSubDomains: true, preload: true } : false,
    noSniff: true,
  }));
  app.use(httpsOnly);
  app.use(cors);
  app.use(cookieParser());
  // Request bodies are small JSON documents; cap them hard.
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb", parameterLimit: 1000 }));

  app.use(httpLogger);

  // CSRF defence on state-changing requests.
  app.use(originCheck);

  // Health and readiness live outside /api/v1 and skip auth.
  app.use("/api", healthRouter);

  // Interactive API documentation.
  app.use("/api/docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));
  app.get("/api/openapi.json", (_req, res) => {
    res.json(openApiDocument);
  });

  app.use("/api/v1", apiV1Router);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
