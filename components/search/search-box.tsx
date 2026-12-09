"use client";

import { Fragment, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowRight, ArrowUpRight, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { SuggestionResponseItem } from "@/lib/search";
import { MAX_SEARCH_QUERY_LENGTH } from "@/lib/search/validation";
import { normalizeSearchTerm } from "@/lib/search/normalize";
import LanguagePill from "../dictionary/language-pill";
import PartOfSpeechPill from "../dictionary/part-of-speech-pill";
import GenderPill from "../dictionary/gender-pill";

type SearchBoxProps = {
  defaultQuery?: string;
};

type FetchState = "idle" | "loading" | "empty" | "error";

const DEBOUNCE_MS = 700;
const SUGGESTION_LIMIT = 8;

export function SearchBox({ defaultQuery = "" }: SearchBoxProps) {
  const router = useRouter();
  const generatedId = useId();
  const inputId = `dictionary-search-${generatedId}`;
  const listboxId = `dictionary-search-suggestions-${generatedId}`;
  const [query, setQuery] = useState(defaultQuery);
  const [suggestions, setSuggestions] = useState<SuggestionResponseItem[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [fetchState, setFetchState] = useState<FetchState>("idle");
  const latestQueryRef = useRef(defaultQuery);
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const isOpen =
    showSuggestions && (fetchState !== "empty" || query.trim().length > 1);

  useEffect(() => {
    latestQueryRef.current = query;
    const trimmedQuery = query.trim();

    if (!trimmedQuery || !showSuggestions) {
      return;
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(async () => {
      setFetchState("loading");

      try {
        const params = new URLSearchParams({
          q: trimmedQuery,
          limit: String(SUGGESTION_LIMIT),
        });
        const response = await fetch(`/api/suggest?${params.toString()}`, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`Suggestion request failed: ${response.status}`);
        }

        const nextSuggestions =
          (await response.json()) as SuggestionResponseItem[];

        if (!controller.signal.aborted && latestQueryRef.current.trim() === trimmedQuery) {
          setSuggestions(nextSuggestions);
          setFetchState(nextSuggestions.length > 0 ? "idle" : "empty");
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }

        console.error("Failed to load search suggestions.", error);
        setSuggestions([]);
        setFetchState("error");
      }
    }, DEBOUNCE_MS);

    return () => {
      controller.abort();
      window.clearTimeout(timeoutId);
    };
  }, [query, showSuggestions]);

  useEffect(() => {
    if (!showSuggestions) {
      return;
    }

    function handleOutsidePointerDown(event: PointerEvent) {
      // An outside tap can dismiss the on-screen keyboard.
      if (
        event.pointerType === "mouse" &&
        event.target instanceof Node &&
        !formRef.current?.contains(event.target)
      ) {
        setShowSuggestions(false);
        setActiveIndex(-1);
      }
    }

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
    };
  }, [showSuggestions]);

  function selectSuggestion(suggestion: SuggestionResponseItem) {
    setQuery(suggestion.displayText);
    setShowSuggestions(false);
    setActiveIndex(-1);
    router.push(suggestion.href);
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    if (!query.trim()) {
      event.preventDefault();
      return;
    }

    const activeSuggestion =
      isOpen && activeIndex >= 0 ? suggestions[activeIndex] : undefined;

    if (activeSuggestion) {
      event.preventDefault();
      selectSuggestion(activeSuggestion);
    }
  }

  function clearQuery() {
    inputRef.current?.focus();
    setQuery("");
    setSuggestions([]);
    setActiveIndex(-1);
    setShowSuggestions(false);
    setFetchState("idle");
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") {
      if (isOpen) {
        event.preventDefault();
        setShowSuggestions(false);
        setActiveIndex(-1);
      }

      return;
    }

    if (suggestions.length === 0) {
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setShowSuggestions(true);
      setActiveIndex((currentIndex) =>
        currentIndex >= suggestions.length - 1 ? 0 : currentIndex + 1,
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setShowSuggestions(true);
      setActiveIndex((currentIndex) =>
        currentIndex <= 0 ? suggestions.length - 1 : currentIndex - 1,
      );
    }
  }

  const activeSuggestionId =
    isOpen && activeIndex >= 0
      ? `${listboxId}-option-${activeIndex}`
      : undefined;
  const isSearchDisabled = !query.trim();

  return (
    <form
      action="/search"
      className="mx-auto flex w-full max-w-3xl flex-col gap-2 rounded-xl border border-border bg-card p-2 shadow-sm transition-[border-color,box-shadow] focus-within:border-primary/40 focus-within:ring-3 focus-within:ring-primary/10 sm:flex-row sm:items-start"
      onSubmit={handleSubmit}
      ref={formRef}
    >
      <div
        className="relative min-w-0 flex-1"
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) {
            setActiveIndex(-1);
          }
        }}
      >
        <div className="relative">
          <label className="sr-only" htmlFor={inputId}>
            Search a word
          </label>
          <Search
            aria-hidden="true"
            className="pointer-events-none absolute left-4 top-1/2 z-10 size-5 -translate-y-1/2 text-muted-foreground"
            strokeWidth={2}
          />
          <Input
            aria-activedescendant={activeSuggestionId}
            aria-autocomplete="list"
            aria-controls={listboxId}
            aria-expanded={isOpen}
            aria-invalid={fetchState === "error" ? true : undefined}
            autoComplete="off"
            className="h-14 rounded-lg border-0 bg-transparent pl-12 pr-12 text-base text-foreground shadow-none placeholder:text-muted-foreground focus-visible:border-transparent focus-visible:ring-0 md:text-base dark:bg-transparent [&::-webkit-search-cancel-button]:hidden"
            id={inputId}
            maxLength={MAX_SEARCH_QUERY_LENGTH}
            name="q"
            onChange={(event) => {
              const nextQuery = event.target.value;

              setQuery(nextQuery);
              setActiveIndex(-1);
              setShowSuggestions(Boolean(nextQuery.trim()));
              setSuggestions([]);

              if (!nextQuery.trim()) {
                setFetchState("idle");
              } else {
                setFetchState("loading");
              }
            }}
            onFocus={() => {
              if (query.trim()) {
                setShowSuggestions(true);
              }
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search in English or Portuguese..."
            ref={inputRef}
            role="combobox"
            type="search"
            value={query}
          />
          {query ? (
            <button
              aria-label="Clear search"
              className="absolute right-3 top-1/2 z-10 inline-flex size-9 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              onClick={clearQuery}
              type="button"
            >
              <X aria-hidden="true" className="size-5" strokeWidth={2} />
            </button>
          ) : null}
        </div>
        <SuggestionList
          activeIndex={activeIndex}
          fetchState={fetchState}
          id={listboxId}
          isOpen={isOpen}
          onPointerEnter={setActiveIndex}
          onSelect={selectSuggestion}
          query={query}
          suggestions={suggestions}
        />
      </div>
      <TooltipProvider delay={0}>
        <Tooltip disabled={!isSearchDisabled}>
          <TooltipTrigger
            aria-label={
              isSearchDisabled
                ? "Search unavailable: enter a word to search"
                : undefined
            }
            className={
              isSearchDisabled
                ? "block w-full cursor-not-allowed sm:w-auto"
                : "block w-full sm:w-auto"
            }
            render={<span tabIndex={isSearchDisabled ? 0 : undefined} />}
          >
            <Button
              className="conjugation-mood-tab min-h-14 w-full cursor-pointer rounded-lg bg-primary px-8 text-base font-semibold text-primary-foreground shadow-sm transition-[box-shadow,filter,transform] duration-200 ease-out hover:-translate-y-0.5 hover:bg-primary hover:brightness-110 hover:shadow-md active:translate-y-0 active:brightness-95 focus-visible:border-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-card disabled:pointer-events-none disabled:cursor-not-allowed disabled:hover:translate-y-0 disabled:hover:brightness-100 disabled:hover:shadow-sm sm:w-auto"
              data-active=""
              disabled={isSearchDisabled}
              type="submit"
            >
              Search
            </Button>
          </TooltipTrigger>
          <TooltipContent sideOffset={8}>
            Enter a word to search.
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    </form>
  );
}

