import type {
  DefinitionExample,
  DefinitionSense,
  DefinitionTranslation,
} from "@/lib/dictionary/types";
import { Volume2 } from "lucide-react";

type ExampleBlockProps = {
  example: DefinitionExample;
};

const ExampleBlock = ({ example }: ExampleBlockProps) => (
  <blockquote className="border-l-2 border-primary py-0.5 pl-4">
    <p className="wrap-break-word text-base font-medium leading-relaxed text-card-foreground">
      {example.portuguese}
    </p>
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

type TranslationCardProps = {
  definition: string;
  translation: DefinitionTranslation;
  examples: readonly DefinitionExample[];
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

const TranslationCard = ({
  definition,
  translation,
  examples,
  image,
}: TranslationCardProps) => (
  <article className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-7">
    <div
      className={
        image
          ? "grid min-w-0 gap-6 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-center"
          : "min-w-0"
      }
    >
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Translation
        </p>

        <div className="mt-3 flex min-w-0 items-center gap-3">
          <h3 className="wrap-break-word min-w-0 font-serif text-3xl leading-none text-card-foreground">
            {translation.text}
          </h3>
          <button
            type="button"
            aria-label={`Pronunciation audio for ${translation.text} is coming soon`}
            title="Audio playback coming soon"
            disabled
            className="inline-flex size-10 shrink-0 items-center justify-center rounded-full border border-border bg-background text-primary shadow-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <Volume2 aria-hidden="true" className="size-5" strokeWidth={2} />
          </button>
        </div>

        {translation.context ? (
          <p className="mt-3 wrap-break-word text-pretty text-base leading-relaxed text-muted-foreground">
            {translation.context}
          </p>
        ) : null}

        <p className="sr-only">Definition: {definition}</p>

        {examples.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-4">
            {examples.map((example) => (
              <ExampleBlock key={example.id} example={example} />
            ))}
          </div>
        ) : null}
      </div>

      {image ? <DefinitionIllustration image={image} /> : null}
    </div>
  </article>
);

const DefinitionsSection = ({ senses, image }: DefinitionsSectionProps) => {
  const firstTranslationId = senses.find(
    (sense) => sense.translations.length > 0,
  )?.translations[0]?.id;

  return (
    <section aria-labelledby="definitions-heading" className="mb-10">
      {senses.length > 0 ? (
        <div className="grid grid-cols-1 gap-4">
          {senses.map((sense, index) =>
            sense.translations.length > 0 ? (
              sense.translations.map((translation, translationIndex) => (
                <TranslationCard
                  key={translation.id}
                  definition={sense.text}
                  translation={translation}
                  examples={[
                    ...translation.examples,
                    ...(translationIndex === 0 ? sense.examples : []),
                  ]}
                  image={translation.id === firstTranslationId ? image : null}
                />
              ))
            ) : (
              <article
                key={sense.id}
                className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-7"
              >
                <div
                  className={
                    !firstTranslationId && index === 0 && image
                      ? "grid min-w-0 gap-6 sm:grid-cols-[minmax(0,1fr)_10rem] sm:items-center"
                      : "min-w-0"
                  }
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
                      Definition {sense.order || index + 1}
                    </p>
                    <p className="mt-3 wrap-break-word text-pretty text-lg font-medium leading-relaxed text-card-foreground">
                      {sense.text}
                    </p>
                    {sense.examples.length > 0 ? (
                      <div className="mt-6 grid grid-cols-1 gap-4">
                        {sense.examples.map((example) => (
                          <ExampleBlock key={example.id} example={example} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                  {!firstTranslationId && index === 0 && image ? (
                    <DefinitionIllustration image={image} />
                  ) : null}
                </div>
              </article>
            ),
          )}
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
