-- Drop tables that no code reads or writes (product subtypes and the unused
-- inventory ledger; stock lives in "TALLA").
-- DropForeignKey
ALTER TABLE "INVENTARIO" DROP CONSTRAINT "INVENTARIO_producto_fk_fkey";

-- DropForeignKey
ALTER TABLE "PRO_SERIGRAFIADO" DROP CONSTRAINT "PRO_SERIGRAFIADO_material_fk_fkey";

-- DropForeignKey
ALTER TABLE "PRO_SERIGRAFIADO" DROP CONSTRAINT "PRO_SERIGRAFIADO_producto_fk_fkey";

-- DropForeignKey
ALTER TABLE "PRO_POSTERS" DROP CONSTRAINT "PRO_POSTERS_producto_fk_fkey";

-- DropForeignKey
ALTER TABLE "PRO_IMPRESION" DROP CONSTRAINT "PRO_IMPRESION_producto_fk_fkey";

-- AlterTable
ALTER TABLE "PRODUCTOS" ALTER COLUMN "estado" SET DEFAULT 'Disponible';

-- DropTable
DROP TABLE "INVENTARIO";

-- DropTable
DROP TABLE "MATERIAL";

-- DropTable
DROP TABLE "PRO_SERIGRAFIADO";

-- DropTable
DROP TABLE "PRO_POSTERS";

-- DropTable
DROP TABLE "PRO_IMPRESION";


-- Normalize product status values ("disponible" was the old default).
UPDATE "PRODUCTOS" SET "estado" = 'Disponible' WHERE lower("estado") = 'disponible';
UPDATE "PRODUCTOS" SET "estado" = 'Agotado' WHERE lower("estado") = 'agotado';
