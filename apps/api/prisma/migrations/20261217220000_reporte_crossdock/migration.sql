-- CreateTable
CREATE TABLE "CrossDockDocument" (
    "id" TEXT NOT NULL,
    "crossDockReceiptId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CrossDockDocument_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CrossDockDocument_crossDockReceiptId_idx" ON "CrossDockDocument"("crossDockReceiptId");

-- AddForeignKey
ALTER TABLE "CrossDockDocument" ADD CONSTRAINT "CrossDockDocument_crossDockReceiptId_fkey" FOREIGN KEY ("crossDockReceiptId") REFERENCES "CrossDockReceipt"("id") ON DELETE CASCADE ON UPDATE CASCADE;

