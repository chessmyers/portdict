import type {
  DefinitionExample,
  DefinitionSense,
  DefinitionTranslation,
} from "@/lib/dictionary/types";
import { Badge } from "@/components/ui/badge";
import LanguagePill from "./language-pill";

type ExampleBlockProps = {
  example: DefinitionExample;
};

const ExampleBlock = ({ example }: ExampleBlockProps) => (
  <blockquote className="border-l-2 border-primary py-0.5 pl-4 sm:flex sm:flex-wrap sm:items-baseline sm:gap-x-3">
    <p className="wrap-break-word text-base font-medium leading-relaxed text-card-foreground">
      {example.portuguese}
    </p>
    <span aria-hidden="true" className="hidden text-border sm:inline">
      &mdash;
    </span>
    <p className="wrap-break-word text-base leading-relaxed text-muted-foreground">
      {example.english}
    </p>
  </blockquote>
);

type DefinitionImage = {
  url: string;
  altTextEn: string;
  width: number | null;
  height: number | null;
};

type DefinitionsSectionProps = {
  senses: readonly DefinitionSense[];
  image?: DefinitionImage | null;
};

type TranslationItemProps = {
  translation: DefinitionTranslation;
  index: number;
};

const DefinitionIllustration = ({ image }: { image: DefinitionImage }) => (
  <figure className="mx-auto flex w-full max-w-40 flex-col items-center gap-3 text-center">
    {/* Database image URLs may point to multiple approved providers. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img
      src={image.url}
      alt={image.altTextEn}
      width={image.width ?? 160}
      height={image.height ?? 120}
      className="max-h-28 w-auto max-w-full object-contain"
    />
    <figcaption
      aria-hidden="true"
      className="wrap-break-word text-sm text-muted-foreground"
    >
      {image.altTextEn}
    </figcaption>
  </figure>
);

const BilingualDefinition = ({
  definitionEn,
  definitionPt,
}: {
  definitionEn: string;
  definitionPt: string | null;
}) => (
  <div className="space-y-3">
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
      <Badge variant="outline" className="mt-0.5 min-w-9 px-2">
        EN
      </Badge>
      <p className="wrap-break-word text-pretty text-base leading-relaxed text-card-foreground">
        {definitionEn}
      </p>
    </div>
    {definitionPt ? (
      <div
        lang="pt-BR"
        className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3"
      >
        <Badge variant="outline" className="mt-0.5 min-w-9 px-2">
          PT
        </Badge>
        <p className="wrap-break-word text-pretty text-base leading-relaxed text-card-foreground">
          {definitionPt}
        </p>
      </div>
    ) : null}
  </div>
);

const TranslationItem = ({ translation, index }: TranslationItemProps) => (
  <div className="grid grid-cols-[1.25rem_minmax(0,1fr)] gap-2 py-4 first:pt-0 last:pb-0">
    <span
      aria-hidden="true"
      className="pt-1 font-serif text-lg font-semibold text-muted-foreground"
    >
      {String.fromCharCode(97 + index)}.
    </span>
    <div className="flex min-w-0 flex-wrap items-center gap-3">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <h4
          lang={translation.language === "PT" ? "pt-BR" : "en"}
          className="wrap-break-word min-w-0 font-serif text-2xl font-semibold leading-none text-primary"
        >
          {translation.text}
        </h4>
        {translation.context ? (
          <span className="wrap-break-word text-sm leading-5 text-muted-foreground">
            ({translation.context})
          </span>
        ) : null}
      </div>
      <LanguagePill language={translation.language} />
    </div>
  </div>
);

const DefinitionsSection = ({ senses, image }: DefinitionsSectionProps) => {
  return (
    <section aria-labelledby="definitions-heading" className="mb-10">
      {senses.length > 0 ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">
          {senses.map((sense, index) => (
            <article
              key={sense.id}
              aria-labelledby={`definition-${sense.id}`}
              className="min-w-0 border-t border-border p-5 first:border-t-0 sm:p-7"
            >
              <div
                className={
                  index === 0 && image
                    ? "grid min-w-0 gap-6 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-start"
                    : "min-w-0"
                }
              >
                <div className="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] gap-3 sm:gap-4">
                  <h3
                    id={`definition-${sense.id}`}
                    className="font-serif text-xl font-semibold leading-6 text-primary"
                  >
                    <span className="sr-only">Definition </span>
                    {sense.order || index + 1}.
                  </h3>
                  <div className="min-w-0">
                    {sense.translations.length > 0 ? (
                      <div className="divide-y divide-border">
                        {sense.translations.map(
                          (translation, translationIndex) => (
                            <TranslationItem
                              key={translation.id}
                              translation={translation}
                              index={translationIndex}
                            />
                          ),
                        )}
                      </div>
                    ) : null}

                    <div
                      className={
                        sense.translations.length > 0 ? "mt-5" : undefined
                      }
                    >
                      <BilingualDefinition
                        definitionEn={sense.textEn}
                        definitionPt={sense.textPt}
                      />
                    </div>

                    {sense.translations.some(
                      (translation) => translation.examples.length > 0,
                    ) || sense.examples.length > 0 ? (
                      <div className="mt-5 grid grid-cols-1 gap-4">
                        {sense.translations.flatMap((translation) =>
                          translation.examples.map((example) => (
                            <ExampleBlock key={example.id} example={example} />
                          )),
                        )}
                        {sense.examples.map((example) => (
                          <ExampleBlock key={example.id} example={example} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>

                {index === 0 && image ? (
                  <DefinitionIllustration image={image} />
                ) : null}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <div className="rounded-xl border border-border bg-card p-5 sm:p-6">
          <h3 className="font-semibold text-card-foreground">
            No definitions yet
          </h3>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            This entry exists, but no definitions have been seeded for it.
          </p>
        </div>
      )}
    </section>
  );
};

export default DefinitionsSection;
