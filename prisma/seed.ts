import "dotenv/config";

import {
  Gender,
  Language,
  PartOfSpeech,
  UsageLabel,
  PrismaClient,
  type Definition,
  type Lemma,
  type Translation,
} from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { buildRegularErSupplement } from "../lib/regular-er-conjugation";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is required to seed the database.");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

type LemmaKey =
  | "beber"
  | "comer"
  | "casa"
  | "onibus"
  | "autocarro"
  | "comoAdverb"
  | "comoConjunction"
  | "drink"
  | "eat"
  | "house"
  | "home"
  | "how"
  | "as";

type LemmaSeed = {
  key: LemmaKey;
  text: string;
  language: Language;
  partOfSpeech: PartOfSpeech;
  gender?: Gender;
  isIrregular?: boolean;
};

type DefinitionSeed = {
  key: string;
  lemmaKey: LemmaKey;
  textEn: string;
  textPt: string;
  order: number;
  usageLabels?: UsageLabel[];
};

type DefinitionExampleSeed = {
  definitionKey: string;
  portuguese: string;
  english: string;
};

type TranslationSeed = {
  sourceLemmaKey: LemmaKey;
  definitionKey: string;
  targetLemmaKey?: LemmaKey;
  text: string;
  language: Language;
  context?: string;
  order?: number;
  usageLabels?: UsageLabel[];
};

type AliasSeed = {
  lemmaKey: LemmaKey;
  term: string;
  language: Language;
  description: string;
};

type ConjugationSeed = {
  lemmaKey: Extract<LemmaKey, "beber" | "comer" | "drink">;
  form: string;
  tense: string;
  mood: string;
  person?: string;
  number?: string;
  description?: string;
};

const normalize = (value: string) =>
  value
    .trim()
    .toLocaleLowerCase("pt")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

const slugify = (text: string, partOfSpeech: PartOfSpeech) =>
  `${normalize(text).replace(/[^a-z0-9]+/g, "-")}-${partOfSpeech.toLocaleLowerCase()}`;

const lemmas: LemmaSeed[] = [
  {
    key: "beber",
    text: "beber",
    language: Language.PT,
    partOfSpeech: PartOfSpeech.VERB,
    isIrregular: false,
  },
  {
    key: "comer",
    text: "comer",
    language: Language.PT,
    partOfSpeech: PartOfSpeech.VERB,
    isIrregular: false,
  },
  {
    key: "casa",
    text: "casa",
    language: Language.PT,
    partOfSpeech: PartOfSpeech.NOUN,
    gender: Gender.FEMININE,
  },
  {
    key: "onibus",
    text: "ônibus",
    language: Language.PT,
    partOfSpeech: PartOfSpeech.NOUN,
    gender: Gender.MASCULINE,
  },
  {
    key: "autocarro",
    text: "autocarro",
    language: Language.PT,
    partOfSpeech: PartOfSpeech.NOUN,
    gender: Gender.MASCULINE,
  },
  {
    key: "comoAdverb",
    text: "como",
    language: Language.PT,
    partOfSpeech: PartOfSpeech.ADVERB,
  },
  {
    key: "comoConjunction",
    text: "como",
    language: Language.PT,
    partOfSpeech: PartOfSpeech.CONJUNCTION,
  },
  {
    key: "drink",
    text: "drink",
    language: Language.EN,
    partOfSpeech: PartOfSpeech.VERB,
    isIrregular: true,
  },
  {
    key: "eat",
    text: "eat",
    language: Language.EN,
    partOfSpeech: PartOfSpeech.VERB,
    isIrregular: true,
  },
  {
    key: "house",
    text: "house",
    language: Language.EN,
    partOfSpeech: PartOfSpeech.NOUN,
  },
  {
    key: "home",
    text: "home",
    language: Language.EN,
    partOfSpeech: PartOfSpeech.NOUN,
  },
  {
    key: "how",
    text: "how",
    language: Language.EN,
    partOfSpeech: PartOfSpeech.ADVERB,
  },
  {
    key: "as",
    text: "as",
    language: Language.EN,
    partOfSpeech: PartOfSpeech.CONJUNCTION,
  },
];

