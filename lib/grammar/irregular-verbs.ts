import { buildLemmaHref } from "@/lib/routes";

export type IrregularVerb = {
  text: string;
  slug: string;
  meaning: string;
  note: string;
  forms: string;
};

// Forms checked against https://dicionario.priberam.org/conjugar/{verb}.
// Slugs are stored dictionary identities, including the accent in pôr-verb.
const verbs: readonly IrregularVerb[] = [
  {
    text: "dar", slug: "dar-verb", meaning: "to give",
    note: "The present and preterite use unexpected endings.",
    forms: "Present: eu dou · Preterite: eu dei",
  },
  {
    text: "dizer", slug: "dizer-verb", meaning: "to say; to tell",
    note: "The stem changes to dig- in the first-person present and diss- in the preterite.",
    forms: "Present: eu digo · Preterite: eu disse",
  },
  {
    text: "dormir", slug: "dormir-verb", meaning: "to sleep",
    note: "The stem vowel changes from o to u in the first-person present.",
    forms: "eu durmo · ele dorme",
  },
  {
    text: "estar", slug: "estar-verb", meaning: "to be (state or location)",
    note: "The first-person present has an unexpected ending; the preterite uses estiv-.",
    forms: "Present: eu estou · Preterite: eu estive",
  },
  {
    text: "fazer", slug: "fazer-verb", meaning: "to do; to make",
    note: "The stem changes to faç- in the first-person present and fiz- in the first-person preterite.",
    forms: "Present: eu faço · Preterite: eu fiz",
  },
  {
    text: "haver", slug: "haver-verb", meaning: "to exist; to have (auxiliary)",
    note: "The present has shortened forms; the preterite uses houv-. Há means ‘there is’ or ‘there are’.",
    forms: "Present: há · Preterite: houve",
  },
  {
    text: "ir", slug: "ir-verb", meaning: "to go",
    note: "The present uses different stems. Its preterite forms are identical to those of ser.",
    forms: "Present: eu vou · Preterite: eu fui",
  },
  {
    text: "ouvir", slug: "ouvir-verb", meaning: "to hear; to listen",
    note: "The first-person present changes the stem to ouç-. Oiço is also a standard variant.",
    forms: "eu ouço / eu oiço · ele ouve",
  },
  {
    text: "pedir", slug: "pedir-verb", meaning: "to ask for; to request",
    note: "The d changes to ç in the first-person present.",
    forms: "eu peço · ele pede",
  },
  {
    text: "poder", slug: "poder-verb", meaning: "to be able to; can",
    note: "The first-person present uses poss-. The preterite changes the stem vowel.",
    forms: "Present: eu posso · Preterite: eu pude",
  },
  {
    text: "pôr", slug: "pôr-verb", meaning: "to put; to place",
    note: "The present uses forms such as ponho and pões; the preterite begins with pus-.",
    forms: "Present: eu ponho · Preterite: eu pus",
  },
  {
    text: "querer", slug: "querer-verb", meaning: "to want",
    note: "The third-person singular present drops the usual final e; the preterite uses quis-.",
    forms: "Present: ele quer · Preterite: eu quis",
  },
  {
    text: "saber", slug: "saber-verb", meaning: "to know (a fact or how to do something)",
    note: "The first-person present is sei; the preterite uses soub-.",
    forms: "Present: eu sei · Preterite: eu soube",
  },
  {
    text: "seguir", slug: "seguir-verb", meaning: "to follow; to continue",
    note: "The stem vowel changes from e to i in the first-person present.",
    forms: "eu sigo · tu segues",
  },
  {
    text: "sentir", slug: "sentir-verb", meaning: "to feel",
    note: "The stem vowel changes from e to i in the first-person present.",
    forms: "eu sinto · ele sente",
  },
  {
    text: "ser", slug: "ser-verb", meaning: "to be (identity or characteristic)",
    note: "Different stems appear across the tenses. Its preterite forms are identical to those of ir.",
    forms: "Present: eu sou · Preterite: eu fui",
  },
  {
    text: "ter", slug: "ter-verb", meaning: "to have",
    note: "The present includes tenho and tens; the preterite uses tiv-.",
    forms: "Present: eu tenho · Preterite: eu tive",
  },
  {
    text: "trazer", slug: "trazer-verb", meaning: "to bring",
    note: "The stem changes to trag- in the first-person present and troux- in the preterite.",
    forms: "Present: eu trago · Preterite: eu trouxe",
  },
  {
    text: "ver", slug: "ver-verb", meaning: "to see",
    note: "The first-person present uses vej-. The preterite has shortened forms.",
    forms: "Present: eu vejo · Preterite: eu vi",
  },
  {
    text: "vir", slug: "vir-verb", meaning: "to come",
    note: "The present includes venho and vens; the preterite includes vim and veio.",
    forms: "Present: eu venho · Preterite: eu vim",
  },
];

export const COMMON_IRREGULAR_VERBS: readonly IrregularVerb[] = [...verbs].sort(
  (a, b) => a.text.localeCompare(b.text, "pt"),
);

function normalizeSearch(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("pt").trim();
}

export function filterIrregularVerbs(query: string) {
  const normalizedQuery = normalizeSearch(query);
  return COMMON_IRREGULAR_VERBS.filter((verb) =>
    normalizeSearch(`${verb.text} ${verb.meaning}`).includes(normalizedQuery),
  );
}

export function getIrregularVerbHref(verb: IrregularVerb) {
  return `${buildLemmaHref({ language: "PT", slug: verb.slug })}#conjugations-heading`;
}
