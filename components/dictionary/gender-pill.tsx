import type { Gender } from "@prisma/client";
import { Mars, Venus, VenusAndMars, type LucideIcon } from "lucide-react";
import { Pill } from "@/components/ui/pill";
import { formatGender } from "@/lib/dictionary/formatters";

const GENDER_ICONS = {
  MASCULINE: Mars,
  FEMININE: Venus,
  COMMON: VenusAndMars,
} satisfies Record<Gender, LucideIcon>;

type GenderPillProps = {
  gender: Gender;
  size?: "default" | "compact";
};

const GenderPill = ({ gender, size }: GenderPillProps) => {
  const Icon = GENDER_ICONS[gender];

  return (
    <Pill
      size={size}
      text={formatGender(gender)}
      icon={<Icon strokeWidth={2.5} aria-hidden="true" className="shrink-0" />}
    />
  );
};

export default GenderPill;