const definitions: DefinitionSeed[] = [
  {
    key: "beber.consume-liquid",
    lemmaKey: "beber",
    textEn: "To take liquid into the mouth and swallow it.",
    textPt: "Levar um líquido à boca e engoli-lo.",
    order: 1,
  },
  {
    key: "beber.consume-alcohol",
    lemmaKey: "beber",
    textEn: "To consume alcoholic beverages, especially habitually.",
    textPt: "Consumir bebidas alcoólicas, especialmente com frequência.",
    order: 2,
  },
  {
    key: "comer.consume-food",
    lemmaKey: "comer",
    textEn: "To consume food; to eat.",
    textPt: "Consumir alimento; alimentar-se.",
    order: 1,
  },
  {
    key: "casa.dwelling",
    lemmaKey: "casa",
    textEn: "A building or place where people live; a house or home.",
    textPt: "Edifício ou lugar onde as pessoas moram; uma residência ou lar.",
    order: 1,
  },
  {
    key: "onibus.passenger-vehicle",
    lemmaKey: "onibus",
    textEn:
      "A large road vehicle that carries passengers, usually along a regular route.",
    textPt:
      "Veículo rodoviário coletivo que transporta passageiros, geralmente seguindo uma rota regular.",
    order: 1,
    usageLabels: [UsageLabel.BRAZIL],
  },
  {
    key: "autocarro.passenger-vehicle",
    lemmaKey: "autocarro",
    textEn:
      "A large road vehicle that carries passengers, usually along a regular route.",
    textPt:
      "Veículo rodoviário coletivo que transporta passageiros, geralmente seguindo uma rota regular.",
    order: 1,
    usageLabels: [UsageLabel.PORTUGAL],
  },
  {
    key: "comoAdverb.manner",
    lemmaKey: "comoAdverb",
    textEn: "In what way or manner; how.",
    textPt: "De que maneira ou modo; como.",
    order: 1,
  },
  {
    key: "comoConjunction.comparison",
    lemmaKey: "comoConjunction",
    textEn: "Used to indicate a comparison, role, or manner; as or like.",
    textPt: "Usado para indicar comparação, função ou modo; como ou tal qual.",
    order: 1,
  },
  {
    key: "drink.consume-liquid",
    lemmaKey: "drink",
    textEn: "To swallow a liquid.",
    textPt: "Engolir um líquido.",
    order: 1,
  },
  {
    key: "eat.consume-food",
    lemmaKey: "eat",
    textEn: "To take food into the body.",
    textPt: "Ingerir alimento.",
    order: 1,
  },
  {
    key: "house.dwelling",
    lemmaKey: "house",
    textEn: "A building for people to live in.",
    textPt: "Edifício destinado à moradia de pessoas.",
    order: 1,
  },
  {
    key: "home.place",
    lemmaKey: "home",
    textEn: "The place where someone lives or feels they belong.",
    textPt: "Lugar onde alguém mora ou sente que pertence.",
    order: 1,
  },
  {
    key: "how.manner",
    lemmaKey: "how",
    textEn: "In what way or by what means.",
    textPt: "De que maneira ou por quais meios.",
    order: 1,
  },
  {
    key: "as.role",
    lemmaKey: "as",
    textEn: "Used to describe a role, function, similarity, or manner.",
    textPt: "Usado para descrever uma função, semelhança ou modo.",
    order: 1,
  },
];

const aliases: AliasSeed[] = [
  {
    lemmaKey: "beber",
    term: "beber",
    language: Language.PT,
    description: "Portuguese verb lemma.",
  },
  {
    lemmaKey: "beber",
    term: "bebo",
    language: Language.PT,
    description: "First-person singular present indicative of beber.",
  },
  {
    lemmaKey: "beber",
    term: "bebe",
    language: Language.PT,
    description:
      "Third-person singular present indicative or informal imperative of beber.",
  },
  {
    lemmaKey: "beber",
    term: "bebemos",
    language: Language.PT,
    description:
      "First-person plural present or preterite indicative of beber.",
  },
  {
    lemmaKey: "comer",
    term: "comer",
    language: Language.PT,
    description: "Portuguese verb lemma.",
  },
  {
    lemmaKey: "comer",
    term: "como",
    language: Language.PT,
    description: "First-person singular present indicative of comer.",
  },
  {
    lemmaKey: "casa",
    term: "casa",
    language: Language.PT,
    description: "Portuguese noun lemma.",
  },
  {
    lemmaKey: "casa",
    term: "casas",
    language: Language.PT,
    description: "Plural form of casa.",
  },
  {
    lemmaKey: "autocarro",
    term: "autocarros",
    language: Language.PT,
    description: "Plural form of autocarro.",
  },
  {
    lemmaKey: "comoAdverb",
    term: "como",
    language: Language.PT,
    description: "Portuguese adverb meaning how.",
  },
  {
    lemmaKey: "comoConjunction",
    term: "como",
    language: Language.PT,
    description: "Portuguese conjunction meaning as or like.",
  },
  {
    lemmaKey: "drink",
    term: "drink",
    language: Language.EN,
    description: "English verb lemma.",
  },
  {
    lemmaKey: "eat",
    term: "eat",
    language: Language.EN,
    description: "English verb lemma.",
  },
  {
    lemmaKey: "house",
    term: "house",
    language: Language.EN,
    description: "English noun lemma.",
  },
  {
    lemmaKey: "home",
    term: "home",
    language: Language.EN,
    description: "English noun lemma.",
  },
  {
    lemmaKey: "how",
    term: "how",
    language: Language.EN,
    description: "English adverb lemma.",
  },
  {
    lemmaKey: "as",
    term: "as",
    language: Language.EN,
    description: "English conjunction lemma.",
  },
];