function SuggestionList({
  activeIndex,
  fetchState,
  id,
  isOpen,
  onPointerEnter,
  onSelect,
  query,
  suggestions,
}: Readonly<{
  activeIndex: number;
  fetchState: FetchState;
  id: string;
  isOpen: boolean;
  onPointerEnter: (index: number) => void;
  onSelect: (suggestion: SuggestionResponseItem) => void;
  query: string;
  suggestions: SuggestionResponseItem[];
}>) {
  useEffect(() => {
    if (isOpen && activeIndex >= 0) {
      document.getElementById(`${id}-option-${activeIndex}`)?.scrollIntoView({
        block: "nearest",
      });
    }
  }, [activeIndex, id, isOpen]);

  const shouldShowState =
    fetchState === "loading" ||
    fetchState === "empty" ||
    fetchState === "error";

  if (!isOpen || (suggestions.length === 0 && !shouldShowState)) {
    return null;
  }

  const normalizedQuery = normalizeSearchTerm(query);
  const relatedFormsStart = suggestions.findIndex(
    (suggestion) => suggestion.normalizedText !== normalizedQuery,
  );
  const relatedLabel = suggestions.slice(relatedFormsStart).every(
    (suggestion) => suggestion.kind === "form",
  ) ? "Related forms" : "Related entries";

  return (
    <div className="mt-2 overflow-hidden rounded-xl border border-border bg-card text-left shadow-lg sm:absolute sm:left-0 sm:right-0 sm:top-full sm:z-20">
      <ul
        aria-busy={fetchState === "loading"}
        className="max-h-80 overflow-y-auto overscroll-contain sm:max-h-96"
        id={id}
        role="listbox"
      >
        {fetchState === "loading" ? (
          <li
            className="px-4 py-3 text-sm text-muted-foreground"
            role="presentation"
          >
            Loading suggestions
            <span
              aria-hidden="true"
              className="motion-safe:[&>span]:animate-pulse motion-safe:[&>span]:[animation-delay:var(--dot-delay,0ms)] motion-safe:[&>span]:[animation-duration:900ms]"
            >
              <span>.</span>
              <span className="[--dot-delay:150ms]">.</span>
              <span className="[--dot-delay:300ms]">.</span>
            </span>
          </li>
        ) : null}
        {fetchState === "error" ? (
          <li className="px-4 py-3 text-sm text-destructive" role="presentation">
            Suggestions are unavailable. Press Search to continue.
          </li>
        ) : null}
        {fetchState === "empty" ? (
          <li
            className="px-4 py-3 text-sm text-muted-foreground"
            role="presentation"
          >
            No suggestions found. Press Search for full results.
          </li>
        ) : null}
        {suggestions.map((suggestion, index) => {
          const optionId = `${id}-option-${index}`;
          const isActive = activeIndex === index;

          return (
            <Fragment key={`${suggestion.href}:${suggestion.displayText}:${index}`}>
              {index > 0 && index === relatedFormsStart ? (
                <li
                  className="border-t border-border bg-muted/30 px-4 py-2 text-[0.625rem] font-semibold uppercase tracking-[0.14em] text-muted-foreground"
                  role="presentation"
                >
                  {relatedLabel}
                </li>
              ) : null}
              <li
                aria-selected={isActive}
                className={index > 0 ? "border-t border-border/60" : undefined}
                id={optionId}
                role="option"
              >
                <button
                  className={`relative block w-full cursor-pointer px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
                    isActive ? "bg-primary/5 dark:bg-primary/10" : "hover:bg-primary/5"
                  }`}
                  onFocus={() => onPointerEnter(index)}
                  onClick={() => onSelect(suggestion)}
                  onMouseEnter={() => onPointerEnter(index)}
                  type="button"
                >
                  {isActive ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-3 left-0 w-[3px] rounded-r bg-primary"
                    />
                  ) : null}
                  <span className="flex min-w-0 items-center gap-3">
                    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1.5">
                      <span className="flex min-w-0 max-w-full flex-wrap items-center gap-x-2 gap-y-1">
                        <span
                          className="min-w-0 wrap-anywhere font-(family-name:--font-serif) text-2xl leading-7 text-card-foreground"
                          lang={suggestion.language === "PT" ? "pt" : "en"}
                        >
                          {suggestion.displayText}
                        </span>
                        {suggestion.matchedTranslation ? (
                          <span className="flex min-w-0 max-w-full items-center gap-1.5">
                            <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                            <span aria-hidden="true" className="rounded border border-border px-1 text-[0.625rem] font-medium text-muted-foreground">
                              EN
                            </span>
                            <span className="sr-only">English translation </span>
                            <span className="min-w-0 wrap-anywhere text-sm font-semibold text-primary sm:text-base" lang="en">
                              {suggestion.matchedTranslation}
                            </span>
                          </span>
                        ) : null}
                      </span>
                      <span className="flex flex-wrap items-center gap-1.5">
                        {!suggestion.matchedTranslation && <LanguagePill language={suggestion.language} size="compact" />}
                        <PartOfSpeechPill partOfSpeech={suggestion.partOfSpeech} size="compact" />
                        {suggestion.gender && <GenderPill gender={suggestion.gender} size="compact" />}
                      </span>
                    </span>
                    <ArrowUpRight aria-hidden="true" className="hidden size-4 shrink-0 text-muted-foreground sm:block" />
                  </span>
                  <span className="mt-1.5 flex min-w-0 flex-col gap-y-1 text-sm leading-5 text-muted-foreground sm:flex-row sm:items-baseline sm:gap-x-2">
                    {suggestion.rootLemma ? (
                      <span className="wrap-anywhere sm:max-w-[55%] sm:shrink-0 sm:truncate" title={suggestion.description ?? undefined}>
                        {suggestion.formLabel ?? "Form"} of{" "}
                        <strong className="font-medium text-foreground/75">{suggestion.rootLemma.text}</strong>
                      </span>
                    ) : null}
                    {suggestion.rootLemma && suggestion.shortDefinition?.trim() ? (
                      <span aria-hidden="true" className="hidden text-muted-foreground/60 sm:inline">·</span>
                    ) : null}
                    {suggestion.shortDefinition?.trim() || !suggestion.rootLemma ? (
                      <span className="line-clamp-2 min-w-0 wrap-anywhere sm:line-clamp-1">
                        {suggestion.shortDefinition?.trim() || suggestion.description || "Open dictionary entry."}
                      </span>
                    ) : null}
                  </span>
                </button>
              </li>
            </Fragment>
          );
        })}
      </ul>
      {suggestions.length > 0 ? (
        <div className="flex items-center justify-end gap-3 border-t border-border bg-muted/20 px-4 py-3 sm:justify-between">
          <span className="hidden items-center gap-1 text-[0.6875rem] text-muted-foreground sm:flex">
            <kbd className="rounded border border-border bg-card px-1">↑</kbd>
            <kbd className="rounded border border-border bg-card px-1">↓</kbd>
            <span className="ml-1">to navigate</span>
            <kbd className="ml-2 rounded border border-border bg-card px-1">↵</kbd>
            <span>to open</span>
          </span>
          <Link
            className="inline-flex items-center gap-2 text-xs font-medium text-primary hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
            href={`/search?${new URLSearchParams({ q: query.trim() }).toString()}`}
          >
            See all results
            <ArrowRight aria-hidden="true" className="size-3.5" />
          </Link>
        </div>
      ) : null}
    </div>
  );
}
