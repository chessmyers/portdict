import type { FormKind } from "@prisma/client";

export type GrammarGuide = {
  path: string;
  titlePt: string;
  titleEn: string;
  seoTitle?: string;
  summary: string;
  parentPath: string | null;
  status: "draft" | "published";
  sectionLabel: "Grammar guide" | "Dictionary guide";
  sections?: readonly {
    id: string;
    titlePt: string;
    titleEn: string;
  }[];
};

export const GRAMMAR_GUIDES = [
  {
    path: "/grammar/contractions",
    titlePt: "Contrações",
    titleEn: "Contractions",
    summary:
      "Look up Portuguese contractions with articles and pronouns, understand à and às, and recognize informal forms such as pra and pro.",
    parentPath: null,
    status: "draft",
    sectionLabel: "Grammar guide",
    sections: [
      { id: "definite-articles", titlePt: "Artigos definidos", titleEn: "Definite articles" },
      { id: "indefinite-articles", titlePt: "Artigos indefinidos", titleEn: "Indefinite articles" },
      { id: "demonstratives", titlePt: "Demonstrativos", titleEn: "Demonstratives" },
      { id: "personal-pronouns", titlePt: "Pronomes pessoais", titleEn: "Personal pronouns" },
      { id: "crase", titlePt: "À e às", titleEn: "The grave accent and crase" },
      { id: "informal-forms", titlePt: "Formas informais", titleEn: "Informal forms" },
      { id: "keeping-words-separate", titlePt: "Quando separar", titleEn: "When to keep words separate" },
    ],
  },
  {
    path: "/grammar/pronunciation",
    titlePt: "Pronúncia",
    titleEn: "Pronunciation",
    seoTitle: "Portuguese Pronunciation in Brazil and Portugal",
    summary:
      "Learn how to stress syllables and pronounce nasal vowels, then compare European and Brazilian pronunciations of everyday words.",
    parentPath: null,
    status: "published",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/word-forms",
    titlePt: "Formas das palavras",
    titleEn: "Word forms",
    summary:
      "Understand inflections, diminutives, augmentatives, superlatives, spelling variants, and abbreviations in Portuguese dictionary entries.",
    parentPath: null,
    status: "draft",
    sectionLabel: "Grammar guide",
    sections: [
      { id: "inflections", titlePt: "Flexões", titleEn: "Inflections" },
      { id: "diminutives", titlePt: "Diminutivos", titleEn: "Diminutives" },
      { id: "augmentatives", titlePt: "Aumentativos", titleEn: "Augmentatives" },
      { id: "superlatives", titlePt: "Superlativos", titleEn: "Superlatives" },
      { id: "spelling-variants", titlePt: "Variantes ortográficas", titleEn: "Spelling variants" },
      { id: "abbreviations", titlePt: "Abreviaturas", titleEn: "Abbreviations" },
    ],
  },
  {
    path: "/grammar/conjugation-tables",
    titlePt: "Tabelas de conjugação",
    titleEn: "Conjugation Tables",
    summary:
      "Compare complete regular Portuguese verb forms for cantar, vender, and decidir, with the endings highlighted in every tense.",
    parentPath: null,
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/irregular-verbs",
    titlePt: "Verbos irregulares",
    titleEn: "Irregular Verbs",
    summary:
      "Explore 20 common Portuguese irregular verbs, their meanings, and forms to notice, with links to full conjugation tables.",
    parentPath: "/grammar/conjugation-tables",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/indicative",
    titlePt: "Indicativo",
    titleEn: "Indicative mood",
    summary:
      "Explore the forms generally used for statements, facts, descriptions, and expected events.",
    parentPath: "/grammar/conjugation-tables",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/indicative/present",
    titlePt: "Presente do indicativo",
    titleEn: "Present indicative",
    summary:
      "Learn how the present indicative describes current actions, habits, and general truths.",
    parentPath: "/grammar/verb-conjugations/indicative",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/indicative/preterite-perfect",
    titlePt: "Pretérito perfeito simples",
    titleEn: "Simple preterite",
    summary:
      "Learn how the preterite presents completed actions and events in the past.",
    parentPath: "/grammar/verb-conjugations/indicative",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/indicative/imperfect",
    titlePt: "Pretérito imperfeito do indicativo",
    titleEn: "Imperfect indicative",
    summary:
      "Learn how the imperfect describes ongoing, repeated, or background situations in the past.",
    parentPath: "/grammar/verb-conjugations/indicative",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/indicative/pluperfect",
    titlePt: "Pretérito mais-que-perfeito",
    titleEn: "Pluperfect indicative",
    summary:
      "Learn how the pluperfect places one past action before another past event.",
    parentPath: "/grammar/verb-conjugations/indicative",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/indicative/future",
    titlePt: "Futuro do presente",
    titleEn: "Future indicative",
    summary:
      "Learn how the future indicative expresses events expected to happen later.",
    parentPath: "/grammar/verb-conjugations/indicative",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/subjunctive",
    titlePt: "Subjuntivo",
    titleEn: "Subjunctive mood",
    summary:
      "Explore forms used for uncertainty, wishes, conditions, reactions, and dependent ideas.",
    parentPath: "/grammar/conjugation-tables",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/subjunctive/present",
    titlePt: "Presente do subjuntivo",
    titleEn: "Present subjunctive",
    summary:
      "Learn how the present subjunctive expresses current or future wishes, doubts, and reactions.",
    parentPath: "/grammar/verb-conjugations/subjunctive",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/subjunctive/imperfect",
    titlePt: "Pretérito imperfeito do subjuntivo",
    titleEn: "Imperfect subjunctive",
    summary:
      "Learn how the imperfect subjunctive appears in hypothetical, conditional, and past-dependent clauses.",
    parentPath: "/grammar/verb-conjugations/subjunctive",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/subjunctive/future",
    titlePt: "Futuro do subjuntivo",
    titleEn: "Future subjunctive",
    summary:
      "Learn how the future subjunctive describes uncertain future situations and conditions.",
    parentPath: "/grammar/verb-conjugations/subjunctive",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/imperative",
    titlePt: "Imperativo",
    titleEn: "Imperative mood",
    summary:
      "Learn how affirmative and negative imperative forms express instructions, requests, and advice.",
    parentPath: "/grammar/conjugation-tables",
    status: "draft",
    sectionLabel: "Grammar guide",
    sections: [
      {
        id: "affirmative",
        titlePt: "Imperativo afirmativo",
        titleEn: "Affirmative imperative",
      },
      {
        id: "negative",
        titlePt: "Imperativo negativo",
        titleEn: "Negative imperative",
      },
    ],
  },
  {
    path: "/grammar/verb-conjugations/conditional",
    titlePt: "Condicional / Futuro do pretérito",
    titleEn: "Conditional",
    summary:
      "Learn how the conditional describes hypothetical results, polite requests, and future events viewed from the past.",
    parentPath: "/grammar/conjugation-tables",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/non-finite-forms",
    titlePt: "Formas nominais",
    titleEn: "Non-finite verb forms",
    summary:
      "Explore the infinitive, gerund, and participle forms shown with Portuguese verb entries.",
    parentPath: "/grammar/conjugation-tables",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/non-finite-forms/infinitive",
    titlePt: "Infinitivo pessoal e impessoal",
    titleEn: "Personal and impersonal infinitive",
    summary:
      "Learn how the Portuguese infinitive works both without and with an expressed grammatical person.",
    parentPath: "/grammar/verb-conjugations/non-finite-forms",
    status: "draft",
    sectionLabel: "Grammar guide",
    sections: [
      {
        id: "impersonal",
        titlePt: "Infinitivo impessoal",
        titleEn: "Impersonal infinitive",
      },
      {
        id: "personal",
        titlePt: "Infinitivo pessoal",
        titleEn: "Personal infinitive",
      },
    ],
  },
  {
    path: "/grammar/verb-conjugations/non-finite-forms/gerund",
    titlePt: "Gerúndio",
    titleEn: "Gerund",
    summary:
      "Learn how the Portuguese gerund presents an action as ongoing or in progress.",
    parentPath: "/grammar/verb-conjugations/non-finite-forms",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/verb-conjugations/non-finite-forms/past-participle",
    titlePt: "Particípio passado",
    titleEn: "Past participle",
    summary:
      "Learn how past participles contribute to compound verb forms and adjective-like expressions.",
    parentPath: "/grammar/verb-conjugations/non-finite-forms",
    status: "draft",
    sectionLabel: "Grammar guide",
  },
  {
    path: "/grammar/brazilian-vs-european-portuguese",
    titlePt: "Português brasileiro e português europeu",
    titleEn: "Brazilian vs. European Portuguese",
    summary:
      "Compare common differences in pronunciation, grammar, vocabulary, and spelling, and learn how the dictionary presents regional usage.",
    parentPath: null,
    status: "published",
    sectionLabel: "Grammar guide",
  },
] satisfies readonly GrammarGuide[];

