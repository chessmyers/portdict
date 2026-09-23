-- CreateEnum
CREATE TYPE "UsageLabel" AS ENUM ('RARE', 'ARCHAIC', 'OBSOLETE', 'INFORMAL', 'SLANG', 'FORMAL', 'LITERARY', 'FIGURATIVE', 'TECHNICAL', 'OFFENSIVE');

-- AlterTable
ALTER TABLE "Definition" ADD COLUMN "usageLabels" "UsageLabel"[] NOT NULL DEFAULT ARRAY[]::"UsageLabel"[];