const translations: TranslationSeed[] = [
  {
    sourceLemmaKey: "beber",
    definitionKey: "beber.consume-liquid",
    targetLemmaKey: "drink",
    text: "drink",
    language: Language.EN,
    context: "for liquids",
  },
  {
    sourceLemmaKey: "beber",
    definitionKey: "beber.consume-alcohol",
    targetLemmaKey: "drink",
    text: "drink",
    language: Language.EN,
    context: "alcohol; often without an object",
  },
  {
    sourceLemmaKey: "comer",
    definitionKey: "comer.consume-food",
    targetLemmaKey: "eat",
    text: "eat",
    language: Language.EN,
  },
  {
    sourceLemmaKey: "casa",
    definitionKey: "casa.dwelling",
    targetLemmaKey: "house",
    text: "house",
    language: Language.EN,
    order: 1,
    context: "a physical building",
  },
  {
    sourceLemmaKey: "casa",
    definitionKey: "casa.dwelling",
    targetLemmaKey: "home",
    text: "home",
    language: Language.EN,
    order: 2,
    context: "the place where someone lives or belongs",
  },
  {
    sourceLemmaKey: "onibus",
    definitionKey: "onibus.passenger-vehicle",
    text: "bus",
    language: Language.EN,
  },
  {
    sourceLemmaKey: "autocarro",
    definitionKey: "autocarro.passenger-vehicle",
    text: "bus",
    language: Language.EN,
  },
  {
    sourceLemmaKey: "comoAdverb",
    definitionKey: "comoAdverb.manner",
    targetLemmaKey: "how",
    text: "how",
    language: Language.EN,
  },
  {
    sourceLemmaKey: "comoConjunction",
    definitionKey: "comoConjunction.comparison",
    targetLemmaKey: "as",
    text: "as",
    language: Language.EN,
  },
  {
    sourceLemmaKey: "drink",
    definitionKey: "drink.consume-liquid",
    targetLemmaKey: "beber",
    text: "beber",
    language: Language.PT,
  },
  {
    sourceLemmaKey: "eat",
    definitionKey: "eat.consume-food",
    targetLemmaKey: "comer",
    text: "comer",
    language: Language.PT,
  },
  {
    sourceLemmaKey: "house",
    definitionKey: "house.dwelling",
    targetLemmaKey: "casa",
    text: "casa",
    language: Language.PT,
  },
  {
    sourceLemmaKey: "home",
    definitionKey: "home.place",
    targetLemmaKey: "casa",
    text: "casa",
    language: Language.PT,
  },
  {
    sourceLemmaKey: "how",
    definitionKey: "how.manner",
    targetLemmaKey: "comoAdverb",
    text: "como",
    language: Language.PT,
  },
  {
    sourceLemmaKey: "as",
    definitionKey: "as.role",
    targetLemmaKey: "comoConjunction",
    text: "como",
    language: Language.PT,
  },
];

