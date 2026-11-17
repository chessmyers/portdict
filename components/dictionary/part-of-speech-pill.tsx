import type { PartOfSpeech } from "@prisma/client";
import {
  Combine,
  Gauge,
  Box,
  Link2,
  MapPin,
  MessageCircleMore,
  Sparkles,
  UserRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Pill } from "@/components/ui/pill";
import { toTitleCase } from "@/lib/utils";

const PART_OF_SPEECH_ICONS: Record<PartOfSpeech, LucideIcon> = {
  NOUN: Box,
  VERB: Zap,
  ADJECTIVE: Sparkles,
  ADVERB: Gauge,
  CONJUNCTION: Link2,
  PREPOSITION: MapPin,
  PRONOUN: UserRound,
  INTERJECTION: MessageCircleMore,
  CONTRACTION: Combine,
};

type PartOfSpeechPillProps = {
  partOfSpeech: PartOfSpeech;
  size?: "default" | "compact";
};

const PartOfSpeechPill = ({ partOfSpeech, size }: PartOfSpeechPillProps) => {
  const Icon = PART_OF_SPEECH_ICONS[partOfSpeech];

  return (
    <Pill
      size={size}
      text={toTitleCase(partOfSpeech)}
      icon={<Icon strokeWidth={2.5} aria-hidden="true" className="shrink-0" />}
    />
  );
};

export default PartOfSpeechPill;
