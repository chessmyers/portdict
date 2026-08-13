import type { ComponentProps, ReactNode } from "react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

type PillProps = Omit<ComponentProps<typeof Badge>, "children" | "variant"> & {
  text: string;
  icon?: ReactNode;
};

function Pill({ className, icon, text, ...props }: PillProps) {
  return (
    <Badge
      variant="secondary"
      className={cn(
        "gap-2 bg-card px-4 py-2 text-sm text-primary shadow-sm [&>svg]:size-4!",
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
