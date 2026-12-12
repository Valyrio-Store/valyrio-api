import { PrismaClient } from "@prisma/client";

/** Single Prisma client shared by every repository. */
export const prisma = new PrismaClient();
