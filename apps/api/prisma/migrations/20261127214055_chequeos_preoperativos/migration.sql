-- CreateEnum
CREATE TYPE "CheckItemResult" AS ENUM ('OK', 'FAIL', 'NA');

-- CreateEnum
CREATE TYPE "CheckStatus" AS ENUM ('APTO', 'NO_APTO');

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN     "preOpCheckId" TEXT;

-- CreateTable
CREATE TABLE "PreOpCheck" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "assetId" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "CheckStatus" NOT NULL,
    "horometer" DECIMAL(10,1),
    "batteryPct" INTEGER,
    "errorCodes" TEXT,
    "notes" TEXT,
    "operatorName" TEXT NOT NULL,
    "createdById" TEXT,
    "maintenanceId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PreOpCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PreOpCheckItem" (
    "id" TEXT NOT NULL,
    "checkId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "result" "CheckItemResult" NOT NULL,
    "observation" TEXT,
    "order" INTEGER NOT NULL,

    CONSTRAINT "PreOpCheckItem_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PreOpCheck_code_key" ON "PreOpCheck"("code");

-- CreateIndex
CREATE INDEX "PreOpCheck_assetId_checkedAt_idx" ON "PreOpCheck"("assetId", "checkedAt");

-- CreateIndex
CREATE INDEX "PreOpCheck_status_idx" ON "PreOpCheck"("status");

-- CreateIndex
CREATE INDEX "PreOpCheckItem_checkId_idx" ON "PreOpCheckItem"("checkId");

-- CreateIndex
CREATE INDEX "Photo_preOpCheckId_idx" ON "Photo"("preOpCheckId");

-- AddForeignKey
ALTER TABLE "PreOpCheck" ADD CONSTRAINT "PreOpCheck_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PreOpCheckItem" ADD CONSTRAINT "PreOpCheckItem_checkId_fkey" FOREIGN KEY ("checkId") REFERENCES "PreOpCheck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_preOpCheckId_fkey" FOREIGN KEY ("preOpCheckId") REFERENCES "PreOpCheck"("id") ON DELETE CASCADE ON UPDATE CASCADE;

