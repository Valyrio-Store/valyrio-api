import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Role ids are fixed: the API and the web app rely on 1 = admin, 2 = customer.
const roles = [
  { id: 1, description: "Administrador" },
  { id: 2, description: "Cliente" },
];

async function main(): Promise<void> {
  for (const role of roles) {
    await prisma.role.upsert({ where: { id: role.id }, update: {}, create: role });
  }
  console.log("Roles seeded");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
