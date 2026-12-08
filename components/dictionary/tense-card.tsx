import { Popover } from "@base-ui/react/popover";
import type { ConjugationForm, PortugueseUsageRegion } from "@prisma/client";
import {
  Ban,
  CalendarDays,
  CheckCircle2,
  Clock3,
  CloudRain,
  History,
  Info,
  InfinityIcon,
  Send,
  Sun,
  Users,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { getConjugationGuideHref } from "@/lib/grammar/guides";
import { formatLabelFromKey } from "@/lib/dictionary/formatters";
import type { PronunciationLocale, PronunciationUrls } from "@/lib/dictionary/pronunciation";
import {
  VerbFormCard,
  VerbFormText,
} from "@/components/dictionary/verb-form-card";
import { PronunciationPopover } from "@/components/dictionary/pronunciation-popover";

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

const REGION_LABELS: Record<PortugueseUsageRegion, string> = {
  BRAZIL: "Brazil",
  PORTUGAL: "Portugal",
};

const PRONUNCIATION_LOCALES_BY_REGION: Record<PortugueseUsageRegion, PronunciationLocale> = {
  BRAZIL: "pt-BR",
  PORTUGAL: "pt-PT",
};

type TenseCardProps = {
  mood: string;
  tense: string;
  conjugations: ConjugationForm[];
  stem: string;
  matchedConjugationIds?: ReadonlySet<string>;
  pronunciationByConjugationId?: Partial<Record<string, PronunciationUrls>>;
};

export function TenseCard({
  mood,
  tense,
  conjugations,
  stem,
  matchedConjugationIds,
  pronunciationByConjugationId,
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
            const isFirstPersonSingularImperative =
              mood === "imperative" &&
              personRow.person === "first" &&
              personRow.number === "singular";
            const matchingConjugations = conjugations.filter(
              ({ person, number }) =>
                person === personRow.person && number === personRow.number,
            );
            const variants = matchingConjugations.map((conjugation) => ({
              conjugation,
              preteriteUsageRegion: inferPreteriteUsageRegion(conjugation, matchingConjugations),
            }));
            const hasPreteriteSpellingVariants = variants.some(
              ({ preteriteUsageRegion }) => preteriteUsageRegion !== null,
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
                <dd className="flex min-w-0 items-center gap-1.5 text-right font-medium tracking-tight text-card-foreground tabular-nums">
                  <div className="flex min-w-0 flex-col gap-1">
                    {isFirstPersonSingularImperative ? (
                      <ConjugationInfo
                        triggerLabel="Why there is no imperative form for eu"
                        popupLabel="First-person singular imperative"
                        description="The imperative addresses a listener, so Portuguese has no imperative form for eu (I)."
                        showDash
                      />
                    ) : variants.length ? (
                      variants.map(({ conjugation, preteriteUsageRegion }) => (
                        <ConjugationVariant
                          key={conjugation.id}
                          conjugation={conjugation}
                          usageRegion={conjugation.usageRegion ?? preteriteUsageRegion}
                          stem={stem}
                          isSearchedForm={matchedConjugationIds?.has(conjugation.id)}
                          pronunciationUrls={pronunciationByConjugationId?.[conjugation.id]}
                          playMatchingAccent={preteriteUsageRegion !== null}
                        />
                      ))
                    ) : (
                      <VerbFormText form={null} stem={stem} />
                    )}
                  </div>
                  {hasPreteriteSpellingVariants && (
                    <ConjugationInfo
                      triggerLabel="Why are there two spellings?"
                      popupLabel="Preterite spelling variants"
                      description="Both spellings are valid for the past tense. In Brazil, -amos is usual. In Portugal, -ámos is common and helps distinguish the past from the present. The accent is optional."
                      openOnHover
                    />
                  )}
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
              <ConjugationVariant
                conjugation={conjugation}
                stem={stem}
                isSearchedForm={matchedConjugationIds?.has(conjugation.id)}
                pronunciationUrls={pronunciationByConjugationId?.[conjugation.id]}
              />
            </li>
          ))}
        </ul>
      )}

    </VerbFormCard>
  );
}

