-- CreateEnum
CREATE TYPE "FormKind" AS ENUM ('INFLECTION', 'DIMINUTIVE', 'AUGMENTATIVE', 'SUPERLATIVE', 'SPELLING_VARIANT', 'ABBREVIATION');

-- CreateEnum
CREATE TYPE "GrammaticalNumber" AS ENUM ('SINGULAR', 'PLURAL', 'BOTH');

-- AlterTable
ALTER TABLE "SearchAlias"
ADD COLUMN "formKind" "FormKind",
ADD COLUMN "gender" "Gender",
ADD COLUMN "number" "GrammaticalNumber";

-- AlterTable
ALTER TABLE "Definition"
ADD COLUMN "notes" TEXT;
