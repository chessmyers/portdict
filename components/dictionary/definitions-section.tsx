import type {
  DefinitionExample,
  DefinitionSense,
  DefinitionTranslation,
} from "@/lib/dictionary/types";
import LanguagePill from "./language-pill";
import UsageLabels from "./usage-labels";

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
  definitionPt: string;
}) => (
  <div className="space-y-3">
    <div className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3">
      <span className="text-sm font-medium leading-7 text-muted-foreground">
        English
      </span>
      <p className="wrap-break-word text-pretty text-base leading-relaxed text-card-foreground">
        {definitionEn}
      </p>
    </div>
    {definitionPt ? (
      <div
        lang="pt-BR"
        className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-3"
      >
        <span className="text-sm font-medium leading-7 text-muted-foreground">
          Português
        </span>
        <p className="wrap-break-word text-pretty text-base leading-relaxed text-card-foreground">
          {definitionPt}
        </p>
      </div>
    ) : null}
  </div>
);

const TranslationsList = ({
  translations,
}: {
  translations: readonly DefinitionTranslation[];
}) => {
  const groups = new Map<
    DefinitionTranslation["language"],
    DefinitionTranslation[]
  >();

  for (const translation of translations) {
    const group = groups.get(translation.language);

    if (group) {
      group.push(translation);
    } else {
      groups.set(translation.language, [translation]);
    }
  }

  return (
    <div className="min-w-0 space-y-3">
      {Array.from(groups, ([language, group]) => (
        <div
          key={language}
          className={
            language === "PT"
              ? "grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-start gap-3 sm:gap-4"
              : undefined
          }
        >
          {language === "PT" ? (
            <div className="flex h-[var(--translation-line-height)] items-center">
              <LanguagePill language={language} size="compact" />
            </div>
          ) : null}
          <h4
            lang={language === "PT" ? "pt-BR" : "en"}
            className="wrap-break-word min-w-0 font-serif text-2xl font-semibold leading-[var(--translation-line-height)] text-primary sm:text-3xl"
          >
            {group.map((translation, index) => (
              <span key={translation.id}>
                {index > 0 ? (
                  <span aria-hidden="true"> · </span>
                ) : null}
                {translation.text}
                {translation.usageLabels.length > 0 ? (
                  <>
                    {" "}
                    <UsageLabels
                      labels={translation.usageLabels}
                      parenthesized
                      className="text-base sm:text-lg"
                    />
                  </>
                ) : null}
                {translation.context ? (
                  <span className="font-sans text-sm font-normal text-muted-foreground">
                    {" "}({translation.context})
                  </span>
                ) : null}
              </span>
            ))}
          </h4>
        </div>
      ))}
    </div>
  );
};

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
                <div className="grid min-w-0 grid-cols-[2rem_minmax(0,1fr)] gap-3 [--translation-line-height:2.0625rem] sm:gap-4 sm:[--translation-line-height:2.578125rem]">
                  <h3
                    id={`definition-${sense.id}`}
                    className={`self-start font-serif text-xl font-semibold text-primary ${
                      sense.translations.length > 0
                        ? "leading-[var(--translation-line-height)]"
                        : "leading-6"
                    }`}
                  >
                    <span className="sr-only">Definition </span>
                    {sense.order || index + 1}.
                  </h3>
                  <div className="min-w-0">
                    {sense.usageLabels.length > 0 || sense.translations.length > 0 ? (
                      <div
                        className={
                          sense.usageLabels.length > 0 && sense.translations.length > 0
                            ? "grid min-w-0 grid-cols-[fit-content(33%)_minmax(0,1fr)] items-start gap-x-4"
                            : undefined
                        }
                      >
                        <UsageLabels
                          labels={sense.usageLabels}
                          className={
                            sense.translations.length > 0
                              ? "min-w-0 text-base leading-[var(--translation-line-height)] sm:border-r sm:border-border sm:pr-4 sm:text-lg"
                              : "text-base sm:text-lg"
                          }
                        />
                        {sense.translations.length > 0 ? (
                          <TranslationsList translations={sense.translations} />
                        ) : null}
                      </div>
                    ) : null}

                    <div
                      className={
                        sense.usageLabels.length > 0 || sense.translations.length > 0
                          ? "mt-5"
                          : undefined
                      }
                    >
                      <BilingualDefinition
                        definitionEn={sense.textEn}
                        definitionPt={sense.textPt}
                      />
                    </div>

                    {sense.examples.length > 0 ? (
                      <div className="mt-5 grid grid-cols-1 gap-4">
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