const definitionExamples: DefinitionExampleSeed[] = [
  {
    definitionKey: "beber.consume-liquid",
    portuguese: "Eu bebo água de manhã.",
    english: "I drink water in the morning.",
  },
  {
    definitionKey: "beber.consume-alcohol",
    portuguese: "Ele parou de beber no ano passado.",
    english: "He stopped drinking last year.",
  },
  {
    definitionKey: "comer.consume-food",
    portuguese: "Nós comemos arroz no almoço.",
    english: "We eat rice at lunch.",
  },
  {
    definitionKey: "casa.dwelling",
    portuguese: "A casa tem duas janelas.",
    english: "The house has two windows.",
  },
  {
    definitionKey: "casa.dwelling",
    portuguese: "Depois do trabalho, volto para casa.",
    english: "After work, I return home.",
  },
  {
    definitionKey: "onibus.passenger-vehicle",
    portuguese: "Eu pego o ônibus para o trabalho todos os dias.",
    english: "I take the bus to work every day.",
  },
  {
    definitionKey: "autocarro.passenger-vehicle",
    portuguese: "Apanho o autocarro para o trabalho todos os dias.",
    english: "I take the bus to work every day.",
  },
  {
    definitionKey: "comoAdverb.manner",
    portuguese: "Como você aprendeu português?",
    english: "How did you learn Portuguese?",
  },
  {
    definitionKey: "comoConjunction.comparison",
    portuguese: "Ela trabalha como professora.",
    english: "She works as a teacher.",
  },
  {
    definitionKey: "drink.consume-liquid",
    portuguese: "Eles bebem café todos os dias.",
    english: "They drink coffee every day.",
  },
  {
    definitionKey: "eat.consume-food",
    portuguese: "Quero comer uma maçã.",
    english: "I want to eat an apple.",
  },
  {
    definitionKey: "house.dwelling",
    portuguese: "A casa fica perto da escola.",
    english: "The house is near the school.",
  },
  {
    definitionKey: "home.place",
    portuguese: "Minha casa é tranquila.",
    english: "My home is quiet.",
  },
  {
    definitionKey: "how.manner",
    portuguese: "Como funciona este aplicativo?",
    english: "How does this app work?",
  },
  {
    definitionKey: "as.role",
    portuguese: "Usei a mesa como escritório.",
    english: "I used the table as a desk.",
  },
];

