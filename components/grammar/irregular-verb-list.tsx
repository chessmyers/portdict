"use client";

import Link from "next/link";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import {
  COMMON_IRREGULAR_VERBS,
  filterIrregularVerbs,
  getIrregularVerbHref,
} from "@/lib/grammar/irregular-verbs";

export default function IrregularVerbList() {
  const [query, setQuery] = useState("");
  const verbs = filterIrregularVerbs(query);

  return (
    <section className="mt-8" aria-labelledby="common-irregular-verbs-heading">
      <h2 id="common-irregular-verbs-heading" className="font-serif text-3xl text-foreground">
        Common irregular verbs
      </h2>
      <div className="mt-5 max-w-md">
        <label htmlFor="irregular-verb-search" className="block text-sm font-semibold text-foreground">
          Find a verb
        </label>
        <Input
          id="irregular-verb-search"
          type="search"
          placeholder="Portuguese verb or English meaning"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className="mt-2 h-11 bg-card px-3"
          aria-controls="irregular-verb-results"
        />
      </div>
      <p role="status" className="mt-3 text-sm text-muted-foreground">
        {verbs.length} of {COMMON_IRREGULAR_VERBS.length} verbs
      </p>
      <ul id="irregular-verb-results" aria-label="Common irregular verbs" className="mt-4 divide-y divide-border border-y border-border">
        {verbs.map((verb) => (
          <li key={verb.slug} className="grid gap-3 py-5 sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-6">
            <div>
              <h3 className="font-serif text-2xl text-foreground" lang="pt">{verb.text}</h3>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">{verb.meaning}</p>
            </div>
            <div className="min-w-0">
              <p className="text-sm leading-6 text-muted-foreground">{verb.note}</p>
              <p className="mt-2 text-sm font-medium leading-6 text-foreground">{verb.forms}</p>
              <Link
                href={getIrregularVerbHref(verb)}
                aria-label={`View conjugations for ${verb.text}`}
                className="mt-2 inline-flex min-h-9 items-center rounded-sm text-sm font-semibold text-accent-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
              >
                View conjugations
              </Link>
            </div>
          </li>
        ))}
      </ul>
      {verbs.length === 0 ? (
        <p className="py-8 text-muted-foreground">No verbs match your search. Try another Portuguese verb or English meaning.</p>
      ) : null}
    </section>
  );
}
