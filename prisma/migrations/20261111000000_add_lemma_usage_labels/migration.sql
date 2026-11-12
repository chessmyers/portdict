-- AlterTable
ALTER TABLE "Lemma" ADD COLUMN "usageLabels" "UsageLabel"[] NOT NULL DEFAULT ARRAY[]::"UsageLabel"[];
