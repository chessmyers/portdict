import type { PartOfSpeech } from "@prisma/client";
import {
  Gauge,
  Link2,
  MapPin,
  MessageCircleMore,
  Quote,
  Sparkles,
  Tag,
  UserRound,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { Pill } from "@/components/ui/pill";
import { toTitleCase } from "@/lib/utils";

const PART_OF_SPEECH_ICONS: Record<PartOfSpeech, LucideIcon> = {
  NOUN: Tag,
  VERB: Zap,
  ADJECTIVE: Sparkles,
  ADVERB: Gauge,
  CONJUNCTION: Link2,
  PREPOSITION: MapPin,
  PRONOUN: UserRound,
  INTERJECTION: MessageCircleMore,
  PHRASE: Quote,
};

type PartOfSpeechPillProps = {
  partOfSpeech: PartOfSpeech;
};

const PartOfSpeechPill = ({ partOfSpeech }: PartOfSpeechPillProps) => {
  const Icon = PART_OF_SPEECH_ICONS[partOfSpeech];

  return (
    <Pill
      text={toTitleCase(partOfSpeech)}
      icon={<Icon strokeWidth={2.5} aria-hidden="true" className="shrink-0" />}
    />
  );
};

export default PartOfSpeechPill;
