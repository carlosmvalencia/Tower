-- CreateEnum
CREATE TYPE "DockType" AS ENUM ('DOCK_HIGH', 'PISO');

-- CreateEnum
CREATE TYPE "AppointmentPurpose" AS ENUM ('RECIBO', 'DESPACHO');

-- CreateEnum
CREATE TYPE "AppointmentStatus" AS ENUM ('PROGRAMADA', 'EN_MUELLE', 'COMPLETADA', 'NO_SHOW', 'CANCELADA');

-- CreateTable
CREATE TABLE "Dock" (
    "id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "name" TEXT NOT NULL,
    "type" "DockType" NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT true,
    "restriction" TEXT,
    "notes" TEXT,

    CONSTRAINT "Dock_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DockAppointment" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "dockId" TEXT NOT NULL,
    "purpose" "AppointmentPurpose" NOT NULL DEFAULT 'RECIBO',
    "status" "AppointmentStatus" NOT NULL DEFAULT 'PROGRAMADA',
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "partyName" TEXT NOT NULL,
    "customerId" TEXT,
    "vehiclePlate" TEXT,
    "driverName" TEXT,
    "contactPhone" TEXT,
    "expected" TEXT,
    "notes" TEXT,
    "arrivedAt" TIMESTAMP(3),
    "departedAt" TIMESTAMP(3),
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DockAppointment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Dock_number_key" ON "Dock"("number");

-- CreateIndex
CREATE UNIQUE INDEX "DockAppointment_code_key" ON "DockAppointment"("code");

-- CreateIndex
CREATE INDEX "DockAppointment_dockId_startAt_idx" ON "DockAppointment"("dockId", "startAt");

-- CreateIndex
CREATE INDEX "DockAppointment_startAt_idx" ON "DockAppointment"("startAt");

-- CreateIndex
CREATE INDEX "DockAppointment_status_idx" ON "DockAppointment"("status");

-- AddForeignKey
ALTER TABLE "DockAppointment" ADD CONSTRAINT "DockAppointment_dockId_fkey" FOREIGN KEY ("dockId") REFERENCES "Dock"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DockAppointment" ADD CONSTRAINT "DockAppointment_customerId_fkey" FOREIGN KEY ("customerId") REFERENCES "Customer"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Muelles de All-logistics: 1-3 dock high; 4 a piso (fuera de uso); 5 a piso (solo proveedores pequeños)
INSERT INTO "Dock" ("id", "number", "name", "type", "isEnabled", "restriction") VALUES
  ('dock_1', 1, 'Muelle 1', 'DOCK_HIGH', true, NULL),
  ('dock_2', 2, 'Muelle 2', 'DOCK_HIGH', true, NULL),
  ('dock_3', 3, 'Muelle 3', 'DOCK_HIGH', true, NULL),
  ('dock_4', 4, 'Muelle 4', 'PISO', false, 'Fuera de uso'),
  ('dock_5', 5, 'Muelle 5', 'PISO', true, 'Solo proveedores pequeños');
