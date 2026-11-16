import Image from "next/image";
import { cn } from "@/lib/utils";

const SiteLogo = ({ className }: { className?: string }) => (
  <span aria-hidden="true" className={cn("inline-flex size-9 shrink-0", className)}>
    <Image
      src="/images/portdict-icon-light.png"
      alt=""
      width={36}
      height={36}
      unoptimized
      className="site-logo-light size-full"
    />
    <Image
      src="/images/portdict-icon-dark.png"
      alt=""
      width={36}
      height={36}
      unoptimized
      className="site-logo-dark hidden size-full"
    />
  </span>
);

export default SiteLogo;
