import Link from "next/link";
import type { MDXComponents } from "mdx/types";
import type { ComponentPropsWithoutRef } from "react";
import {
  CommonMistake,
  Example,
  GuideSection,
  TryDictionary,
  VariantNote,
} from "@/components/grammar/guide-content";

const components = {
  h2: (props: ComponentPropsWithoutRef<"h2">) => (
    <h2
      className="mt-10 font-serif text-3xl leading-tight text-foreground first:mt-0"
      {...props}
    />
  ),
  h3: (props: ComponentPropsWithoutRef<"h3">) => (
    <h3
      className="mt-7 font-serif text-2xl leading-tight text-foreground"
      {...props}
    />
  ),
  p: (props: ComponentPropsWithoutRef<"p">) => (
    <p className="mt-4 text-base leading-7 text-muted-foreground" {...props} />
  ),
  ul: (props: ComponentPropsWithoutRef<"ul">) => (
    <ul
      className="mt-4 list-disc space-y-2 pl-6 leading-7 text-muted-foreground marker:text-primary"
      {...props}
    />
  ),
  ol: (props: ComponentPropsWithoutRef<"ol">) => (
    <ol
      className="mt-4 list-decimal space-y-2 pl-6 leading-7 text-muted-foreground marker:font-semibold marker:text-primary"
      {...props}
    />
  ),
  strong: (props: ComponentPropsWithoutRef<"strong">) => (
    <strong className="font-semibold text-foreground" {...props} />
  ),
  code: (props: ComponentPropsWithoutRef<"code">) => (
    <code
      className="rounded bg-secondary px-1.5 py-0.5 text-sm text-foreground"
      {...props}
    />
  ),
  a: ({ href = "", ...props }: ComponentPropsWithoutRef<"a">) =>
    href.startsWith("/") ? (
      <Link
        href={href}
        className="font-semibold text-accent-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        {...props}
      />
    ) : (
      <a
        href={href}
        className="font-semibold text-accent-foreground underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
        {...props}
      />
    ),
  table: (props: ComponentPropsWithoutRef<"table">) => (
    <div className="mt-5 overflow-x-auto rounded-xl border border-border bg-card">
      <table
        className="w-full border-collapse text-left text-sm [&_tbody_tr:last-child_td]:border-b-0"
        {...props}
      />
    </div>
  ),
  thead: (props: ComponentPropsWithoutRef<"thead">) => (
    <thead className="bg-primary/10 text-foreground" {...props} />
  ),
  th: (props: ComponentPropsWithoutRef<"th">) => (
    <th className="border-b border-border px-4 py-3 font-semibold" {...props} />
  ),
  td: (props: ComponentPropsWithoutRef<"td">) => (
    <td
      className="border-b border-border/70 px-4 py-3 align-top text-muted-foreground"
      {...props}
    />
  ),
  Example,
  CommonMistake,
  VariantNote,
  TryDictionary,
  GuideSection,
} satisfies MDXComponents;

export function useMDXComponents(): MDXComponents {
  return components;
}