const beberConjugations: ConjugationSeed[] = [
  {
    lemmaKey: "beber",
    form: "bebo",
    mood: "indicative",
    tense: "present",
    person: "first",
    number: "singular",
    description: "eu bebo",
  },
  {
    lemmaKey: "beber",
    form: "bebes",
    mood: "indicative",
    tense: "present",
    person: "second",
    number: "singular",
    description: "tu bebes",
  },
  {
    lemmaKey: "beber",
    form: "bebe",
    mood: "indicative",
    tense: "present",
    person: "third",
    number: "singular",
    description: "ele/ela/você bebe",
  },
  {
    lemmaKey: "beber",
    form: "bebemos",
    mood: "indicative",
    tense: "present",
    person: "first",
    number: "plural",
    description: "nós bebemos",
  },
  {
    lemmaKey: "beber",
    form: "bebéis",
    mood: "indicative",
    tense: "present",
    person: "second",
    number: "plural",
    description: "vós bebéis",
  },
  {
    lemmaKey: "beber",
    form: "bebem",
    mood: "indicative",
    tense: "present",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês bebem",
  },
  {
    lemmaKey: "beber",
    form: "bebi",
    mood: "indicative",
    tense: "preterite",
    person: "first",
    number: "singular",
    description: "eu bebi",
  },
  {
    lemmaKey: "beber",
    form: "bebeste",
    mood: "indicative",
    tense: "preterite",
    person: "second",
    number: "singular",
    description: "tu bebeste",
  },
  {
    lemmaKey: "beber",
    form: "bebeu",
    mood: "indicative",
    tense: "preterite",
    person: "third",
    number: "singular",
    description: "ele/ela/você bebeu",
  },
  {
    lemmaKey: "beber",
    form: "bebemos",
    mood: "indicative",
    tense: "preterite",
    person: "first",
    number: "plural",
    description: "nós bebemos",
  },
  {
    lemmaKey: "beber",
    form: "bebestes",
    mood: "indicative",
    tense: "preterite",
    person: "second",
    number: "plural",
    description: "vós bebestes",
  },
  {
    lemmaKey: "beber",
    form: "beberam",
    mood: "indicative",
    tense: "preterite",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês beberam",
  },
  {
    lemmaKey: "beber",
    form: "bebia",
    mood: "indicative",
    tense: "imperfect",
    person: "first",
    number: "singular",
    description: "eu bebia",
  },
  {
    lemmaKey: "beber",
    form: "bebias",
    mood: "indicative",
    tense: "imperfect",
    person: "second",
    number: "singular",
    description: "tu bebias",
  },
  {
    lemmaKey: "beber",
    form: "bebia",
    mood: "indicative",
    tense: "imperfect",
    person: "third",
    number: "singular",
    description: "ele/ela/você bebia",
  },
  {
    lemmaKey: "beber",
    form: "bebíamos",
    mood: "indicative",
    tense: "imperfect",
    person: "first",
    number: "plural",
    description: "nós bebíamos",
  },
  {
    lemmaKey: "beber",
    form: "bebíeis",
    mood: "indicative",
    tense: "imperfect",
    person: "second",
    number: "plural",
    description: "vós bebíeis",
  },
  {
    lemmaKey: "beber",
    form: "bebiam",
    mood: "indicative",
    tense: "imperfect",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês bebiam",
  },
  {
    lemmaKey: "beber",
    form: "beberei",
    mood: "indicative",
    tense: "future",
    person: "first",
    number: "singular",
    description: "eu beberei",
  },
  {
    lemmaKey: "beber",
    form: "beberás",
    mood: "indicative",
    tense: "future",
    person: "second",
    number: "singular",
    description: "tu beberás",
  },
  {
    lemmaKey: "beber",
    form: "beberá",
    mood: "indicative",
    tense: "future",
    person: "third",
    number: "singular",
    description: "ele/ela/você beberá",
  },
  {
    lemmaKey: "beber",
    form: "beberemos",
    mood: "indicative",
    tense: "future",
    person: "first",
    number: "plural",
    description: "nós beberemos",
  },
  {
    lemmaKey: "beber",
    form: "bebereis",
    mood: "indicative",
    tense: "future",
    person: "second",
    number: "plural",
    description: "vós bebereis",
  },
  {
    lemmaKey: "beber",
    form: "beberão",
    mood: "indicative",
    tense: "future",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês beberão",
  },
  {
    lemmaKey: "beber",
    form: "beba",
    mood: "subjunctive",
    tense: "present",
    person: "first",
    number: "singular",
    description: "que eu beba",
  },
  {
    lemmaKey: "beber",
    form: "bebas",
    mood: "subjunctive",
    tense: "present",
    person: "second",
    number: "singular",
    description: "que tu bebas",
  },
  {
    lemmaKey: "beber",
    form: "beba",
    mood: "subjunctive",
    tense: "present",
    person: "third",
    number: "singular",
    description: "que ele/ela/você beba",
  },
  {
    lemmaKey: "beber",
    form: "bebamos",
    mood: "subjunctive",
    tense: "present",
    person: "first",
    number: "plural",
    description: "que nós bebamos",
  },
  {
    lemmaKey: "beber",
    form: "bebais",
    mood: "subjunctive",
    tense: "present",
    person: "second",
    number: "plural",
    description: "que vós bebais",
  },
  {
    lemmaKey: "beber",
    form: "bebam",
    mood: "subjunctive",
    tense: "present",
    person: "third",
    number: "plural",
    description: "que eles/elas/vocês bebam",
  },
  {
    lemmaKey: "beber",
    form: "bebe",
    mood: "imperative",
    tense: "affirmative",
    person: "second",
    number: "singular",
    description: "bebe tu",
  },
  {
    lemmaKey: "beber",
    form: "beba",
    mood: "imperative",
    tense: "affirmative",
    person: "third",
    number: "singular",
    description: "beba você",
  },
  {
    lemmaKey: "beber",
    form: "bebamos",
    mood: "imperative",
    tense: "affirmative",
    person: "first",
    number: "plural",
    description: "bebamos nós",
  },
  {
    lemmaKey: "beber",
    form: "bebei",
    mood: "imperative",
    tense: "affirmative",
    person: "second",
    number: "plural",
    description: "bebei vós",
  },
  {
    lemmaKey: "beber",
    form: "bebam",
    mood: "imperative",
    tense: "affirmative",
    person: "third",
    number: "plural",
    description: "bebam vocês",
  },
];