function inferPreteriteUsageRegion(
  conjugation: ConjugationForm,
  alternatives: readonly ConjugationForm[],
): PortugueseUsageRegion | null {
  const { form, isDefective, mood, tense, person, number } = conjugation;
  if (
    isDefective || mood !== "indicative" || tense !== "preterite" ||
    person !== "first" || number !== "plural"
  ) {
    return null;
  }

  const ending = form.match(/[aá]mos$/u)?.[0];
  if (!ending) return null;

  const isAccented = ending === "ámos";
  const otherSpelling = form.slice(0, -ending.length) + (isAccented ? "amos" : "ámos");
  const hasOtherSpelling = alternatives.some(
    (alternative) => !alternative.isDefective && alternative.form === otherSpelling,
  );
  if (!hasOtherSpelling) return null;

  return isAccented ? "PORTUGAL" : "BRAZIL";
}

function ConjugationVariant({
  conjugation,
  usageRegion = conjugation.usageRegion,
  stem,
  isSearchedForm = false,
  pronunciationUrls,
  playMatchingAccent = false,
}: {
  conjugation: ConjugationForm;
  usageRegion?: PortugueseUsageRegion | null;
  stem: string;
  isSearchedForm?: boolean;
  pronunciationUrls?: PronunciationUrls;
  playMatchingAccent?: boolean;
}) {
  const highlight = isSearchedForm && !conjugation.isDefective;
  const pronunciationLocale = playMatchingAccent && usageRegion
    ? PRONUNCIATION_LOCALES_BY_REGION[usageRegion]
    : undefined;

  return (
    <div className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-1">
      <span
        data-searched-form={highlight ? "true" : undefined}
        className={`min-w-0 break-words ${
          highlight ? "rounded-sm bg-primary/10 px-1 py-0.5 ring-1 ring-primary/30" : ""
        }`}
      >
        {conjugation.isDefective ? (
          <ConjugationInfo
            triggerLabel="About this defective form"
            popupLabel="Defective form"
            description="This form is unused because the verb is defective."
            showDash
          >
            <Link
              href="/grammar/conjugation-tables#defective-verbs"
              className="mt-2 inline-block rounded-sm font-medium text-accent-foreground underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              About defective verbs
            </Link>
          </ConjugationInfo>
        ) : pronunciationUrls ? (
          <PronunciationPopover
            spelling={conjugation.form}
            urls={pronunciationUrls}
            locale={pronunciationLocale}
            className="text-right"
          >
            <VerbFormText form={conjugation.form} stem={stem} />
          </PronunciationPopover>
        ) : (
          <VerbFormText form={conjugation.form} stem={stem} />
        )}
        {highlight ? <span className="sr-only">(searched form)</span> : null}
      </span>
      {usageRegion ? (
        <span className="text-xs font-normal tracking-normal text-muted-foreground">
          ({REGION_LABELS[usageRegion]})
        </span>
      ) : null}
    </div>
  );
}

function ConjugationInfo({
  triggerLabel,
  popupLabel,
  description,
  children,
  openOnHover,
  showDash,
}: {
  triggerLabel: string;
  popupLabel: string;
  description: string;
  children?: ReactNode;
  openOnHover?: boolean;
  showDash?: boolean;
}) {
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 align-middle text-muted-foreground">
      {showDash && (
        <span aria-hidden="true" className="text-[1.75rem] font-normal leading-6">—</span>
      )}
      <Popover.Root>
        <Popover.Trigger
          aria-label={triggerLabel}
          openOnHover={openOnHover}
          className="inline-flex size-5 items-center justify-center rounded-sm hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <Info aria-hidden="true" className="size-3.5" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Positioner side="top" align="end" sideOffset={6} className="z-50">
            <Popover.Popup
              aria-label={popupLabel}
              className="w-52 max-w-[calc(100vw-2rem)] rounded-md border border-border bg-popover px-3 py-2 text-left text-sm font-normal leading-snug tracking-normal text-popover-foreground shadow-md"
            >
              <Popover.Description>{description}</Popover.Description>
              {children}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </span>
  );
}

function getTenseLabel(tense: string) {
  const fallbackLabel = formatLabelFromKey(tense);

  return TENSE_LABELS[tense] ?? [fallbackLabel, fallbackLabel];
}
