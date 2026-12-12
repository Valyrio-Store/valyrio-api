import { readFileSync } from "node:fs";
import path from "node:path";
import { Router } from "express";
import swaggerUi from "swagger-ui-express";
import { parse } from "yaml";

/** Serves the OpenAPI document (`/openapi.json`) and Swagger UI (`/`). */
export function createDocsRouter(specPath = path.join(process.cwd(), "docs/openapi.yaml")): Router {
  const spec = parse(readFileSync(specPath, "utf8"));
  const router = Router();
  router.get("/openapi.json", (_req, res) => {
    res.json(spec);
  });
  router.use("/", swaggerUi.serve, swaggerUi.setup(spec));
  return router;
}
