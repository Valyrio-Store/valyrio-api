import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import zoneData from "./data/shipping-zones.json";
import cargoRoutes from "./data/cargo-routes.json";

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
 * Cargo Trans price routes: tiers by weight, and the destinations priced by each route.
 * Like the zones, rows are only added, never updated, so edits made in the admin survive a deploy.
 */
/** Managua is served by the store's own couriers, so these Cargo Trans destinations are hidden. */
const MANAGUA_CARGO_DESTINATIONS = ["Ciudad Doral", "Ciudad Sandino", "El Crucero", "Los Brasiles", "Managua Municipio", "Masachapa", "Mateare", "Montelimar", "Nejapa", "Pochomil", "San Rafael del Sur", "Ticuantepe", "Tipitapa", "Villa El Carmen"];

async function hideManaguaFromCargo(): Promise<void> {
  await prisma.shippingZone.updateMany({
    where: { carrier: "cargo_trans", name: { in: MANAGUA_CARGO_DESTINATIONS } },
    data: { active: false },
  });
}

async function seedCargoRoutes(): Promise<void> {
  let zonesAdded = 0;
  let sortOrder = (await prisma.shippingZone.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? -1;
  for (const route of cargoRoutes) {
    const record = await prisma.cargoRoute.upsert({
      where: { code: route.code },
      update: {},
      create: { code: route.code, name: route.name, extraKgNio: route.extraKgNio, sortOrder: route.sortOrder },
    });
    await prisma.cargoRateTier.createMany({
      data: route.tiers.map((tier) => ({ routeId: record.id, maxKg: tier.maxKg, priceNio: tier.priceNio })),
      skipDuplicates: true,
    });
    const group = `Cargotrans · ${route.name}`;
    const rows = route.zones.map((name) => ({
      group,
      name,
      carrier: "cargo_trans",
      priceNio: null,
      routeId: record.id,
      sortOrder: ++sortOrder,
    }));
    const { count } = await prisma.shippingZone.createMany({ data: rows, skipDuplicates: true });
    zonesAdded += count;
  }
  console.log(`Cargo Trans: ${zonesAdded} destinations added`);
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
  .then(seedCargoRoutes)
  .then(hideManaguaFromCargo)
  .then(seedFirstAdmin)
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
