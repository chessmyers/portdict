import Image from "next/image";
import { PartOfSpeech } from "@prisma/client";
import { Pill } from "../ui/pill";
import { toTitleCase } from "@/lib/utils";

const PART_OF_SPEECH_ICON_PATHS: Record<PartOfSpeech, string> = {
  // todo--add appropriate lucide-react icons
  NOUN: "",
  VERB: "",
  ADJECTIVE: "",
  ADVERB: "",
  CONJUNCTION: "",
  PREPOSITION: "",
  PRONOUN: "",
  INTERJECTION: "",
  PHRASE: "",
};

type PartOfSpeechPillProps = {
  partOfSpeech: PartOfSpeech;
};

const PartOfSpeechPill = ({ partOfSpeech }: PartOfSpeechPillProps) => {
  const iconPath = PART_OF_SPEECH_ICON_PATHS[partOfSpeech];

  return (
    <Pill
      text={toTitleCase(partOfSpeech)}
      icon={
        <Image
          src={iconPath}
          alt=""
          width={16}
          height={16}
          className="size-4 shrink-0"
        />
      }
    />
  );
};

export default PartOfSpeechPill;
