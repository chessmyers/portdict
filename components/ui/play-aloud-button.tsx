"use client";

import { Play, Square } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { PronunciationLocale, PronunciationUrls } from "@/lib/dictionary/pronunciation";

type Region = "BR" | "PT";

type PlayAloudButtonProps = {
  audioUrl: string;
  accent: string;
  region: Region;
  size: "xs" | "sm";
  spelling: string;
  onUnavailableChange: (region: Region | null) => void;
};

type Playback = { stop: (resetButton?: boolean) => void };

let activePlayback: Playback | null = null;

export function PronunciationButtons({
  urls,
  spelling,
  size = "xs",
  locale,
}: {
  urls: PronunciationUrls;
  spelling: string;
  size?: PlayAloudButtonProps["size"];
  locale?: PronunciationLocale;
}) {
  const [unavailableRegion, setUnavailableRegion] = useState<Region | null>(null);

  return (
    <span className="relative inline-flex shrink-0 items-center gap-1 align-middle">
      {(!locale || locale === "pt-BR") && (
        <PlayAloudButton
          key={urls["pt-BR"]}
          audioUrl={urls["pt-BR"]}
          spelling={spelling}
          accent="Brazilian Portuguese"
          region="BR"
          size={size}
          onUnavailableChange={setUnavailableRegion}
        />
      )}
      {(!locale || locale === "pt-PT") && (
        <PlayAloudButton
          key={urls["pt-PT"]}
          audioUrl={urls["pt-PT"]}
          spelling={spelling}
          accent="European Portuguese"
          region="PT"
          size={size}
          onUnavailableChange={setUnavailableRegion}
        />
      )}
      {unavailableRegion ? (
        <span
          role="alert"
          className="absolute inset-x-0 top-full z-20 mt-1 min-w-max rounded-md border border-border bg-popover px-1 py-1 text-center text-[0.625rem] font-normal text-popover-foreground shadow-sm"
        >
          {unavailableRegion} unavailable
        </span>
      ) : null}
    </span>
  );
}

function PlayAloudButton({
  audioUrl,
  accent,
  region,
  size,
  spelling,
  onUnavailableChange,
}: PlayAloudButtonProps) {
  const playbackRef = useRef<Playback | null>(null);
  const [isActive, setIsActive] = useState(false);
  const label = `${isActive ? "Stop" : "Play"} ${accent} pronunciation of ${spelling}`;

  useEffect(() => () => playbackRef.current?.stop(false), []);

  function handleClick() {
    if (playbackRef.current) {
      playbackRef.current.stop();
      return;
    }

    activePlayback?.stop();
    const audio = new Audio();
    const playback: Playback = {
      stop(resetButton = true) {
        if (playbackRef.current !== playback) return;

        playbackRef.current = null;
        if (activePlayback === playback) activePlayback = null;
        audio.removeEventListener("ended", finish);
        audio.removeEventListener("pause", finish);
        audio.removeEventListener("error", fail);
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        if (resetButton) setIsActive(false);
      },
    };

    function finish() {
      playback.stop();
    }

    function fail() {
      if (playbackRef.current !== playback) return;

      playback.stop();
      onUnavailableChange(region);
    }

    playbackRef.current = playback;
    activePlayback = playback;
    onUnavailableChange(null);
    setIsActive(true);
    audio.addEventListener("ended", finish);
    audio.addEventListener("pause", finish);
    audio.addEventListener("error", fail);
    audio.src = audioUrl;
    void audio.play().catch(fail);
  }

  return (
    <Button
      type="button"
      variant="outline"
      size={size}
      aria-label={label}
      title={label}
      onClick={handleClick}
      className="gap-1 font-medium text-primary"
    >
      {isActive ? <Square aria-hidden="true" /> : <Play aria-hidden="true" />}
      {region}
    </Button>
  );
}
