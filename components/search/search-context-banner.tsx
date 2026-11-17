type SearchContextBannerProps = {
  queriedWord: string;
  description: string;
  lemmaText: string;
  conjugationsHref?: string;
};

const SearchContextBanner = ({
  queriedWord,
  description,
  lemmaText,
  conjugationsHref,
}: SearchContextBannerProps) => (
  <div
    role="status"
    className="mb-6 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-foreground"
  >
    You searched for{" "}
    {conjugationsHref ? (
      <a
        href={conjugationsHref}
        aria-label={`View conjugations for ${queriedWord}`}
        className="rounded-sm font-semibold text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
      >
        &lsquo;{queriedWord}&rsquo;
      </a>
    ) : (
      <span className="font-semibold text-primary">
        &lsquo;{queriedWord}&rsquo;
      </span>
    )}
    , {description} of {lemmaText}
  </div>
);

export default SearchContextBanner;
