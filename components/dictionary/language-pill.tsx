import Image from "next/image";
import { Pill } from "@/components/ui/pill";
import { Language } from "@prisma/client";

const LANGUAGE_ICON_PATHS: Record<Language, string> = {
  EN: "/images/usaiconsmall.png",
  PT: "/images/pt-br-iconsmall.png",
};

type LanguagePillProps = {
  language: Language;
  size?: "default" | "compact";
};

const LanguagePill = ({ language, size }: LanguagePillProps) => {
  const iconPath = LANGUAGE_ICON_PATHS[language];

  return (
    <Pill
      size={size}
      text={language}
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

export default LanguagePill;
