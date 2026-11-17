import type { ComponentProps, ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type PillProps = Omit<ComponentProps<typeof Badge>, "children" | "variant"> & {
  text: string;
  icon?: ReactNode;
  size?: "default" | "compact";
};

function Pill({ className, icon, text, size = "default", ...props }: PillProps) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        "gap-2 bg-card px-4 py-2 text-sm text-primary shadow-sm [&>svg]:size-4!",
        size === "compact" &&
          "gap-1.5 border-primary/15 px-2 py-1 text-xs leading-none shadow-none [&>svg]:size-3.5! [&>img]:size-3.5",
        className,
      )}
      {...props}
    >
      {icon}
      <span>{text}</span>
    </Badge>
  );
}

export { Pill };
