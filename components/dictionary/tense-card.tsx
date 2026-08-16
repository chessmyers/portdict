import type { ConjugationForm } from "@prisma/client";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CloudRain,
  History,
  InfinityIcon,
  Send,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { getConjugationGuideHref } from "@/lib/grammar/guides";
import { formatLabelFromKey } from "@/lib/dictionary/formatters";
import {
  VerbFormCard,
  VerbFormText,
} from "@/components/dictionary/verb-form-card";

const TENSE_LABELS: Record<string, readonly [string, string]> = {
  affirmative: ["Afirmativo", "Affirmative"],
  future: ["Futuro", "Future"],
  impersonal: ["Impessoal", "Impersonal"],
  imperfect: ["Imperfeito", "Imperfect"],
  negative: ["Negativo", "Negative"],
  past: ["Passado", "Past"],
  personal: ["Pessoal", "Personal"],
  pluperfect: ["Mais-que-perfeito", "Pluperfect"],
  present: ["Presente", "Present"],
  preterite: ["Pretérito perfeito", "Preterite"],
};

const TENSE_ICONS: Record<
  string,
  { icon: LucideIcon; className: string }
> = {
  affirmative: { icon: CheckCircle2, className: "text-primary" },
  future: { icon: Send, className: "text-info" },
  impersonal: { icon: InfinityIcon, className: "text-primary" },
  imperfect: { icon: CloudRain, className: "text-info" },
  negative: { icon: Ban, className: "text-destructive" },
  past: { icon: Clock3, className: "text-warning" },
  personal: { icon: Users, className: "text-primary" },
  pluperfect: { icon: History, className: "text-primary" },
  present: { icon: Sun, className: "text-primary" },
  preterite: {
    icon: CalendarDays,
    className: "text-warning",
  },
};

const PERSON_ROWS = [
  { person: "first", number: "singular", pronoun: "eu" },
  { person: "second", number: "singular", pronoun: "tu" },
  { person: "third", number: "singular", pronoun: "ele/ela/você" },
  { person: "first", number: "plural", pronoun: "nós" },
  { person: "second", number: "plural", pronoun: "vós" },
  { person: "third", number: "plural", pronoun: "eles/elas/vocês" },
] as const;

type TenseCardProps = {
  mood: string;
  tense: string;
  conjugations: ConjugationForm[];
  stem: string;
};

export function TenseCard({
  mood,
  tense,
  conjugations,
  stem,
}: TenseCardProps) {
  const [name, english] = getTenseLabel(tense);
  const guideHref = getConjugationGuideHref(mood, tense);
  const tenseIcon = TENSE_ICONS[tense] ?? {
    icon: Clock3,
    className: "text-primary",
  };
  const TenseIcon = tenseIcon.icon;
  const hasPersonalForms = conjugations.some(
    ({ person, number }) => person && number,
  );

  return (
    <VerbFormCard
      title={name}
      subtitle={english}
      icon={TenseIcon}
      iconClassName={tenseIcon.className}
      footer={
        guideHref ? (
          <Link
            href={guideHref}
            aria-label={`Learn how to use ${name}`}
            className="inline-flex rounded-sm text-xs font-semibold text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Learn how to use this form →
          </Link>
        ) : null
      }
    >
      {hasPersonalForms ? (
        <dl className="flex-1 divide-y divide-border/60">
          {PERSON_ROWS.map((personRow) => {
            const conjugation = conjugations.find(
              ({ person, number }) =>
                person === personRow.person && number === personRow.number,
            );

            return (
              <div
                key={`${personRow.person}:${personRow.number}`}
                className="flex items-baseline justify-between gap-3 px-4 py-2"
              >
                <dt className="flex min-w-0 items-baseline gap-1.5">
                  <span className="truncate text-sm text-muted-foreground">
                    {personRow.pronoun}
                  </span>
                </dt>
                <dd className="shrink-0 text-right font-medium tracking-tight text-card-foreground tabular-nums">
                  <VerbFormText form={conjugation?.form} stem={stem} />
                </dd>
              </div>
            );
          })}
        </dl>
      ) : (
        <ul className="flex-1 divide-y divide-border/60">
          {conjugations.map((conjugation) => (
            <li
              key={conjugation.id}
              className="px-4 py-3 text-right font-medium tracking-tight text-card-foreground"
            >
              <VerbFormText form={conjugation.form} stem={stem} />
            </li>
          ))}
        </ul>
      )}

    </VerbFormCard>
  );
}

function getTenseLabel(tense: string) {
  const fallbackLabel = formatLabelFromKey(tense);

  return TENSE_LABELS[tense] ?? [fallbackLabel, fallbackLabel];
}