export const HEADER_GRAMMAR_PATHS = [
  "/grammar/conjugation-tables",
  "/grammar/irregular-verbs",
  "/grammar/brazilian-vs-european-portuguese",
  "/grammar/pronunciation",
  "/grammar/word-forms",
  "/grammar/contractions",
] as const;

export const REFERENCE_LINKS = HEADER_GRAMMAR_PATHS.map((path) => {
  const guide = getGuideByPath(path);

  if (!guide) {
    throw new Error(`Reference guide is not configured: ${path}`);
  }

  return { href: guide.path, label: guide.titleEn };
});

export const WORD_FORM_GUIDE_HREFS = {
  INFLECTION: "/grammar/word-forms#inflections",
  DIMINUTIVE: "/grammar/word-forms#diminutives",
  AUGMENTATIVE: "/grammar/word-forms#augmentatives",
  SUPERLATIVE: "/grammar/word-forms#superlatives",
  SPELLING_VARIANT: "/grammar/word-forms#spelling-variants",
  ABBREVIATION: "/grammar/word-forms#abbreviations",
} as const satisfies Record<FormKind, string>;

export const NOMINAL_FORM_GUIDE_PATHS = {
  infinitive: "/grammar/verb-conjugations/non-finite-forms/infinitive",
  gerund: "/grammar/verb-conjugations/non-finite-forms/gerund",
  participle: "/grammar/verb-conjugations/non-finite-forms/past-participle",
} as const;

