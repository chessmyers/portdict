import { Popover } from "@base-ui/react/popover";
import type { ReactNode } from "react";
import { PronunciationButtons } from "@/components/ui/play-aloud-button";
import type { PronunciationLocale, PronunciationUrls } from "@/lib/dictionary/pronunciation";
import { cn } from "@/lib/utils";

type PronunciationPopoverProps = {
  spelling: string;
  urls: PronunciationUrls;
  locale?: PronunciationLocale;
  children?: ReactNode;
  className?: string;
};

export function PronunciationPopover({
  spelling,
  urls,
  locale,
  children = spelling,
  className,
}: PronunciationPopoverProps) {
  return (
    <Popover.Root>
      <Popover.Trigger
        aria-label={`${spelling} pronunciation options`}
        className={cn(
          "max-w-full cursor-pointer rounded-sm text-left wrap-anywhere underline decoration-dotted decoration-muted-foreground underline-offset-4 hover:decoration-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-expanded:bg-primary/10 aria-expanded:decoration-primary",
          className,
        )}
      >
        {children}
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Positioner side="bottom" align="end" sideOffset={6} className="z-50">
          <Popover.Popup
            aria-label={`Pronunciation for ${spelling}`}
            className="rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md"
          >
            <Popover.Arrow className="size-2 rotate-45 border-border bg-popover data-[side=bottom]:-top-1 data-[side=bottom]:border-t data-[side=bottom]:border-l data-[side=top]:-bottom-1 data-[side=top]:border-r data-[side=top]:border-b" />
            <PronunciationButtons spelling={spelling} urls={urls} locale={locale} />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
