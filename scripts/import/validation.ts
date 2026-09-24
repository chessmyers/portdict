import {
  Gender,
  Language,
  PartOfSpeech,
  UsageLabel,
} from "@prisma/client";
import {
  NORMALIZED_IMPORT_SCHEMA_VERSION,
  type NormalizedLexicalDataset,
} from "./types";

const languages = new Set<string>(Object.values(Language));
const partsOfSpeech = new Set<string>(Object.values(PartOfSpeech));
const genders = new Set<string>(Object.values(Gender));
const usageLabels = new Set<string>(Object.values(UsageLabel));
const portugueseUsageRegions = new Set<string>(["BRAZIL", "PORTUGAL"]);

export function parseNormalizedLexicalDataset(
  value: unknown,
): NormalizedLexicalDataset {
  const errors: string[] = [];

  if (!isRecord(value)) {
    throw new Error("Import file must contain a JSON object.");
  }

  if (value.schemaVersion !== NORMALIZED_IMPORT_SCHEMA_VERSION) {
    errors.push(
      `schemaVersion must be ${NORMALIZED_IMPORT_SCHEMA_VERSION}.`,
    );
  }

  if (!isRecord(value.source)) {
    errors.push("source must be an object.");
  } else {
    requireString(value.source, "source.sourceId", errors);
    requireString(value.source, "source.name", errors);
    requireString(value.source, "source.attribution", errors);
    optionalString(value.source, "source.url", errors);
    optionalString(value.source, "source.license", errors);
    optionalString(value.source, "source.retrievedAt", errors);
    optionalQualityFields(value.source, "source", errors);
  }

  if (!Array.isArray(value.lexemes)) {
    errors.push("lexemes must be an array.");
  } else {
    value.lexemes.forEach((lexeme, index) => {
      const path = `lexemes[${index}]`;

      if (!isRecord(lexeme)) {
        errors.push(`${path} must be an object.`);
        return;
      }

      requireString(lexeme, `${path}.key`, errors);
      requireString(lexeme, `${path}.text`, errors);
      requireEnum(lexeme, `${path}.language`, languages, errors);
      requireEnum(
        lexeme,
        `${path}.partOfSpeech`,
        partsOfSpeech,
        errors,
      );
      optionalEnum(lexeme, `${path}.gender`, genders, errors);
      if (
        lexeme.gender !== undefined &&
        lexeme.partOfSpeech !== PartOfSpeech.NOUN
      ) {
        errors.push(`${path}.gender is only valid for nouns.`);
      }
      optionalBoolean(lexeme, `${path}.isIrregular`, errors);
      if (
        lexeme.isIrregular !== undefined &&
        lexeme.partOfSpeech !== PartOfSpeech.VERB
      ) {
        errors.push(`${path}.isIrregular is only valid for verbs.`);
      }
      optionalEnum(
        lexeme,
        `${path}.usageRegion`,
        portugueseUsageRegions,
        errors,
      );
      if (
        lexeme.usageRegion !== undefined &&
        lexeme.language !== Language.PT
      ) {
        errors.push(`${path}.usageRegion is only valid for Portuguese lemmas.`);
      }
      optionalString(lexeme, `${path}.notes`, errors);
      optionalSourceFields(lexeme, path, errors);
      validateForms(lexeme.forms, `${path}.forms`, errors);
      validateSenses(
        lexeme.senses,
        `${path}.senses`,
        lexeme.language,
        errors,
      );
      validateConjugations(
        lexeme.conjugations,
        `${path}.conjugations`,
        errors,
      );
    });
  }

  if (errors.length > 0) {
    throw new Error(`Invalid normalized import:\n- ${errors.join("\n- ")}`);
  }

  return value as NormalizedLexicalDataset;
}

