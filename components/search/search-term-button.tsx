import Link from "next/link";
import { Search } from "lucide-react";

type SearchTermButtonProps = {
  term: string;
  label?: string;
};

const SearchTermButton = ({ term, label }: SearchTermButtonProps) => (
  <Link
    className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 my-4 font-semibold text-primary shadow-sm transition-[border-color,background-color,box-shadow] hover:border-primary/50 hover:bg-primary/5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
    href={`/search?q=${encodeURIComponent(term)}`}
  >
    <Search aria-hidden="true" className="size-4" strokeWidth={2} />
    {label || term}
  </Link>
);

export default SearchTermButton;
