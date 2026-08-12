import Link from "next/link";
import type { ReactNode } from "react";

export function Example({
  portuguese,
  english,
  note,
  lang = "pt-BR",
}: {
  portuguese: string;
  english: string;
  note?: string;
  lang?: "pt-BR" | "pt-PT";
}) {
  return (
    <figure className="rounded-xl border border-border bg-card p-5 my-3">
      <blockquote
        lang={lang}
        className="font-serif text-xl leading-8 text-card-foreground"
      >
        {portuguese}
      </blockquote>
      <figcaption className="mt-2 text-sm leading-6 text-muted-foreground">
        <span className="block font-medium text-foreground">{english}</span>
        {note ? <span className="mt-1 block">{note}</span> : null}
      </figcaption>
    </figure>
  );
}

export function CommonMistake({ children }: { children: ReactNode }) {
  return (
    <aside
      aria-labelledby="common-mistake-heading"
      className="my-3 rounded-xl border border-warning/40 bg-warning/10 p-5 text-warning-foreground"
    >
      <h3 id="common-mistake-heading" className="font-semibold">
        Common mistake
      </h3>
      <div className="mt-2 space-y-3 text-sm leading-6">{children}</div>
    </aside>
  );
}

export function VariantNote({ children }: { children: ReactNode }) {
  return (
    <aside
      aria-labelledby="variant-note-heading"
      className="my-3 rounded-xl border border-info/40 bg-info/10 p-5 text-info-foreground"
    >
      <h3 id="variant-note-heading" className="font-semibold">
        Portuguese variant note
      </h3>
      <div className="mt-2 space-y-3 text-sm leading-6">{children}</div>
    </aside>
  );
}

export function TryDictionary({
  term,
  label,
}: {
  term: string;
  label?: string;
}) {
  return (
    <Link
      href={`/search?q=${encodeURIComponent(term)}`}
      className="my-3 inline-flex min-h-10 items-center rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
    >
      {label ?? `Look up “${term}” in the dictionary`}
    </Link>
  );
}

export function GuideSection({
  id,
  titlePt,
  titleEn,
  children,
}: {
  id: string;
  titlePt: string;
  titleEn: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-24 border-t border-border pt-8">
      <h2 className="font-serif text-3xl text-foreground">{titlePt}</h2>
      <p className="mt-1 text-sm font-semibold text-primary">{titleEn}</p>
      <div className="mt-5 space-y-4">{children}</div>
    </section>
  );
}