function validateForms(value: unknown, path: string, errors: string[]) {
  if (value === undefined) {
    return;
  }

  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array.`);
    return;
  }

  value.forEach((form, index) => {
    const formPath = `${path}[${index}]`;

    if (!isRecord(form)) {
      errors.push(`${formPath} must be an object.`);
      return;
    }

    requireString(form, `${formPath}.form`, errors);
    optionalString(form, `${formPath}.description`, errors);
    optionalSourceFields(form, formPath, errors);
  });
}

function validateSenses(
  value: unknown,
  path: string,
  lemmaLanguage: unknown,
  errors: string[],
) {
  if (value === undefined) {
    return;
  }

  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array.`);
    return;
  }

  value.forEach((sense, index) => {
    const sensePath = `${path}[${index}]`;

    if (!isRecord(sense)) {
      errors.push(`${sensePath} must be an object.`);
      return;
    }

    requireString(sense, `${sensePath}.key`, errors);
    requireString(sense, `${sensePath}.definitionEn`, errors);
    requireString(sense, `${sensePath}.definitionPt`, errors);
    optionalUsageLabels(sense, sensePath, lemmaLanguage, errors);
    optionalEnum(
      sense,
      `${sensePath}.usageRegion`,
      portugueseUsageRegions,
      errors,
    );
    if (
      sense.usageRegion !== undefined &&
      lemmaLanguage !== Language.PT
    ) {
      errors.push(
        `${sensePath}.usageRegion is only valid for senses of Portuguese lemmas.`,
      );
    }
    optionalNumber(sense, `${sensePath}.order`, errors);
    optionalSourceFields(sense, sensePath, errors);
    const examplesPath = `${sensePath}.examples`;
    if (!Array.isArray(sense.examples) || sense.examples.length === 0) {
      errors.push(
        `${examplesPath} must contain at least one Portuguese-English example pair.`,
      );
    } else {
      validateExamples(sense.examples, examplesPath, errors);
    }
    validateTranslations(
      sense.translations,
      `${sensePath}.translations`,
      errors,
    );
  });
}

function validateTranslations(
  value: unknown,
  path: string,
  errors: string[],
) {
  if (value === undefined) {
    return;
  }

  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array.`);
    return;
  }

  value.forEach((translation, index) => {
    const translationPath = `${path}[${index}]`;

    if (!isRecord(translation)) {
      errors.push(`${translationPath} must be an object.`);
      return;
    }

    requireString(translation, `${translationPath}.text`, errors);
    requireEnum(
      translation,
      `${translationPath}.language`,
      languages,
      errors,
    );
    optionalString(
      translation,
      `${translationPath}.targetLexemeKey`,
      errors,
    );
    optionalString(translation, `${translationPath}.context`, errors);
    optionalUsageLabels(
      translation,
      translationPath,
      translation.language,
      errors,
    );
    optionalEnum(
      translation,
      `${translationPath}.usageRegion`,
      portugueseUsageRegions,
      errors,
    );
    if (
      translation.usageRegion !== undefined &&
      translation.language !== Language.PT
    ) {
      errors.push(
        `${translationPath}.usageRegion is only valid for Portuguese translations.`,
      );
    }
    optionalPositiveInteger(
      translation,
      `${translationPath}.order`,
      errors,
    );
    optionalSourceFields(translation, translationPath, errors);
    if (translation.examples !== undefined) {
      const examplesPath = `${translationPath}.examples`;
      if (
        !Array.isArray(translation.examples) ||
        translation.examples.length === 0
      ) {
        errors.push(
          `${examplesPath} must contain at least one Portuguese-English example pair when provided.`,
        );
      } else {
        validateExamples(translation.examples, examplesPath, errors);
      }
    }
  });
}

function validateExamples(value: unknown, path: string, errors: string[]) {
  if (value === undefined) {
    return;
  }

  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array.`);
    return;
  }

  value.forEach((example, index) => {
    const examplePath = `${path}[${index}]`;

    if (!isRecord(example)) {
      errors.push(`${examplePath} must be an object.`);
      return;
    }

    requireString(example, `${examplePath}.portuguese`, errors);
    requireString(example, `${examplePath}.english`, errors);
    optionalSourceFields(example, examplePath, errors);
  });
}

function validateConjugations(
  value: unknown,
  path: string,
  errors: string[],
) {
  if (value === undefined) {
    return;
  }

  if (!Array.isArray(value)) {
    errors.push(`${path} must be an array.`);
    return;
  }

  value.forEach((conjugation, index) => {
    const conjugationPath = `${path}[${index}]`;

    if (!isRecord(conjugation)) {
      errors.push(`${conjugationPath} must be an object.`);
      return;
    }

    requireString(conjugation, `${conjugationPath}.form`, errors);
    requireString(conjugation, `${conjugationPath}.mood`, errors);
    requireString(conjugation, `${conjugationPath}.tense`, errors);
    optionalString(conjugation, `${conjugationPath}.person`, errors);
    optionalString(conjugation, `${conjugationPath}.number`, errors);
    optionalString(conjugation, `${conjugationPath}.description`, errors);
    optionalSourceFields(conjugation, conjugationPath, errors);
  });
}

