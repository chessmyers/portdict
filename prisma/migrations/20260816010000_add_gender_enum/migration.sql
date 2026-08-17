-- CreateEnum
CREATE TYPE "Gender" AS ENUM ('MASCULINE', 'FEMININE', 'COMMON');

-- AlterTable
ALTER TABLE "Lemma"
ALTER COLUMN "gender" TYPE "Gender"
USING (UPPER("gender")::"Gender");
