-- CreateEnum
CREATE TYPE "PortugueseUsageRegion" AS ENUM ('BRAZIL', 'PORTUGAL');

-- AlterTable
ALTER TABLE "Lemma" ADD COLUMN "usageRegion" "PortugueseUsageRegion";

-- AlterTable
ALTER TABLE "Definition" ADD COLUMN "usageRegion" "PortugueseUsageRegion";

-- AlterTable
ALTER TABLE "Translation" ADD COLUMN "usageRegion" "PortugueseUsageRegion";
