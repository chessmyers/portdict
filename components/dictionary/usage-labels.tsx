import type { UsageLabel } from "@prisma/client";

const USAGE_LABEL_TEXT = {
  BRAZIL: "more common in Brazil",
  PORTUGAL: "more common in Portugal",
  MOZAMBIQUE: "more common in Mozambique",
  RARE: "rare",
  ARCHAIC: "archaic",
  OBSOLETE: "obsolete",
  INFORMAL: "informal",
  SLANG: "slang",
  FORMAL: "formal",
  LITERARY: "literary",
  TECHNICAL: "technical",
  VULGAR: "vulgar",
} satisfies Record<UsageLabel, string>;

type UsageLabelsProps = {
  labels: readonly UsageLabel[];
  separator?: string;
  parenthesized?: boolean;
  className?: string;
};

const UsageLabels = ({
  labels,
  separator = ", ",
  parenthesized = false,
  className = "",
}: UsageLabelsProps) => {
  if (labels.length === 0) {
    return null;
  }

  const text = labels.map((label) => USAGE_LABEL_TEXT[label]).join(separator);

  return (
    <span
      lang="en"
      className={`wrap-break-word font-serif font-normal italic text-muted-foreground ${className}`}
    >
      {parenthesized ? `(${text})` : text}
    </span>
  );
};

export default UsageLabels;
