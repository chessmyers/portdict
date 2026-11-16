-- AlterTable
ALTER TABLE "Definition" ADD COLUMN "contractionParts" TEXT[] DEFAULT ARRAY[]::TEXT[];