const comerConjugations: ConjugationSeed[] = [
  {
    lemmaKey: "comer",
    form: "como",
    mood: "indicative",
    tense: "present",
    person: "first",
    number: "singular",
    description: "eu como",
  },
  {
    lemmaKey: "comer",
    form: "comes",
    mood: "indicative",
    tense: "present",
    person: "second",
    number: "singular",
    description: "tu comes",
  },
  {
    lemmaKey: "comer",
    form: "come",
    mood: "indicative",
    tense: "present",
    person: "third",
    number: "singular",
    description: "ele/ela/você come",
  },
  {
    lemmaKey: "comer",
    form: "comemos",
    mood: "indicative",
    tense: "present",
    person: "first",
    number: "plural",
    description: "nós comemos",
  },
  {
    lemmaKey: "comer",
    form: "comeis",
    mood: "indicative",
    tense: "present",
    person: "second",
    number: "plural",
    description: "vós comeis",
  },
  {
    lemmaKey: "comer",
    form: "comem",
    mood: "indicative",
    tense: "present",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês comem",
  },
  {
    lemmaKey: "comer",
    form: "comi",
    mood: "indicative",
    tense: "preterite",
    person: "first",
    number: "singular",
    description: "eu comi",
  },
  {
    lemmaKey: "comer",
    form: "comeste",
    mood: "indicative",
    tense: "preterite",
    person: "second",
    number: "singular",
    description: "tu comeste",
  },
  {
    lemmaKey: "comer",
    form: "comeu",
    mood: "indicative",
    tense: "preterite",
    person: "third",
    number: "singular",
    description: "ele/ela/você comeu",
  },
  {
    lemmaKey: "comer",
    form: "comemos",
    mood: "indicative",
    tense: "preterite",
    person: "first",
    number: "plural",
    description: "nós comemos",
  },
  {
    lemmaKey: "comer",
    form: "comestes",
    mood: "indicative",
    tense: "preterite",
    person: "second",
    number: "plural",
    description: "vós comestes",
  },
  {
    lemmaKey: "comer",
    form: "comeram",
    mood: "indicative",
    tense: "preterite",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês comeram",
  },
  {
    lemmaKey: "comer",
    form: "comia",
    mood: "indicative",
    tense: "imperfect",
    person: "first",
    number: "singular",
    description: "eu comia",
  },
  {
    lemmaKey: "comer",
    form: "comias",
    mood: "indicative",
    tense: "imperfect",
    person: "second",
    number: "singular",
    description: "tu comias",
  },
  {
    lemmaKey: "comer",
    form: "comia",
    mood: "indicative",
    tense: "imperfect",
    person: "third",
    number: "singular",
    description: "ele/ela/você comia",
  },
  {
    lemmaKey: "comer",
    form: "comíamos",
    mood: "indicative",
    tense: "imperfect",
    person: "first",
    number: "plural",
    description: "nós comíamos",
  },
  {
    lemmaKey: "comer",
    form: "comíeis",
    mood: "indicative",
    tense: "imperfect",
    person: "second",
    number: "plural",
    description: "vós comíeis",
  },
  {
    lemmaKey: "comer",
    form: "comiam",
    mood: "indicative",
    tense: "imperfect",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês comiam",
  },
  {
    lemmaKey: "comer",
    form: "comerei",
    mood: "indicative",
    tense: "future",
    person: "first",
    number: "singular",
    description: "eu comerei",
  },
  {
    lemmaKey: "comer",
    form: "comerás",
    mood: "indicative",
    tense: "future",
    person: "second",
    number: "singular",
    description: "tu comerás",
  },
  {
    lemmaKey: "comer",
    form: "comerá",
    mood: "indicative",
    tense: "future",
    person: "third",
    number: "singular",
    description: "ele/ela/você comerá",
  },
  {
    lemmaKey: "comer",
    form: "comeremos",
    mood: "indicative",
    tense: "future",
    person: "first",
    number: "plural",
    description: "nós comeremos",
  },
  {
    lemmaKey: "comer",
    form: "comereis",
    mood: "indicative",
    tense: "future",
    person: "second",
    number: "plural",
    description: "vós comereis",
  },
  {
    lemmaKey: "comer",
    form: "comerão",
    mood: "indicative",
    tense: "future",
    person: "third",
    number: "plural",
    description: "eles/elas/vocês comerão",
  },
  {
    lemmaKey: "comer",
    form: "coma",
    mood: "subjunctive",
    tense: "present",
    person: "first",
    number: "singular",
    description: "que eu coma",
  },
  {
    lemmaKey: "comer",
    form: "comas",
    mood: "subjunctive",
    tense: "present",
    person: "second",
    number: "singular",
    description: "que tu comas",
  },
  {
    lemmaKey: "comer",
    form: "coma",
    mood: "subjunctive",
    tense: "present",
    person: "third",
    number: "singular",
    description: "que ele/ela/você coma",
  },
  {
    lemmaKey: "comer",
    form: "comamos",
    mood: "subjunctive",
    tense: "present",
    person: "first",
    number: "plural",
    description: "que nós comamos",
  },
  {
    lemmaKey: "comer",
    form: "comais",
    mood: "subjunctive",
    tense: "present",
    person: "second",
    number: "plural",
    description: "que vós comais",
  },
  {
    lemmaKey: "comer",
    form: "comam",
    mood: "subjunctive",
    tense: "present",
    person: "third",
    number: "plural",
    description: "que eles/elas/vocês comam",
  },
  {
    lemmaKey: "comer",
    form: "come",
    mood: "imperative",
    tense: "affirmative",
    person: "second",
    number: "singular",
    description: "come tu",
  },
  {
    lemmaKey: "comer",
    form: "coma",
    mood: "imperative",
    tense: "affirmative",
    person: "third",
    number: "singular",
    description: "coma você",
  },
  {
    lemmaKey: "comer",
    form: "comamos",
    mood: "imperative",
    tense: "affirmative",
    person: "first",
    number: "plural",
    description: "comamos nós",
  },
  {
    lemmaKey: "comer",
    form: "comei",
    mood: "imperative",
    tense: "affirmative",
    person: "second",
    number: "plural",
    description: "comei vós",
  },
  {
    lemmaKey: "comer",
    form: "comam",
    mood: "imperative",
    tense: "affirmative",
    person: "third",
    number: "plural",
    description: "comam vocês",
  },
];

