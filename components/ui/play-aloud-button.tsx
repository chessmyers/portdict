"use client";

import { Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";

type PlayAloudButtonProps = {
  audioUrl?: string;
};

const PlayAloudButton = ({ audioUrl }: PlayAloudButtonProps) => {
  const handleOnClick = () => {
    console.log("Playing audio at " + audioUrl);
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="icon-lg"
      aria-label="Pronunciation audio is coming soon"
      title="Audio playback coming soon"
      disabled={!audioUrl}
      onClick={handleOnClick}
      className="rounded-full text-primary shadow-sm"
    >
      <Volume2 aria-hidden="true" className="size-4" strokeWidth={2} />
    </Button>
  );
};

export default PlayAloudButton;
