import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { FormGuideLink } from "./form-guide-link";

type VerbFormCardProps = {
  children: ReactNode;
  icon: LucideIcon;
  iconClassName?: string;
  subtitle: string;
  title: string;
  titleHref?: string | null;
};

export function VerbFormCard({
  children,
  icon: Icon,
  iconClassName = "text-primary",
  subtitle,
  title,
  titleHref,
}: VerbFormCardProps) {
  return (
    <div className="group flex h-full flex-col rounded-xl border border-border bg-card transition-colors hover:border-primary/40">
      <div className="border-b border-border px-4 py-3">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h3 className="font-serif text-lg leading-tight text-card-foreground">
              {titleHref ? (
                <FormGuideLink href={titleHref} showArrow>{title}</FormGuideLink>
              ) : title}
            </h3>
            <p className="mt-0.5 text-xs text-primary">{subtitle}</p>
          </div>
          <Icon
            aria-hidden="true"
            className={`mt-0.5 size-8 shrink-0 ${iconClassName}`}
            strokeWidth={1.75}
          />
        </div>
      </div>

      {children}
    </div>
  );
}

export function VerbFormText({
  form,
  stem,
}: {
  form: string | null | undefined;
  stem: string;
}) {
  if (!form) {
    return <span className="text-muted-foreground/50">—</span>;
  }

  const [particle, word] = form.includes(" ")
    ? form.split(/ (.+)/)
    : ["", form];

  if (word.toLocaleLowerCase().startsWith(stem.toLocaleLowerCase())) {
    const root = word.slice(0, stem.length);
    const ending = word.slice(stem.length);

    return (
      <span>
        {particle ? (
          <span className="text-muted-foreground">{particle} </span>
        ) : null}
        <span>{root}</span>
        <span className="text-primary">{ending}</span>
      </span>
    );
  }

  return <span>{form}</span>;
}
