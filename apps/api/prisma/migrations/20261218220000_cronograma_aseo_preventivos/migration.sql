-- CreateEnum
CREATE TYPE "RoutineKind" AS ENUM ('ASEO', 'PREVENTIVO');

-- CreateEnum
CREATE TYPE "RoutineFrequency" AS ENUM ('DIARIA', 'SEMANAL', 'MENSUAL');

-- CreateEnum
CREATE TYPE "RoutineTaskStatus" AS ENUM ('PENDIENTE', 'HECHA', 'NO_REALIZADA');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "AssetCategory" ADD VALUE 'PUERTA_MUELLE';
ALTER TYPE "AssetCategory" ADD VALUE 'ESTANTERIA';

-- AlterTable
ALTER TABLE "Photo" ADD COLUMN     "routineTaskId" TEXT;

-- CreateTable
CREATE TABLE "RoutinePlan" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "kind" "RoutineKind" NOT NULL,
    "name" TEXT NOT NULL,
    "area" TEXT NOT NULL,
    "assetId" TEXT,
    "instructions" TEXT,
    "frequency" "RoutineFrequency" NOT NULL,
    "every" INTEGER NOT NULL DEFAULT 1,
    "weekdays" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "startDate" DATE NOT NULL,
    "responsibleId" TEXT NOT NULL,
    "team" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "generatedUntil" DATE,
    "createdById" TEXT,
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoutinePlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RoutineTask" (
    "id" TEXT NOT NULL,
    "planId" TEXT NOT NULL,
    "dueDate" DATE NOT NULL,
    "status" "RoutineTaskStatus" NOT NULL DEFAULT 'PENDIENTE',
    "responsibleId" TEXT NOT NULL,
    "team" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "doneAt" TIMESTAMP(3),
    "doneById" TEXT,
    "doneBy" TEXT,
    "notes" TEXT,
    "providerName" TEXT,
    "cost" DECIMAL(12,2),
    "skippedAt" TIMESTAMP(3),
    "skippedBy" TEXT,
    "skipReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RoutineTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "RoutinePlan_code_key" ON "RoutinePlan"("code");

-- CreateIndex
CREATE INDEX "RoutinePlan_isActive_idx" ON "RoutinePlan"("isActive");

-- CreateIndex
CREATE INDEX "RoutineTask_dueDate_status_idx" ON "RoutineTask"("dueDate", "status");

-- CreateIndex
CREATE INDEX "RoutineTask_responsibleId_status_idx" ON "RoutineTask"("responsibleId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "RoutineTask_planId_dueDate_key" ON "RoutineTask"("planId", "dueDate");

-- CreateIndex
CREATE INDEX "Photo_routineTaskId_idx" ON "Photo"("routineTaskId");

-- AddForeignKey
ALTER TABLE "Photo" ADD CONSTRAINT "Photo_routineTaskId_fkey" FOREIGN KEY ("routineTaskId") REFERENCES "RoutineTask"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutinePlan" ADD CONSTRAINT "RoutinePlan_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutinePlan" ADD CONSTRAINT "RoutinePlan_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineTask" ADD CONSTRAINT "RoutineTask_planId_fkey" FOREIGN KEY ("planId") REFERENCES "RoutinePlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RoutineTask" ADD CONSTRAINT "RoutineTask_responsibleId_fkey" FOREIGN KEY ("responsibleId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

