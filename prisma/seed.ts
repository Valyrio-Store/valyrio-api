import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import zoneData from "./data/shipping-zones.json";

const prisma = new PrismaClient();

// Role ids are fixed: the API and the web app rely on 1 = admin, 2 = customer, 3 = courier.
const roles = [
  { id: 1, description: "Administrador" },
  { id: 2, description: "Cliente" },
  { id: 3, description: "Motorizado" },
];

async function seedRoles(): Promise<void> {
  for (const role of roles) {
    await prisma.role.upsert({ where: { id: role.id }, update: {}, create: role });
  }
  console.log("Roles seeded");
}

/**
 * Delivery zones and prices from the store's price list. Existing zones are never
 * touched, so prices an admin edited survive every deploy (the seed runs on each start).
 */
async function seedShippingZones(): Promise<void> {
  let sortOrder = 0;
  const rows = zoneData.flatMap((group) =>
    group.zones.map((zone) => ({
      group: group.group,
      name: zone.name,
      carrier: group.carrier,
      priceNio: zone.priceNio,
      sortOrder: sortOrder++,
    })),
  );
  const { count } = await prisma.shippingZone.createMany({ data: rows, skipDuplicates: true });
  console.log(`Shipping zones: ${count} added, ${rows.length - count} already there`);
}

/**
 * Creates the first admin from SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD, so a
 * fresh database does not need a hand-written INSERT. Later admins are created
 * from the API (POST /users). Nothing happens when the variables are not set,
 * and an existing account is never changed.
 */
async function seedFirstAdmin(): Promise<void> {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) return;
  if (password.length < 8) throw new Error("SEED_ADMIN_PASSWORD must be at least 8 characters");

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    console.log(`Admin ${email} already exists, left untouched`);
    return;
  }

  await prisma.user.create({
    data: {
      email,
      passwordHash: await bcrypt.hash(password, 10),
      roleId: 1,
      profile: { create: { firstName: "Admin", lastName: "Valyrio", address: "" } },
    },
  });
  console.log(`Admin ${email} created`);
}

seedRoles()
  .then(seedShippingZones)
  .then(seedFirstAdmin)
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
