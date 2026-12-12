import cors from "cors";
import express, { Express, RequestHandler, Router } from "express";
import helmet from "helmet";
import { errorHandler, notFoundHandler } from "./shared/http/middlewares/error-handler";

export const API_PREFIX = "/api/v1";

export interface AppOptions {
  routers: Router[];
  corsOrigins: string[];
  /** Extra handlers mounted before the API (e.g. the API docs). */
  extras?: { path: string; handler: RequestHandler | Router }[];
}

export function createApp({ routers, corsOrigins, extras = [] }: AppOptions): Express {
  const app = express();

  app.disable("x-powered-by");
  app.set("trust proxy", 1);
  app.use(helmet({ contentSecurityPolicy: false }));
  app.use(cors({ origin: corsOrigins, credentials: true }));
  app.use(express.json({ limit: "1mb" }));

  app.get("/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  for (const extra of extras) app.use(extra.path, extra.handler);

  app.use(API_PREFIX, ...routers);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
