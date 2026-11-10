-- CreateEnum
CREATE TYPE "PortugueseUsageRegion" AS ENUM ('BRAZIL', 'PORTUGAL');

-- AlterTable
ALTER TABLE "ConjugationForm" ADD COLUMN "usageRegion" "PortugueseUsageRegion";
