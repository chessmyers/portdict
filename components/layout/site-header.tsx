import Link from "next/link";
import HeaderNavigation from "@/components/layout/header-navigation";
import { SITE_DESCRIPTOR, SITE_NAME } from "@/lib/site";

const SiteHeader = () => (
  <header className="border-b border-border bg-card">
    <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
      <Link
        href="/"
        aria-label={`${SITE_NAME} home`}
        className="group flex min-w-0 items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
      >
        <span
          aria-hidden="true"
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-xs font-bold tracking-wide text-primary-foreground transition-colors group-hover:bg-emerald-800"
        >
          PD
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block font-serif text-lg font-semibold text-card-foreground">
            {SITE_NAME}
          </span>
          <span className="block truncate text-[10px] font-semibold uppercase tracking-normal text-primary sm:text-xs sm:tracking-[0.12em]">
            {SITE_DESCRIPTOR}
          </span>
        </span>
      </Link>

      <HeaderNavigation />
    </div>
  </header>
);

export default SiteHeader;
