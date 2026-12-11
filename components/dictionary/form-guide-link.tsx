import { ArrowRight } from "lucide-react";
import Link from "next/link";

type FormGuideLinkProps = {
  children: string;
  href: string;
  ariaLabel?: string;
  className?: string;
  showArrow?: boolean;
};

export function FormGuideLink({
  children,
  href,
  ariaLabel,
  className = "",
  showArrow = false,
}: FormGuideLinkProps) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className={`group/guide rounded-sm transition-colors hover:text-accent-foreground hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${className}`}
    >
      {children}
      {showArrow && (
        <ArrowRight
          aria-hidden="true"
          className="ms-1.5 inline-block size-3 align-middle text-muted-foreground/75 transition-colors group-hover/guide:text-accent-foreground"
        />
      )}
    </Link>
  );
}
