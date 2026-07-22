-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Language" AS ENUM ('EN', 'PT');

-- CreateEnum
CREATE TYPE "PartOfSpeech" AS ENUM ('NOUN', 'VERB', 'ADJECTIVE', 'ADVERB', 'CONJUNCTION', 'PREPOSITION', 'PRONOUN', 'INTERJECTION', 'PHRASE');

-- CreateTable
CREATE TABLE "Lemma" (
    "id" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "normalizedText" TEXT NOT NULL,
    "language" "Language" NOT NULL,
    "partOfSpeech" "PartOfSpeech" NOT NULL,
    "slug" TEXT NOT NULL,
    "gender" TEXT,
    "source" TEXT,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "sourceQuality" INTEGER NOT NULL DEFAULT 50,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "attribution" TEXT,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Lemma_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SearchAlias" (
    "id" TEXT NOT NULL,
    "term" TEXT NOT NULL,
    "normalizedTerm" TEXT NOT NULL,
    "language" "Language" NOT NULL,
    "description" TEXT,
    "source" TEXT,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "sourceQuality" INTEGER NOT NULL DEFAULT 50,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "attribution" TEXT,
    "lemmaId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SearchAlias_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Definition" (
    "id" TEXT NOT NULL,
    "lemmaId" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "source" TEXT,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "sourceQuality" INTEGER NOT NULL DEFAULT 50,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "attribution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Definition_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Translation" (
    "id" TEXT NOT NULL,
    "sourceLemmaId" TEXT NOT NULL,
    "definitionId" TEXT,
    "targetLemmaId" TEXT,
    "text" TEXT NOT NULL,
    "normalizedText" TEXT NOT NULL,
    "language" "Language" NOT NULL,
    "context" TEXT,
    "source" TEXT,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "sourceQuality" INTEGER NOT NULL DEFAULT 50,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "attribution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Translation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ExampleSentence" (
    "id" TEXT NOT NULL,
    "portuguese" TEXT NOT NULL,
    "normalizedPortuguese" TEXT NOT NULL DEFAULT '',
    "english" TEXT NOT NULL,
    "normalizedEnglish" TEXT NOT NULL DEFAULT '',
    "source" TEXT,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "sourceQuality" INTEGER NOT NULL DEFAULT 50,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "attribution" TEXT,
    "definitionId" TEXT,
    "translationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ExampleSentence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConjugationForm" (
    "id" TEXT NOT NULL,
    "lemmaId" TEXT NOT NULL,
    "form" TEXT NOT NULL,
    "normalizedForm" TEXT NOT NULL,
    "tense" TEXT NOT NULL,
    "mood" TEXT NOT NULL,
    "person" TEXT,
    "number" TEXT,
    "description" TEXT,
    "source" TEXT,
    "confidence" INTEGER NOT NULL DEFAULT 50,
    "sourceQuality" INTEGER NOT NULL DEFAULT 50,
    "isManualOverride" BOOLEAN NOT NULL DEFAULT false,
    "attribution" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConjugationForm_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Lemma_normalizedText_idx" ON "Lemma"("normalizedText");

-- CreateIndex
CREATE INDEX "Lemma_language_idx" ON "Lemma"("language");

-- CreateIndex
CREATE INDEX "Lemma_language_normalizedText_idx" ON "Lemma"("language", "normalizedText");

-- CreateIndex
CREATE INDEX "Lemma_slug_idx" ON "Lemma"("slug");

-- CreateIndex
CREATE INDEX "Lemma_source_idx" ON "Lemma"("source");

-- CreateIndex
CREATE UNIQUE INDEX "Lemma_text_language_partOfSpeech_key" ON "Lemma"("text", "language", "partOfSpeech");

-- CreateIndex
CREATE UNIQUE INDEX "Lemma_language_slug_key" ON "Lemma"("language", "slug");

-- CreateIndex
CREATE INDEX "SearchAlias_term_language_idx" ON "SearchAlias"("term", "language");

-- CreateIndex
CREATE INDEX "SearchAlias_normalizedTerm_language_idx" ON "SearchAlias"("normalizedTerm", "language");

-- CreateIndex
CREATE INDEX "SearchAlias_lemmaId_idx" ON "SearchAlias"("lemmaId");

-- CreateIndex
CREATE INDEX "SearchAlias_source_idx" ON "SearchAlias"("source");

-- CreateIndex
CREATE INDEX "Definition_lemmaId_idx" ON "Definition"("lemmaId");

-- CreateIndex
CREATE INDEX "Definition_source_idx" ON "Definition"("source");

-- CreateIndex
CREATE INDEX "Translation_sourceLemmaId_idx" ON "Translation"("sourceLemmaId");

-- CreateIndex
CREATE INDEX "Translation_definitionId_idx" ON "Translation"("definitionId");

-- CreateIndex
CREATE INDEX "Translation_targetLemmaId_idx" ON "Translation"("targetLemmaId");

-- CreateIndex
CREATE INDEX "Translation_language_normalizedText_idx" ON "Translation"("language", "normalizedText");

-- CreateIndex
CREATE INDEX "Translation_source_idx" ON "Translation"("source");

-- CreateIndex
CREATE INDEX "ExampleSentence_source_idx" ON "ExampleSentence"("source");

-- CreateIndex
CREATE INDEX "ConjugationForm_form_idx" ON "ConjugationForm"("form");

-- CreateIndex
CREATE INDEX "ConjugationForm_normalizedForm_idx" ON "ConjugationForm"("normalizedForm");

-- CreateIndex
CREATE INDEX "ConjugationForm_lemmaId_idx" ON "ConjugationForm"("lemmaId");

-- CreateIndex
CREATE INDEX "ConjugationForm_lemmaId_mood_tense_idx" ON "ConjugationForm"("lemmaId", "mood", "tense");

-- CreateIndex
CREATE INDEX "ConjugationForm_normalizedForm_mood_tense_idx" ON "ConjugationForm"("normalizedForm", "mood", "tense");

-- CreateIndex
CREATE INDEX "ConjugationForm_source_idx" ON "ConjugationForm"("source");

-- AddForeignKey
ALTER TABLE "SearchAlias" ADD CONSTRAINT "SearchAlias_lemmaId_fkey" FOREIGN KEY ("lemmaId") REFERENCES "Lemma"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Definition" ADD CONSTRAINT "Definition_lemmaId_fkey" FOREIGN KEY ("lemmaId") REFERENCES "Lemma"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Translation" ADD CONSTRAINT "Translation_sourceLemmaId_fkey" FOREIGN KEY ("sourceLemmaId") REFERENCES "Lemma"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Translation" ADD CONSTRAINT "Translation_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "Definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Translation" ADD CONSTRAINT "Translation_targetLemmaId_fkey" FOREIGN KEY ("targetLemmaId") REFERENCES "Lemma"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExampleSentence" ADD CONSTRAINT "ExampleSentence_definitionId_fkey" FOREIGN KEY ("definitionId") REFERENCES "Definition"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ExampleSentence" ADD CONSTRAINT "ExampleSentence_translationId_fkey" FOREIGN KEY ("translationId") REFERENCES "Translation"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ConjugationForm" ADD CONSTRAINT "ConjugationForm_lemmaId_fkey" FOREIGN KEY ("lemmaId") REFERENCES "Lemma"("id") ON DELETE CASCADE ON UPDATE CASCADE;
