-- CreateEnum
CREATE TYPE "SystemModule" AS ENUM ('DASHBOARD', 'APPOINTMENTS', 'RECEIPTS', 'DISPATCHES', 'CROSSDOCK', 'RETURNS', 'STORAGE', 'MAINTENANCE', 'INVENTORY', 'ADJUSTMENTS', 'CUSTOMERS', 'PRODUCTS', 'IMPORT', 'SETTINGS');

-- CreateEnum
CREATE TYPE "ExpectedReturnStatus" AS ENUM ('PENDIENTE', 'RECIBIDA', 'DESCARTADA', 'CANCELADA');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ReturnReason" ADD VALUE 'FUERA_HORARIO';
ALTER TYPE "ReturnReason" ADD VALUE 'DOCUMENTOS';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "modules" "SystemModule"[] DEFAULT ARRAY[]::"SystemModule"[],
ADD COLUMN     "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "passwordResetRequestedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExpectedReturn" (
    "id" TEXT NOT NULL,
    "ref" TEXT NOT NULL,
    "sandorLineId" TEXT NOT NULL,
    "lineState" TEXT NOT NULL,
    "lineVersion" TIMESTAMP(3) NOT NULL,
    "status" "ExpectedReturnStatus" NOT NULL DEFAULT 'PENDIENTE',
    "guide" TEXT NOT NULL,
    "partial" BOOLEAN NOT NULL,
    "customerId" TEXT,
    "sandorCustomerId" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "pointName" TEXT NOT NULL,
    "environment" "Environment",
    "guideUnits" INTEGER NOT NULL,
    "reason" "ReturnReason" NOT NULL,
    "reasonText" TEXT NOT NULL,
    "vehiclePlate" TEXT,
    "driverName" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "sourcePhotoKey" TEXT,
    "photoKey" TEXT,
    "returnId" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedBy" TEXT,
    "closeNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExpectedReturn_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SandorCustomerLink" (
    "sandorCustomerId" TEXT NOT NULL,
    "customerId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SandorCustomerLink_pkey" PRIMARY KEY ("sandorCustomerId")
);

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_idx" ON "PasswordResetToken"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "ExpectedReturn_ref_key" ON "ExpectedReturn"("ref");

-- CreateIndex
CREATE UNIQUE INDEX "ExpectedReturn_returnId_key" ON "ExpectedReturn"("returnId");

-- CreateIndex
CREATE INDEX "ExpectedReturn_sandorLineId_idx" ON "ExpectedReturn"("sandorLineId");

-- CreateIndex
CREATE INDEX "ExpectedReturn_status_idx" ON "ExpectedReturn"("status");

-- CreateIndex
CREATE INDEX "ExpectedReturn_customerId_idx" ON "ExpectedReturn"("customerId");

-- CreateIndex
CREATE INDEX "SandorCustomerLink_customerId_idx" ON "SandorCustomerLink"("customerId");

-- AddForeignKey
ALTER TABLE "PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpectedReturn" ADD CONSTRAINT "ExpectedReturn_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExpectedReturn" ADD CONSTRAINT "ExpectedReturn_returnId_fkey" FOREIGN KEY ("returnId") REFERENCES "ReturnRecord"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SandorCustomerLink" ADD CONSTRAINT "SandorCustomerLink_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Los usuarios que ya existen conservan el acceso que tenían: todos los módulos.
UPDATE "User" SET "modules" = enum_range(NULL::"SystemModule") WHERE "role" <> 'ADMIN';
