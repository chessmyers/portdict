import Link from "next/link";
import {
  HOW_TO_USE_PATH,
  getGuideByPath,
} from "@/lib/grammar/guides";
import { SITE_DESCRIPTOR, SITE_NAME } from "@/lib/site";

const learningGuidePaths = [
  "/grammar/verb-conjugations",
  "/grammar/lemmas-and-forms",
  "/grammar/parts-of-speech",
] as const;

const learningGuideLinks = learningGuidePaths.map((path) => {
  const guide = getGuideByPath(path);

  if (!guide) {
    throw new Error(`Footer grammar guide is not configured: ${path}`);
  }

  return { href: guide.path, label: guide.titleEn };
});

const footerLinkClass =
  "inline-flex min-h-9 items-center rounded-md text-sm text-muted-foreground transition-colors hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary";

const SiteFooter = () => (
  <footer className="site-footer border-t border-border bg-card">
      <div className="mx-auto w-full max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        <div className="grid grid-cols-2 gap-x-8 gap-y-9 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <div className="col-span-2 max-w-md md:col-span-1">
            <Link
              href="/"
              aria-label={`${SITE_NAME} home`}
              className="group inline-flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            >
              <span
                aria-hidden="true"
                className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold tracking-wide text-primary-foreground transition-colors group-hover:bg-primary/85"
              >
                PD
              </span>
              <span className="leading-tight">
                <span className="block font-serif text-lg font-semibold text-card-foreground">
                  {SITE_NAME}
                </span>
                <span className="block text-xs font-semibold uppercase tracking-[0.1em] text-primary">
                  {SITE_DESCRIPTOR}
                </span>
              </span>
            </Link>
            <p className="mt-4 text-sm leading-6 text-muted-foreground">
              A friendly place to explore English and Portuguese words,
              translations, and grammar.
            </p>
          </div>

          <FooterLinkGroup
            title="Explore"
            ariaLabel="Explore"
            links={[
              { href: "/", label: "Dictionary search" },
              { href: HOW_TO_USE_PATH, label: "How to use" },
            ]}
          />

          <FooterLinkGroup
            title="Learn"
            ariaLabel="Learning resources"
            links={learningGuideLinks}
          />
        </div>

        <div className="mt-8 flex flex-col gap-2 border-t border-border pt-5 text-xs leading-5 text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            &copy; {new Date().getFullYear()} {SITE_NAME}. All rights reserved.
          </p>
          <p>Made for curious language learners.</p>
        </div>
      </div>
    </footer>
);

export default SiteFooter;

function FooterLinkGroup({
  title,
  ariaLabel,
  links,
}: {
  title: string;
  ariaLabel: string;
  links: readonly { href: string; label: string }[];
}) {
  return (
    <nav aria-label={ariaLabel}>
      <h2 className="font-serif text-base font-semibold text-card-foreground">
        {title}
      </h2>
      <ul className="mt-3 space-y-1">
        {links.map((link) => (
          <li key={link.href}>
            <Link href={link.href} className={footerLinkClass}>
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
