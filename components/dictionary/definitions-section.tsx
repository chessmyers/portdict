type DefinitionExample = {
  id: string;
  portuguese: string;
  english: string;
};

type DefinitionTranslation = {
  id: string;
  text: string;
  context: string | null;
  examples: readonly DefinitionExample[];
};

export type DefinitionSense = {
  id: string;
  order: number;
  text: string;
  translations: readonly DefinitionTranslation[];
  examples: readonly DefinitionExample[];
};

type ExampleBlockProps = {
  example: DefinitionExample;
}

const ExampleBlock = ({ example }: ExampleBlockProps) => (
  <blockquote className="border-l-2 border-primary pl-3">
    <p className="wrap-break-word text-sm font-medium text-foreground">
      {example.portuguese}
    </p>
    <p className="wrap-break-word text-sm text-muted-foreground">
      {example.english}
    </p>
  </blockquote>
);

type DefinitionsSectionProps = {
  senses: readonly DefinitionSense[];
};

const DefinitionsSection = ({ senses }: DefinitionsSectionProps) => (
  <section aria-labelledby="definitions-heading" className="mb-10">
    <h2
      id="definitions-heading"
      className="mb-4 font-serif text-2xl text-foreground"
    >
      Definitions &amp; translations
    </h2>

    {senses.length > 0 ? (
      <div className="grid grid-cols-1 gap-4">
        {senses.map((sense, index) => (
          <article
            key={sense.id}
            className="min-w-0 rounded-xl border border-border bg-card p-5 sm:p-6"
          >
            <span className="rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
              Sense {sense.order || index + 1}
            </span>

            <p className="mt-3 break-words text-pretty text-lg font-medium leading-relaxed text-card-foreground">
              {sense.text}
            </p>

            {sense.translations.length > 0 ? (
              <div className="mt-4 grid grid-cols-1 gap-3">
                {sense.translations.map((translation) => (
                  <div
                    key={translation.id}
                    className="min-w-0 rounded-lg border border-border bg-secondary/40 p-4"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Translation
                    </p>
                    <p className="mt-1 break-words font-serif text-xl text-foreground">
                      {translation.text}
                    </p>
                    {translation.context ? (
                      <p className="mt-1 break-words text-pretty text-sm text-muted-foreground">
                        {translation.context}
                      </p>
                    ) : null}

                    {translation.examples.length > 0 ? (
                      <div className="mt-3 grid grid-cols-1 gap-3">
                        {translation.examples.map((example) => (
                          <ExampleBlock key={example.id} example={example} />
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : null}

            {sense.examples.length > 0 ? (
              <div className="mt-4 grid grid-cols-1 gap-3">
                {sense.examples.map((example) => (
                  <ExampleBlock key={example.id} example={example} />
                ))}
              </div>
            ) : null}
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

export default DefinitionsSection;
