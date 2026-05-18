type SearchBoxProps = {
  defaultQuery?: string;
};

export function SearchBox({ defaultQuery = "" }: SearchBoxProps) {
  return (
    <form
      action="/search"
      className="mx-auto flex w-full max-w-xl flex-col gap-3 rounded-lg border border-stone-300 bg-white p-3 shadow-sm sm:flex-row"
    >
      <label className="sr-only" htmlFor="dictionary-search">
        Search a word
      </label>
      <input
        id="dictionary-search"
        name="q"
        type="search"
        defaultValue={defaultQuery}
        placeholder="Try beber, casas, or como"
        className="min-h-12 flex-1 rounded-md border border-stone-200 px-4 text-base text-stone-950 outline-none transition focus:border-emerald-700 focus:ring-2 focus:ring-emerald-700/20"
      />
      <button
        type="submit"
        className="min-h-12 rounded-md bg-emerald-700 px-6 font-semibold text-white transition hover:bg-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2"
      >
        Search
      </button>
    </form>
  );
}
