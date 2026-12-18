-- CreateEnum
CREATE TYPE "ForkliftTaskType" AS ENUM ('MOVER_POSICION', 'BAJAR_A_PISO', 'SUBIR_A_POSICION');

-- CreateEnum
CREATE TYPE "ForkliftTaskStatus" AS ENUM ('PENDIENTE', 'EN_CURSO', 'TERMINADA', 'CANCELADA');


-- CreateTable
CREATE TABLE "ForkliftTask" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "ForkliftTaskType" NOT NULL,
    "status" "ForkliftTaskStatus" NOT NULL DEFAULT 'PENDIENTE',
    "urgent" BOOLEAN NOT NULL DEFAULT false,
    "environment" "Environment" NOT NULL,
    "fromLocation" TEXT NOT NULL,
    "toLocation" TEXT NOT NULL,
    "pallets" INTEGER NOT NULL DEFAULT 1,
    "palletCode" TEXT,
    "customerId" TEXT,
    "description" TEXT,
    "notes" TEXT,
    "assignedToId" TEXT NOT NULL,
    "assetId" TEXT,
    "createdById" TEXT,
    "createdBy" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "finishNote" TEXT,
    "cancelledAt" TIMESTAMP(3),
    "cancelledBy" TEXT,
    "cancelReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ForkliftTask_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ForkliftTask_code_key" ON "ForkliftTask"("code");

-- CreateIndex
CREATE INDEX "ForkliftTask_status_idx" ON "ForkliftTask"("status");

-- CreateIndex
CREATE INDEX "ForkliftTask_assignedToId_status_idx" ON "ForkliftTask"("assignedToId", "status");

-- CreateIndex
CREATE INDEX "ForkliftTask_finishedAt_idx" ON "ForkliftTask"("finishedAt");

-- AddForeignKey
ALTER TABLE "ForkliftTask" ADD CONSTRAINT "ForkliftTask_assignedToId_fkey" FOREIGN KEY ("assignedToId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForkliftTask" ADD CONSTRAINT "ForkliftTask_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForkliftTask" ADD CONSTRAINT "ForkliftTask_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "Asset"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Los supervisores (asignan tareas) y quienes ya tenían todos los módulos reciben el nuevo.
UPDATE "User" SET "modules" = array_append("modules", 'FORKLIFT_TASKS')
WHERE "role" <> 'ADMIN'
  AND NOT ('FORKLIFT_TASKS' = ANY("modules"))
  AND ("role" = 'SUPERVISOR' OR cardinality("modules") >= 14);
