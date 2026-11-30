-- CreateEnum
CREATE TYPE "PreOrderEmailKind" AS ENUM ('placed', 'confirmed', 'cancelled');

-- CreateEnum
CREATE TYPE "PreOrderEmailStatus" AS ENUM ('sent', 'failed', 'skipped');

-- AlterTable
ALTER TABLE "business_settings" ADD COLUMN     "preOrderDailyLimit" INTEGER;

-- AlterTable
ALTER TABLE "pre_orders" ADD COLUMN     "emailAt" TIMESTAMPTZ(3),
ADD COLUMN     "emailKind" "PreOrderEmailKind",
ADD COLUMN     "emailStatus" "PreOrderEmailStatus";

-- CreateTable
CREATE TABLE "ingredient_prices" (
    "id" TEXT NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "key" VARCHAR(60) NOT NULL,
    "unit" VARCHAR(4) NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "position" INTEGER NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "ingredient_prices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "product_costings" (
    "productId" TEXT NOT NULL,
    "recipeId" TEXT NOT NULL,
    "yield" INTEGER NOT NULL,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "product_costings_pkey" PRIMARY KEY ("productId")
);

-- CreateTable
CREATE TABLE "costing_notes" (
    "id" TEXT NOT NULL,
    "title" VARCHAR(80) NOT NULL,
    "content" JSONB NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "costing_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ingredient_prices_key_key" ON "ingredient_prices"("key");

-- CreateIndex
CREATE INDEX "product_costings_recipeId_idx" ON "product_costings"("recipeId");

-- CreateIndex
CREATE INDEX "costing_notes_updatedAt_idx" ON "costing_notes"("updatedAt");

-- AddForeignKey
ALTER TABLE "product_costings" ADD CONSTRAINT "product_costings_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "product_costings" ADD CONSTRAINT "product_costings_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "recipes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