const supplementalConjugations: ConjugationSeed[] = [
  ...buildRegularErSupplement("beber").map((conjugation) => ({
    lemmaKey: "beber" as const,
    ...conjugation,
  })),
  ...buildRegularErSupplement("comer").map((conjugation) => ({
    lemmaKey: "comer" as const,
    ...conjugation,
  })),
];

const drinkConjugations: ConjugationSeed[] = [
  {
    lemmaKey: "drink",
    form: "drink",
    mood: "infinitive",
    tense: "impersonal",
  },
  {
    lemmaKey: "drink",
    form: "drinks",
    mood: "indicative",
    tense: "present",
    person: "third",
    number: "singular",
    description: "third-person singular present indicative",
  },
  {
    lemmaKey: "drink",
    form: "drank",
    mood: "indicative",
    tense: "past",
    description: "simple past",
  },
  {
    lemmaKey: "drink",
    form: "drinking",
    mood: "gerund",
    tense: "present",
  },
  {
    lemmaKey: "drink",
    form: "drunk",
    mood: "participle",
    tense: "past",
  },
];

async function resetSeedData() {
  const conflicts = await prisma.lemma.findMany({
    where: {
      OR: lemmas.map((lemma) => ({
        text: lemma.text,
        language: lemma.language,
        partOfSpeech: lemma.partOfSpeech,
        id: { not: seedLemmaId(lemma.key) },
      })),
    },
    select: { text: true, language: true, partOfSpeech: true },
  });

  if (conflicts.length > 0) {
    throw new Error(
      `Cannot seed over existing dictionary entries: ${conflicts
        .map((lemma) => `${lemma.language}:${lemma.text}:${lemma.partOfSpeech}`)
        .join(", ")}. Use a separate empty database for seed fixtures.`,
    );
  }

  await prisma.lemma.deleteMany({
    where: {
      id: { in: lemmas.map((lemma) => seedLemmaId(lemma.key)) },
    },
  });
}

function seedLemmaId(key: LemmaKey) {
  return `initial-dictionary-seed:${key}`;
}

async function createLemmas() {
  const created = new Map<LemmaKey, Lemma>();

  for (const lemma of lemmas) {
    const createdLemma = await prisma.lemma.create({
      data: {
        id: seedLemmaId(lemma.key),
        text: lemma.text,
        normalizedText: normalize(lemma.text),
        language: lemma.language,
        partOfSpeech: lemma.partOfSpeech,
        slug: slugify(lemma.text, lemma.partOfSpeech),
        gender: lemma.gender,
        isIrregular: lemma.isIrregular,
      },
    });

    created.set(lemma.key, createdLemma);
  }

  return created;
}

