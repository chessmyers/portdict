type SearchContextBannerProps = {
  queriedWord: string;
  description: string;
  lemmaText: string;
};

const SearchContextBanner = ({
  queriedWord,
  description,
  lemmaText,
}: SearchContextBannerProps) => (
  <div
    role="status"
    className="mb-6 rounded-lg border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-foreground"
  >
    You searched for{" "}
    <span className="font-semibold text-primary">
      &lsquo;{queriedWord}&rsquo;
    </span>
    , {description} of {lemmaText}
  </div>
);

export default SearchContextBanner;
