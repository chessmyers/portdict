-- DropIndex
DROP INDEX "Lemma_source_idx";

-- DropIndex
DROP INDEX "SearchAlias_source_idx";

-- DropIndex
DROP INDEX "Definition_source_idx";

-- DropIndex
DROP INDEX "Translation_source_idx";

-- DropIndex
DROP INDEX "ExampleSentence_source_idx";

-- DropIndex
DROP INDEX "ConjugationForm_source_idx";

-- AlterTable
ALTER TABLE "Lemma" DROP COLUMN "attribution",
DROP COLUMN "confidence",
DROP COLUMN "isManualOverride",
DROP COLUMN "source",
DROP COLUMN "sourceQuality";

-- AlterTable
ALTER TABLE "SearchAlias" DROP COLUMN "attribution",
DROP COLUMN "confidence",
DROP COLUMN "isManualOverride",
DROP COLUMN "source",
DROP COLUMN "sourceQuality";

-- AlterTable
ALTER TABLE "Definition" DROP COLUMN "attribution",
DROP COLUMN "confidence",
DROP COLUMN "isManualOverride",
DROP COLUMN "source",
DROP COLUMN "sourceQuality";

-- AlterTable
ALTER TABLE "Translation" DROP COLUMN "attribution",
DROP COLUMN "confidence",
DROP COLUMN "isManualOverride",
DROP COLUMN "source",
DROP COLUMN "sourceQuality";

-- AlterTable
ALTER TABLE "ExampleSentence" DROP COLUMN "attribution",
DROP COLUMN "confidence",
DROP COLUMN "isManualOverride",
DROP COLUMN "source",
DROP COLUMN "sourceQuality";

-- AlterTable
ALTER TABLE "ConjugationForm" DROP COLUMN "attribution",
DROP COLUMN "confidence",
DROP COLUMN "isManualOverride",
DROP COLUMN "source",
DROP COLUMN "sourceQuality";
