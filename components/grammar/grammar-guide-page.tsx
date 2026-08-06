import Link from "next/link";
import type { ReactNode } from "react";
import {
  getGuideBreadcrumbs,
  getGuideChildren,
  getGuideSiblings,
  type GrammarGuide,
} from "@/lib/grammar/guides";

type GrammarGuidePageProps = {
  guide: GrammarGuide;
  children: ReactNode;
};

const GrammarGuidePage = ({ guide, children }: GrammarGuidePageProps) => {
  const breadcrumbs = getGuideBreadcrumbs(guide);
  const childGuides = getGuideChildren(guide.path);
  const relatedGuides =
    childGuides.length === 0 ? getGuideSiblings(guide) : [];

  return (
    <main className="min-h-screen px-4 py-6 sm:px-6 sm:py-10">
      <article className="mx-auto w-full max-w-3xl">
        <nav aria-label="Breadcrumb" className="text-sm text-muted-foreground">
          <ol className="flex flex-wrap items-center gap-2">
            <li>
              <Link
                href="/"
                className="rounded-sm font-medium hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                Dictionary
              </Link>
            </li>
            {breadcrumbs.map((breadcrumb, index) => {
              const isCurrent = index === breadcrumbs.length - 1;

              return (
                <li
                  key={breadcrumb.path}
                  className="flex min-w-0 items-center gap-2"
                >
                  <span aria-hidden="true">/</span>
                  {isCurrent ? (
                    <span
                      aria-current="page"
                      className="truncate text-foreground"
                    >
                      {breadcrumb.titleEn}
                    </span>
                  ) : (
                    <Link
                      href={breadcrumb.path}
                      className="truncate rounded-sm font-medium hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      {breadcrumb.titleEn}
                    </Link>
                  )}
                </li>
              );
            })}
          </ol>
        </nav>

        <header className="mt-7 rounded-xl border border-border bg-card p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-primary">
            {guide.sectionLabel}
          </p>
          <h1 className="mt-3 font-serif text-4xl leading-tight text-card-foreground sm:text-5xl">
            {guide.titlePt}
          </h1>
          <p className="mt-2 text-lg font-medium text-primary">
            {guide.titleEn}
          </p>
          <p className="mt-5 max-w-2xl text-base leading-7 text-muted-foreground">
            {guide.summary}
          </p>
        </header>

        <div className="mt-8">{children}</div>

        {childGuides.length > 0 ? (
          <GuideLinks heading="Explore this topic" guides={childGuides} />
        ) : relatedGuides.length > 0 ? (
          <GuideLinks heading="Related guides" guides={relatedGuides} />
        ) : null}
      </article>
    </main>
  );
};

export default GrammarGuidePage;

function GuideLinks({
  heading,
  guides,
}: {
  heading: string;
  guides: readonly GrammarGuide[];
}) {
  return (
    <section aria-labelledby="guide-links-heading" className="mt-10">
      <h2
        id="guide-links-heading"
        className="font-serif text-2xl text-foreground"
      >
        {heading}
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {guides.map((relatedGuide) => (
          <Link
            key={relatedGuide.path}
            href={relatedGuide.path}
            className="group rounded-xl border border-border bg-card p-4 transition-colors hover:border-primary/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <span className="block font-serif text-lg text-card-foreground group-hover:text-accent-foreground">
              {relatedGuide.titlePt}
            </span>
            <span className="mt-1 block text-sm text-muted-foreground">
              {relatedGuide.titleEn}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
