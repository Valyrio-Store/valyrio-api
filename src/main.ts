import { createApp } from "./app";
import { buildRouters } from "./container";
import { env } from "./config/env";
import { createDocsRouter } from "./docs";
import { prisma } from "./shared/infrastructure/prisma";

const app = createApp({
  routers: buildRouters(),
  corsOrigins: env.CORS_ORIGINS,
  extras: [{ path: "/api/docs", handler: createDocsRouter() }],
});

const server = app.listen(env.PORT, () => {
  console.log(`valyrio-api listening on port ${env.PORT} (${env.NODE_ENV})`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received, shutting down`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGTERM", () => void shutdown("SIGTERM"));
process.on("SIGINT", () => void shutdown("SIGINT"));
process.on("unhandledRejection", (reason) => console.error("Unhandled rejection:", reason));
