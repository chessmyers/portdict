-- Preserve existing labels and rows while adding the value used by the dictionary.
ALTER TYPE "UsageLabel" ADD VALUE IF NOT EXISTS 'VULGAR';
