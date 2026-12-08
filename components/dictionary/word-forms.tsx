import { Language } from "@prisma/client";
import Link from "next/link";
import { PronunciationPopover } from "@/components/dictionary/pronunciation-popover";
import { getPronunciationUrls } from "@/lib/dictionary/pronunciation";
import { WORD_FORM_GUIDE_HREFS } from "@/lib/grammar/guides";
import {
  findSearchedForms,
  FORM_GENDER_LABELS,
  FORM_NUMBER_LABELS,
  groupWordForms,
  type WordForm,
} from "@/lib/dictionary/word-forms";

type WordFormsProps = {
  forms: readonly WordForm[];
  language: Language;
  searchedForm: string;
};

export default function WordForms({ forms, language, searchedForm }: WordFormsProps) {
  const groups = groupWordForms(forms);
  if (!groups.length) return null;

  const entries = groups.flatMap((group) => group.forms);
  const matched = new Set(findSearchedForms(entries, searchedForm));

  return (
    <section aria-label="Word forms" className="mt-6 border-t border-border pt-5">
      <h2 className="flex items-center gap-2 text-sm font-semibold text-card-foreground">
        Word forms
        <span className="text-xs font-normal text-muted-foreground">{entries.length}</span>
      </h2>
      <dl className="mt-3 space-y-4">
        {groups.map(({ kind, label, forms: groupForms }) => (
          <div key={kind} className="grid gap-2 sm:grid-cols-[8rem_minmax(0,1fr)] sm:gap-4">
            <dt className="pt-0.5 text-sm text-muted-foreground">
              <Link
                href={WORD_FORM_GUIDE_HREFS[kind]}
                className="rounded-sm underline underline-offset-4 hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {label}
              </Link>
            </dt>
            <dd className="min-w-0">
              <ul className="flex flex-wrap gap-x-5 gap-y-2">
                {groupForms.map((form, index) => (
                  <li
                    key={index}
                    data-searched-form={matched.has(form) ? "true" : undefined}
                    className={`inline-flex max-w-full flex-wrap items-center gap-x-2 gap-y-1 rounded-sm px-1 py-0.5 ${
                      matched.has(form) ? "bg-primary/10 ring-1 ring-primary/30" : ""
                    }`}
                  >
                    {language === Language.PT ? (
                      <PronunciationPopover
                        spelling={form.term}
                        urls={getPronunciationUrls(form.term)}
                        className="text-primary"
                      />
                    ) : (
                      <span className="min-w-0 break-words text-primary">{form.term}</span>
                    )}
                    {form.gender || form.number ? (
                      <span className="text-xs text-muted-foreground">
                        {form.gender ? (
                          <abbr title={FORM_GENDER_LABELS[form.gender].full} className="no-underline">
                            {FORM_GENDER_LABELS[form.gender].short}
                          </abbr>
                        ) : null}
                        {form.gender && form.number ? " · " : null}
                        {form.number ? FORM_NUMBER_LABELS[form.number] : null}
                      </span>
                    ) : null}
                    {matched.has(form) ? <span className="sr-only">(searched form)</span> : null}
                  </li>
                ))}
              </ul>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