async function createDefinitions(lemmaByKey: Map<LemmaKey, Lemma>) {
  const created = new Map<string, Definition>();

  for (const definition of definitions) {
    const lemma = lemmaByKey.get(definition.lemmaKey);
    const examples = definitionExamples.filter(
      (example) => example.definitionKey === definition.key,
    );

    if (!lemma) {
      throw new Error(`Missing lemma for definition ${definition.key}.`);
    }
    if (examples.length === 0) {
      throw new Error(`Missing example for definition ${definition.key}.`);
    }

    const createdDefinition = await prisma.definition.create({
      data: {
        lemmaId: lemma.id,
        textEn: definition.textEn,
        textPt: definition.textPt,
        order: definition.order,
        usageLabels: definition.usageLabels ?? [],
        examples: {
          create: examples.map((example) => ({
            portuguese: example.portuguese,
            normalizedPortuguese: normalize(example.portuguese),
            english: example.english,
            normalizedEnglish: normalize(example.english),
          })),
        },
      },
    });

    created.set(definition.key, createdDefinition);
  }

  return created;
}

async function createAliases(lemmaByKey: Map<LemmaKey, Lemma>) {
  for (const alias of aliases) {
    const lemma = lemmaByKey.get(alias.lemmaKey);

    if (!lemma) {
      throw new Error(`Missing lemma for alias ${alias.term}.`);
    }

    await prisma.searchAlias.create({
      data: {
        term: alias.term,
        normalizedTerm: normalize(alias.term),
        language: alias.language,
        description: alias.description,
        lemmaId: lemma.id,
      },
    });
  }
}

async function createTranslations(
  lemmaByKey: Map<LemmaKey, Lemma>,
  definitionByKey: Map<string, Definition>,
) {
  const created: Translation[] = [];

  for (const translation of translations) {
    const sourceLemma = lemmaByKey.get(translation.sourceLemmaKey);
    const definition = definitionByKey.get(translation.definitionKey);
    const targetLemma = translation.targetLemmaKey
      ? lemmaByKey.get(translation.targetLemmaKey)
      : undefined;

    if (!sourceLemma) {
      throw new Error(
        `Missing source lemma for translation ${translation.text}.`,
      );
    }

    if (!definition) {
      throw new Error(
        `Missing definition for translation ${translation.text}.`,
      );
    }

    if (translation.targetLemmaKey && !targetLemma) {
      throw new Error(`Missing target lemma ${translation.targetLemmaKey}.`);
    }

    const createdTranslation = await prisma.translation.create({
      data: {
        sourceLemmaId: sourceLemma.id,
        definitionId: definition.id,
        targetLemmaId: targetLemma?.id,
        text: translation.text,
        normalizedText: normalize(translation.text),
        language: translation.language,
        context: translation.context,
        order: translation.order ?? 1,
        usageLabels: translation.usageLabels ?? [],
      },
    });

    created.push(createdTranslation);
  }

  return created;
}

async function createConjugations(lemmaByKey: Map<LemmaKey, Lemma>) {
  for (const conjugation of [
    ...beberConjugations,
    ...comerConjugations,
    ...supplementalConjugations,
    ...drinkConjugations,
  ]) {
    const lemma = lemmaByKey.get(conjugation.lemmaKey);

    if (!lemma) {
      throw new Error(`Missing lemma for conjugation ${conjugation.form}.`);
    }

    await prisma.conjugationForm.create({
      data: {
        lemmaId: lemma.id,
        form: conjugation.form,
        normalizedForm: normalize(conjugation.form),
        tense: conjugation.tense,
        mood: conjugation.mood,
        person: conjugation.person,
        number: conjugation.number,
        description: conjugation.description,
      },
    });
  }
}

async function main() {
  await prisma.$connect();

  await resetSeedData();

  const lemmaByKey = await createLemmas();
  const definitionByKey = await createDefinitions(lemmaByKey);

  await createAliases(lemmaByKey);
  await createTranslations(lemmaByKey, definitionByKey);
  await createConjugations(lemmaByKey);

  console.info(
    `Seeded ${lemmas.length} lemmas, ${definitions.length} definitions, ${translations.length} translations, ${aliases.length} search aliases, and ${
      beberConjugations.length +
      comerConjugations.length +
      supplementalConjugations.length +
      drinkConjugations.length
    } conjugation forms.`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