const CONJUGATION_GUIDE_PATHS: Record<string, string> = {
  "indicative:present":
    "/grammar/verb-conjugations/indicative/present",
  "indicative:preterite":
    "/grammar/verb-conjugations/indicative/preterite-perfect",
  "indicative:imperfect":
    "/grammar/verb-conjugations/indicative/imperfect",
  "indicative:pluperfect":
    "/grammar/verb-conjugations/indicative/pluperfect",
  "indicative:future": "/grammar/verb-conjugations/indicative/future",
  "subjunctive:present":
    "/grammar/verb-conjugations/subjunctive/present",
  "subjunctive:imperfect":
    "/grammar/verb-conjugations/subjunctive/imperfect",
  "subjunctive:future":
    "/grammar/verb-conjugations/subjunctive/future",
  "imperative:affirmative":
    "/grammar/verb-conjugations/imperative#affirmative",
  "imperative:negative":
    "/grammar/verb-conjugations/imperative#negative",
  "conditional:present": "/grammar/verb-conjugations/conditional",
};

export function getGuideByPath(path: string) {
  return GRAMMAR_GUIDES.find((guide) => guide.path === path) ?? null;
}

export function getGrammarGuideBySegments(segments: readonly string[]) {
  return getGuideByPath(`/grammar/${segments.join("/")}`);
}

export function getGuideChildren(path: string) {
  return GRAMMAR_GUIDES.filter((guide) => guide.parentPath === path);
}

export function getGuideSiblings(guide: GrammarGuide) {
  if (!guide.parentPath) {
    return [];
  }

  return GRAMMAR_GUIDES.filter(
    (candidate) =>
      candidate.parentPath === guide.parentPath &&
      candidate.path !== guide.path,
  );
}

export function getGuideBreadcrumbs(guide: GrammarGuide) {
  const breadcrumbs: GrammarGuide[] = [guide];
  let parentPath = guide.parentPath;

  while (parentPath) {
    const parent = getGuideByPath(parentPath);

    if (!parent) {
      break;
    }

    breadcrumbs.unshift(parent);
    parentPath = parent.parentPath;
  }

  return breadcrumbs;
}

export function getConjugationGuideHref(mood: string, tense: string) {
  return CONJUGATION_GUIDE_PATHS[`${mood}:${tense}`] ?? null;
}
