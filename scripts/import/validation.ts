import {
  FormKind, Gender, GrammaticalNumber, Language, PartOfSpeech,
  PortugueseUsageRegion, UsageLabel,
} from "@prisma/client";
import { normalizeSearchTerm } from "../../lib/search/normalize";
import { validateLemmaSlug } from "../../lib/search/validation";
import type {
  ImportConjugation, ImportEntry, ImportForm, ImportSense, ImportTranslation,
} from "./types";

type ObjectValue = Record<string, unknown>;
function fail(path: string, message: string): never {
  throw new Error(`${path}: ${message}`);
}
function object(value: unknown, path: string, allowed: string[]): ObjectValue {
  if (!value || typeof value !== "object" || Array.isArray(value)) fail(path, "must be an object");
  const row = value as ObjectValue;
  for (const key of Object.keys(row)) {
    if (!allowed.includes(key)) fail(`${path}.${key}`, "unknown field; it would not be imported");
  }
  return row;
}
function string(value: unknown, path: string): string {
  if (typeof value !== "string" || !value.trim()) fail(path, "must be a nonempty string");
  // PostgreSQL text cannot store NUL, even though JSON can represent it.
  if (value.includes("\0")) fail(path, "must not contain NUL");
  return value;
}
function optionalString(row: ObjectValue, field: string, path: string) {
  return field in row ? string(row[field], `${path}.${field}`) : undefined;
}
function nullableConjugationString(row: ObjectValue, field: string, path: string) {
  return row[field] === null ? null : optionalString(row, field, path);
}
function enumeration<T extends string>(value: unknown, values: Record<string, T>, path: string): T {
  if (typeof value !== "string" || !Object.values(values).includes(value as T)) {
    fail(path, `must be one of ${Object.values(values).join(", ")}`);
  }
  return value as T;
}
function optionalEnum<T extends string>(row: ObjectValue, field: string, values: Record<string, T>, path: string) {
  return field in row ? enumeration(row[field], values, `${path}.${field}`) : undefined;
}
function array(value: unknown, path: string, nonempty = false): unknown[] {
  if (!Array.isArray(value) || (nonempty && value.length === 0)) {
    fail(path, nonempty ? "must be a nonempty array" : "must be an array");
  }
  return value;
}
function order(value: unknown, path: string): number {
  if (!Number.isSafeInteger(value) || (value as number) < 1 || (value as number) > 2147483647) {
    fail(path, "must be a positive PostgreSQL integer");
  }
  return value as number;
}
function labels(row: ObjectValue, path: string): UsageLabel[] | undefined {
  if (!("usageLabels" in row)) return undefined;
  const result = array(row.usageLabels, `${path}.usageLabels`).map((v, i) =>
    enumeration(v, UsageLabel, `${path}.usageLabels[${i}]`));
  if (new Set(result).size !== result.length) fail(`${path}.usageLabels`, "contains duplicate labels");
  return result;
}
function uniqueOrders(rows: { order: number }[], path: string) {
  if (new Set(rows.map((r) => r.order)).size !== rows.length) fail(path, "contains duplicate order values");
}
function parseTranslation(value: unknown, path: string): ImportTranslation {
  const row = object(value, path, ["text", "language", "order", "context", "usageLabels"]);
  return {
    text: string(row.text, `${path}.text`),
    language: enumeration(row.language, Language, `${path}.language`),
    order: order(row.order, `${path}.order`),
    context: optionalString(row, "context", path), usageLabels: labels(row, path),
  };
}
function parseSense(value: unknown, path: string): ImportSense {
  const row = object(value, path, ["key", "definitionEn", "definitionPt", "order", "notes", "usageLabels", "translations", "examples"]);
  const translations = array(row.translations, `${path}.translations`, true).map((v, i) =>
    parseTranslation(v, `${path}.translations[${i}]`));
  uniqueOrders(translations, `${path}.translations`);
  const examples = array(row.examples, `${path}.examples`, true).map((v, i) => {
    const at = `${path}.examples[${i}]`;
    const example = object(v, at, ["portuguese", "english"]);
    return { portuguese: string(example.portuguese, `${at}.portuguese`), english: string(example.english, `${at}.english`) };
  });
  return {
    key: string(row.key, `${path}.key`),
    definitionEn: string(row.definitionEn, `${path}.definitionEn`),
    definitionPt: string(row.definitionPt, `${path}.definitionPt`),
    order: order(row.order, `${path}.order`), notes: optionalString(row, "notes", path),
    usageLabels: labels(row, path), translations, examples,
  };
}
function parseForm(value: unknown, path: string): ImportForm {
  const row = object(value, path, ["form", "formKind", "gender", "number", "description"]);
  return {
    form: string(row.form, `${path}.form`),
    formKind: optionalEnum(row, "formKind", FormKind, path),
    gender: optionalEnum(row, "gender", Gender, path),
    number: optionalEnum(row, "number", GrammaticalNumber, path),
    description: optionalString(row, "description", path),
  };
}
function parseConjugation(value: unknown, path: string): ImportConjugation {
  const row = object(value, path, ["form", "isDefective", "mood", "tense", "person", "number", "usageRegion", "description"]);
  const slot = {
    mood: string(row.mood, `${path}.mood`),
    tense: string(row.tense, `${path}.tense`), person: nullableConjugationString(row, "person", path),
    number: nullableConjugationString(row, "number", path),
    usageRegion: optionalEnum(row, "usageRegion", PortugueseUsageRegion, path),
    description: nullableConjugationString(row, "description", path),
  };
  if ("isDefective" in row && typeof row.isDefective !== "boolean") {
    fail(`${path}.isDefective`, "must be a boolean");
  }
  if (row.isDefective === true) {
    if ("form" in row && row.form !== "") fail(`${path}.form`, "must be empty for a defective slot");
    return { form: "", isDefective: true, ...slot };
  }
  const form = string(row.form, `${path}.form`);
  if (!normalizeSearchTerm(form)) fail(`${path}.form`, "must have a nonempty normalized form");
  return { form, ...slot };
}
export function entrySlug(entry: Pick<ImportEntry, "key" | "language">): string {
  const prefix = `${entry.language.toLowerCase()}-`;
  if (!entry.key.startsWith(prefix)) fail(entry.key, `key must start with ${prefix}`);
  const slug = entry.key.slice(prefix.length);
  if (validateLemmaSlug(slug) !== slug || slug.includes("%") || slug !== slug.trim()) {
    fail(entry.key, "key does not produce a valid stable lemma slug");
  }
  return slug;
}
export function parseEntries(value: unknown, file: string, onError?: (error: Error) => void): ImportEntry[] {
  const parse = (v: unknown, i: number): ImportEntry => {
    const indexPath = `${file}[${i}]`;
    const row = object(v, indexPath, ["key", "text", "language", "partOfSpeech", "contractionParts", "gender", "isIrregular", "usageLabels", "notes", "senses", "forms", "conjugations"]);
    const key = string(row.key, `${indexPath}.key`);
    const path = `${indexPath} (${key})`;
    const partOfSpeech = enumeration(row.partOfSpeech, PartOfSpeech, `${path}.partOfSpeech`);
    const contractionParts = "contractionParts" in row
      ? array(row.contractionParts, `${path}.contractionParts`).map((v, i) => string(v, `${path}.contractionParts[${i}]`))
      : undefined;
    if (contractionParts?.length === 1) fail(`${path}.contractionParts`, "must be empty or contain at least two parts");
    if (contractionParts?.length && partOfSpeech !== PartOfSpeech.CONTRACTION) {
      fail(`${path}.contractionParts`, "is only valid for contractions");
    }
    const gender = optionalEnum(row, "gender", Gender, path);
    if (gender !== undefined && partOfSpeech !== PartOfSpeech.NOUN) fail(`${path}.gender`, "is only valid for nouns");
    if ("isIrregular" in row && (typeof row.isIrregular !== "boolean" || partOfSpeech !== PartOfSpeech.VERB)) {
      fail(`${path}.isIrregular`, "must be a boolean on a verb");
    }
    const senses = array(row.senses, `${path}.senses`, true).map((s, j) => parseSense(s, `${path}.senses[${j}]`));
    uniqueOrders(senses, `${path}.senses`);
    const conjugationRows = "conjugations" in row ? array(row.conjugations, `${path}.conjugations`) : undefined;
    if (conjugationRows?.length && partOfSpeech !== PartOfSpeech.VERB) fail(`${path}.conjugations`, "is only valid for verbs");
    const conjugations = conjugationRows?.map((c, j) => parseConjugation(c, `${path}.conjugations[${j}]`));
    const entry: ImportEntry = {
      key, text: string(row.text, `${path}.text`),
      language: enumeration(row.language, Language, `${path}.language`), partOfSpeech,
      contractionParts,
      gender, isIrregular: row.isIrregular as boolean | undefined,
      usageLabels: labels(row, path), notes: optionalString(row, "notes", path), senses,
      forms: "forms" in row ? array(row.forms, `${path}.forms`).map((f, j) => parseForm(f, `${path}.forms[${j}]`)) : undefined,
      conjugations,
    };
    try { entrySlug(entry); } catch (error) { fail(`${path}.key`, (error as Error).message); }
    return entry;
  };
  return array(value, file).flatMap((v, i) => {
    try { return [parse(v, i)]; }
    catch (error) {
      if (!onError) throw error;
      onError(error instanceof Error ? error : new Error(`${file}[${i}]: invalid entry`));
      return [];
    }
  });
}