function optionalSourceFields(
  value: Record<string, unknown>,
  path: string,
  errors: string[],
) {
  optionalString(value, `${path}.source`, errors);
  optionalString(value, `${path}.attribution`, errors);
  optionalQualityFields(value, path, errors);
}

function optionalQualityFields(
  value: Record<string, unknown>,
  path: string,
  errors: string[],
) {
  optionalNumber(value, `${path}.confidence`, errors);
  optionalNumber(value, `${path}.sourceQuality`, errors);
  optionalBoolean(value, `${path}.isManualOverride`, errors);
}

function requireString(
  value: Record<string, unknown>,
  path: string,
  errors: string[],
) {
  const field = path.split(".").at(-1);

  if (!field || typeof value[field] !== "string" || !value[field].trim()) {
    errors.push(`${path} must be a non-empty string.`);
  }
}

function optionalString(
  value: Record<string, unknown>,
  path: string,
  errors: string[],
) {
  const field = path.split(".").at(-1);

  if (field && value[field] !== undefined && typeof value[field] !== "string") {
    errors.push(`${path} must be a string when provided.`);
  }
}

function optionalNumber(
  value: Record<string, unknown>,
  path: string,
  errors: string[],
) {
  const field = path.split(".").at(-1);

  if (field && value[field] !== undefined && typeof value[field] !== "number") {
    errors.push(`${path} must be a number when provided.`);
  }
}

function optionalPositiveInteger(
  value: Record<string, unknown>,
  path: string,
  errors: string[],
) {
  const field = path.split(".").at(-1);
  const fieldValue = field ? value[field] : undefined;

  if (
    fieldValue !== undefined &&
    (!Number.isInteger(fieldValue) || (fieldValue as number) < 1)
  ) {
    errors.push(`${path} must be a positive integer when provided.`);
  }
}

function optionalBoolean(
  value: Record<string, unknown>,
  path: string,
  errors: string[],
) {
  const field = path.split(".").at(-1);

  if (field && value[field] !== undefined && typeof value[field] !== "boolean") {
    errors.push(`${path} must be a boolean when provided.`);
  }
}

function requireEnum(
  value: Record<string, unknown>,
  path: string,
  allowed: Set<string>,
  errors: string[],
) {
  const field = path.split(".").at(-1);
  const fieldValue = field ? value[field] : undefined;

  if (typeof fieldValue !== "string" || !allowed.has(fieldValue)) {
    errors.push(`${path} must be one of ${[...allowed].join(", ")}.`);
  }
}

function optionalEnum(
  value: Record<string, unknown>,
  path: string,
  allowed: Set<string>,
  errors: string[],
) {
  const field = path.split(".").at(-1);
  const fieldValue = field ? value[field] : undefined;

  if (fieldValue !== undefined && !allowed.has(String(fieldValue))) {
    errors.push(`${path} must be one of ${[...allowed].join(", ")}.`);
  }
}

function optionalUsageLabels(
  value: Record<string, unknown>,
  path: string,
  language: unknown,
  errors: string[],
) {
  if (value.usageLabels === undefined) {
    return;
  }

  if (!Array.isArray(value.usageLabels)) {
    errors.push(`${path}.usageLabels must be an array when provided.`);
    return;
  }

  const seen = new Set<string>();
  for (const [index, label] of value.usageLabels.entries()) {
    if (typeof label !== "string" || !usageLabels.has(label)) {
      errors.push(
        `${path}.usageLabels[${index}] must be one of ${[...usageLabels].join(", ")}.`,
      );
      continue;
    }
    if (seen.has(label)) {
      errors.push(`${path}.usageLabels contains duplicate ${label}.`);
    }
    if (language !== Language.PT && portugueseUsageRegions.has(label)) {
      errors.push(`${path}.usageLabels[${index}] is only valid for Portuguese.`);
    }
    seen.add(label);
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
