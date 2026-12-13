import express from "express";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createApp } from "../src/app";
import { ProductController } from "../src/modules/products/presentation/product.controller";
import { createProductRoutes } from "../src/modules/products/presentation/product.routes";
import { UnauthorizedError } from "../src/shared/domain/errors";
import { asyncHandler } from "../src/shared/http/async-handler";
import { createAuthenticate, createOptionalAuthenticate } from "../src/shared/http/middlewares/authenticate";
import { validate } from "../src/shared/http/middlewares/validate";
import { ProductService } from "../src/modules/products/application/product.service";

const authenticate = createAuthenticate(async (token) => {
  if (token === "admin") return { id: 1, roleId: 1 };
  if (token === "customer") return { id: 2, roleId: 2 };
  throw new UnauthorizedError("Invalid or expired token");
});

const optionalAuthenticate = createOptionalAuthenticate(async (token) => {
  if (token === "admin") return { id: 1, roleId: 1 };
  throw new UnauthorizedError("Invalid or expired token");
});

const products = {
  list: async () => [{ id: 1, name: "Ring" }],
  getById: async () => ({ id: 1, name: "Ring" }),
  archive: async () => undefined,
} as unknown as ProductService;

const echo = express.Router();
echo.post(
  "/echo",
  validate({ body: z.object({ quantity: z.coerce.number().int().min(1) }) }),
  asyncHandler(async (req, res) => {
    res.json({ data: req.body });
  }),
);
echo.get(
  "/boom",
  asyncHandler(async () => {
    throw new Error("secret internal detail");
  }),
);

const app = createApp({
  routers: [createProductRoutes(new ProductController(products), authenticate, optionalAuthenticate), echo],
  corsOrigins: ["http://localhost:5173"],
});

describe("HTTP layer", () => {
  it("answers the health check outside the versioned API", async () => {
    await request(app).get("/health").expect(200, { status: "ok" });
  });

  it("lets anyone read the catalog", async () => {
    const res = await request(app).get("/api/v1/products").expect(200);
    expect(res.body).toEqual({ data: [{ id: 1, name: "Ring" }] });
  });

  it("requires a token for admin routes", async () => {
    const res = await request(app).delete("/api/v1/products/1").expect(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
    await request(app).delete("/api/v1/products/1").set("Authorization", "Bearer nope").expect(401);
  });

  it("forbids customers from admin routes and allows admins", async () => {
    const forbidden = await request(app).delete("/api/v1/products/1").set("Authorization", "Bearer customer").expect(403);
    expect(forbidden.body.error.code).toBe("FORBIDDEN");
    await request(app).delete("/api/v1/products/1").set("Authorization", "Bearer admin").expect(204);
  });

  it("validates path params and reports each invalid field", async () => {
    const res = await request(app).get("/api/v1/products/abc").expect(400);
    expect(res.body.error).toMatchObject({ code: "VALIDATION_ERROR", details: [{ field: "params.id" }] });
  });

  it("coerces and validates bodies", async () => {
    await request(app).post("/api/v1/echo").send({ quantity: "3" }).expect(200, { data: { quantity: 3 } });
    const res = await request(app).post("/api/v1/echo").send({ quantity: 0 }).expect(400);
    expect(res.body.error.details[0].field).toBe("body.quantity");
  });

  it("rejects malformed JSON", async () => {
    const res = await request(app).post("/api/v1/echo").set("Content-Type", "application/json").send("{oops").expect(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("never leaks internal error details", async () => {
    const res = await request(app).get("/api/v1/boom").expect(500);
    expect(res.body).toEqual({ error: { code: "INTERNAL_ERROR", message: "Internal server error" } });
  });

  it("answers unknown routes with a 404 in the same error format", async () => {
    const res = await request(app).get("/api/v1/nothing").expect(404);
    expect(res.body.error.code).toBe("NOT_FOUND");
  });

  it("does not expose the framework", async () => {
    const res = await request(app).get("/health");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

