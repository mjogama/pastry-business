-- CreateTable
CREATE TABLE "costing_settings" (
    "id" TEXT NOT NULL DEFAULT 'singleton',
    "sheetId" VARCHAR(100),
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "costing_settings_pkey" PRIMARY KEY ("id")
);
