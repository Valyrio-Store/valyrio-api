-- AlterTable
ALTER TABLE "ORDENES" ADD COLUMN     "shippingCarrier" TEXT,
ADD COLUMN     "shippingNio" DECIMAL(12,2) NOT NULL DEFAULT 0,
ADD COLUMN     "shippingZoneId" INTEGER,
ADD COLUMN     "shippingZoneName" TEXT;

-- CreateTable
CREATE TABLE "ZONAS_ENVIO" (
    "id" SERIAL NOT NULL,
    "group" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "carrier" TEXT NOT NULL DEFAULT 'local',
    "priceNio" DECIMAL(10,2),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ZONAS_ENVIO_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ZONAS_ENVIO_group_name_key" ON "ZONAS_ENVIO"("group", "name");

-- AddForeignKey
ALTER TABLE "ORDENES" ADD CONSTRAINT "ORDENES_shippingZoneId_fkey" FOREIGN KEY ("shippingZoneId") REFERENCES "ZONAS_ENVIO"("id") ON DELETE SET NULL ON UPDATE CASCADE;
