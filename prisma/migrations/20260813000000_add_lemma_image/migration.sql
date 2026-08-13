-- CreateTable
CREATE TABLE "LemmaImage" (
    "id" TEXT NOT NULL,
    "lemmaId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "altTextEn" TEXT NOT NULL,
    "altTextPt" TEXT,
    "width" INTEGER,
    "height" INTEGER,
    "mimeType" TEXT,
    "sourceUrl" TEXT,
    "attribution" TEXT,
    "license" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LemmaImage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "LemmaImage_lemmaId_key" ON "LemmaImage"("lemmaId");

-- AddForeignKey
ALTER TABLE "LemmaImage" ADD CONSTRAINT "LemmaImage_lemmaId_fkey" FOREIGN KEY ("lemmaId") REFERENCES "Lemma"("id") ON DELETE CASCADE ON UPDATE CASCADE;
