-- AlterTable
ALTER TABLE "PRODUCTOS" ADD COLUMN     "category" TEXT NOT NULL DEFAULT 'joyeria';

-- Existing products: the store used to guess the category from the name; keep that result.
UPDATE "PRODUCTOS" SET "category" = CASE
  WHEN "nombre" ~* 'lente|gafa|blue block|fotocrom' THEN 'lentes'
  WHEN "nombre" ~* 'reloj|watch' THEN 'relojes'
  WHEN "nombre" ~* 'perfume|fragancia|eau de' THEN 'perfumes'
  WHEN "nombre" ~* 'billetera|cartera' THEN 'billeteras'
  WHEN "nombre" ~* 'camiseta|jersey' THEN 'camisetas'
  ELSE 'joyeria'
END;
