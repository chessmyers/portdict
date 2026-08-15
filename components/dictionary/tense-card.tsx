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
    <div className="group flex h-full flex-col rounded-xl border border-border bg-card transition-colors hover:border-primary/40">
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-serif text-lg leading-tight text-card-foreground">
              {name}
            </h3>
            <p className="mt-0.5 text-xs text-primary">{english}</p>
          </div>
          <TenseIcon
            aria-hidden="true"
            className={`mt-0.5 size-8 shrink-0 ${tenseIcon.className}`}
            strokeWidth={1.75}
          />
        </div>
      </div>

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
                  <FormText form={conjugation?.form ?? "—"} stem={stem} />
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
              <FormText form={conjugation.form} stem={stem} />
            </li>
          ))}
        </ul>
      )}

      {guideHref ? (
        <div className="border-t border-border px-4 py-3">
          <Link
            href={guideHref}
            aria-label={`Learn how to use ${name}`}
            className="inline-flex rounded-sm text-xs font-semibold text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            Learn how to use this form →
          </Link>
        </div>
      ) : null}
    </div>
  );
}

function FormText({ form, stem }: { form: string; stem: string }) {
  if (form === "—") {
    return <span className="text-muted-foreground/50">—</span>;
  }

  const [particle, word] = form.includes(" ")
    ? form.split(/ (.+)/)
    : ["", form];

  if (word.toLocaleLowerCase().startsWith(stem.toLocaleLowerCase())) {
    const root = word.slice(0, stem.length);
    const ending = word.slice(stem.length);

    return (
      <span>
        {particle ? (
          <span className="text-muted-foreground">{particle} </span>
        ) : null}
        <span>{root}</span>
        <span className="text-accent-foreground">{ending}</span>
      </span>
    );
  }

  return <span>{form}</span>;
}

function getTenseLabel(tense: string) {
  const fallbackLabel = formatFallbackLabel(tense);

  return TENSE_LABELS[tense] ?? [fallbackLabel, fallbackLabel];
}

function formatFallbackLabel(value: string) {
  return value
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toLocaleUpperCase() + word.slice(1))
    .join(" ");
}
