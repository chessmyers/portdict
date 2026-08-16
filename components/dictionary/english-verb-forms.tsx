import type { ConjugationForm, Lemma } from "@prisma/client";
import { BookOpenCheck } from "lucide-react";
import {
  VerbFormCard,
  VerbFormText,
} from "@/components/dictionary/verb-form-card";
import { getEnglishPrincipalParts } from "@/lib/lemma-detail";

type EnglishVerbFormsProps = {
  lemma: Lemma & {
    conjugations: ConjugationForm[];
  };
};

export default function EnglishVerbForms({ lemma }: EnglishVerbFormsProps) {
  const principalParts = getEnglishPrincipalParts(lemma.conjugations);
  const forms = [
    { label: "Base form", form: principalParts.base ?? lemma.text },
    {
      label: "Third-person singular",
      form: principalParts.thirdPersonSingular,
    },
    { label: "Simple past", form: principalParts.simplePast },
    { label: "Past participle", form: principalParts.pastParticiple },
    { label: "Present participle", form: principalParts.presentParticiple },
  ];

  return (
    <VerbFormCard
      title="Principal parts"
      subtitle="English verb forms"
      icon={BookOpenCheck}
      iconClassName="text-primary"
    >
      <dl className="grid flex-1 grid-cols-1 gap-px bg-border sm:grid-cols-2 lg:grid-cols-5">
        {forms.map(({ label, form }) => (
          <div key={label} className="bg-card px-4 py-3">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              {label}
            </dt>
            <dd className="mt-1 font-serif text-xl text-card-foreground">
              <VerbFormText form={form} stem={lemma.text} />
            </dd>
          </div>
        ))}
      </dl>
    </VerbFormCard>
  );
}
