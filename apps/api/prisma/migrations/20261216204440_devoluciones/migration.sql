-- CreateEnum
CREATE TYPE "ReturnType" AS ENUM ('TOTAL', 'PARCIAL', 'POSTERIOR', 'OTRO');

-- CreateEnum
CREATE TYPE "ReturnReason" AS ENUM ('AVERIA', 'SOBRANTE', 'NO_PEDIDO', 'ERROR_DESPACHO', 'TEMPERATURA', 'VENCIMIENTO', 'CALIDAD', 'OTRO');

-- CreateEnum
CREATE TYPE "ReturnStatus" AS ENUM ('EN_BODEGA', 'DESTRUCCION_AUTORIZADA', 'DESTRUIDA', 'DEVUELTA_CLIENTE', 'REINTEGRADA', 'ANULADA');

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN     "returnId" TEXT;

-- CreateTable
CREATE TABLE "ReturnRecord" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "siteId" TEXT,
    "type" "ReturnType" NOT NULL,
    "reason" "ReturnReason" NOT NULL,
    "status" "ReturnStatus" NOT NULL DEFAULT 'EN_BODEGA',
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "environment" "Environment" NOT NULL,
    "product" TEXT NOT NULL,
    "lotCode" TEXT,
    "documentRef" TEXT,
    "boxes" INTEGER NOT NULL DEFAULT 0,
    "units" INTEGER NOT NULL DEFAULT 0,
    "productTempC" DECIMAL(5,1),
    "vehicleTempC" DECIMAL(5,1),
    "deliveredBy" TEXT NOT NULL,
    "receivedBy" TEXT NOT NULL,
    "vehiclePlate" TEXT,
    "notes" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ReturnRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReturnEvent" (
    "id" TEXT NOT NULL,
    "returnId" TEXT NOT NULL,
    "fromStatus" "ReturnStatus",
    "toStatus" "ReturnStatus" NOT NULL,
    "personName" TEXT,
    "reference" TEXT,
    "note" TEXT,
    "byName" TEXT NOT NULL,
    "byId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReturnEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReturnRecord_code_key" ON "ReturnRecord"("code");

-- CreateIndex
CREATE INDEX "ReturnRecord_customerId_idx" ON "ReturnRecord"("customerId");

-- CreateIndex
CREATE INDEX "ReturnRecord_status_idx" ON "ReturnRecord"("status");

-- CreateIndex
CREATE INDEX "ReturnRecord_receivedAt_idx" ON "ReturnRecord"("receivedAt");

-- CreateIndex
CREATE INDEX "ReturnEvent_returnId_createdAt_idx" ON "ReturnEvent"("returnId", "createdAt");

-- CreateIndex
CREATE INDEX "Photo_returnId_idx" ON "Photo"("returnId");

-- AddForeignKey
ALTER TABLE "ReturnRecord" ADD CONSTRAINT "ReturnRecord_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReturnRecord" ADD CONSTRAINT "ReturnRecord_siteId_fkey" FOREIGN KEY ("siteId") REFERENCES "CustomerSite"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ReturnEvent" ADD CONSTRAINT "ReturnEvent_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "ReturnRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "ReturnRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

