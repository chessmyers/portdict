"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import ThemeToggle from "@/components/layout/theme-toggle";
import {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
} from "@/components/ui/navigation-menu";
import {
  HEADER_GRAMMAR_PATHS,
  HOW_TO_USE_PATH,
  getGuideByPath,
} from "@/lib/grammar/guides";
import { cn } from "@/lib/utils";

const grammarLinks = HEADER_GRAMMAR_PATHS.map((path) => {
  const guide = getGuideByPath(path);

  if (!guide) {
    throw new Error(`Header grammar guide is not configured: ${path}`);
  }

  return { href: guide.path, label: guide.titleEn };
});

const howToUseGuide = getGuideByPath(HOW_TO_USE_PATH);

if (!howToUseGuide) {
  throw new Error("The dictionary usage guide is not configured.");
}

const HeaderNavigation = () => {
  const pathname = usePathname();
  const grammarIsActive = pathname.startsWith("/grammar/");

  return (
    <div className="flex shrink-0 items-center gap-1">
      <NavigationMenu
        aria-label="Primary navigation"
        align="end"
        className="hidden md:flex"
      >
        <NavigationMenuList className="gap-1">
          <NavigationMenuItem>
            <HeaderLink href="/" isActive={pathname === "/"}>
              Search
            </HeaderLink>
          </NavigationMenuItem>

          <NavigationMenuItem>
            <NavigationMenuTrigger
              className={cn(
                navigationControlClass,
                grammarIsActive && navigationControlActiveClass,
              )}
            >
              Reference
            </NavigationMenuTrigger>
            <NavigationMenuContent className="w-72 p-2">
              {grammarLinks.map((link) => (
                <HeaderMenuLink
                  key={link.href}
                  href={link.href}
                  isActive={pathname === link.href}
                >
                  {link.label}
                </HeaderMenuLink>
              ))}
            </NavigationMenuContent>
          </NavigationMenuItem>

          <NavigationMenuItem>
            <HeaderLink
              href={howToUseGuide.path}
              isActive={pathname === howToUseGuide.path}
            >
              How to use
            </HeaderLink>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>

      <NavigationMenu
        aria-label="Primary navigation"
        align="end"
        className="md:hidden"
      >
        <NavigationMenuList>
          <NavigationMenuItem>
            <NavigationMenuTrigger className={cn(navigationControlClass, "px-2")}>
              Menu
            </NavigationMenuTrigger>
            <NavigationMenuContent className="w-[min(19rem,calc(100vw-2rem))] p-2">
              <HeaderMenuLink href="/" isActive={pathname === "/"}>
                Search
              </HeaderMenuLink>
              <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                Reference
              </p>
              {grammarLinks.map((link) => (
                <HeaderMenuLink
                  key={link.href}
                  href={link.href}
                  isActive={pathname === link.href}
                >
                  {link.label}
                </HeaderMenuLink>
              ))}
              <div className="my-2 border-t border-border" />
              <HeaderMenuLink
                href={howToUseGuide.path}
                isActive={pathname === howToUseGuide.path}
              >
                How to use
              </HeaderMenuLink>
            </NavigationMenuContent>
          </NavigationMenuItem>
        </NavigationMenuList>
      </NavigationMenu>

      <ThemeToggle />
    </div>
  );
};

export default HeaderNavigation;

function HeaderLink({
  children,
  href,
  isActive,
}: {
  children: React.ReactNode;
  href: string;
  isActive: boolean;
}) {
  return (
    <NavigationMenuLink
      active={isActive}
      aria-current={isActive ? "page" : undefined}
      render={<Link href={href} />}
      className={navigationControlClass}
    >
      {children}
    </NavigationMenuLink>
  );
}

function HeaderMenuLink({
  children,
  href,
  isActive,
}: {
  children: React.ReactNode;
  href: string;
  isActive: boolean;
}) {
  return (
    <NavigationMenuLink
      active={isActive}
      closeOnClick
      aria-current={isActive ? "page" : undefined}
      render={<Link href={href} />}
      className="block rounded-lg px-3 py-2.5 text-sm font-medium text-foreground transition-colors data-active:bg-primary/10 data-active:text-primary data-active:hover:bg-primary/15 data-active:focus:bg-primary/15 hover:bg-primary/10 hover:text-primary focus:bg-primary/10 focus:text-primary"
    >
      {children}
    </NavigationMenuLink>
  );
}

const navigationControlClass =
  "min-h-10 gap-1 rounded-lg px-3 text-sm font-semibold text-foreground transition-colors hover:bg-primary/10 hover:text-primary data-active:bg-primary/10 data-active:text-primary data-popup-open:bg-primary/10 data-popup-open:text-primary data-popup-open:hover:bg-primary/15 data-open:bg-primary/10 data-open:text-primary data-open:hover:bg-primary/15 focus:bg-primary/10 focus:text-primary";

const navigationControlActiveClass =
  "bg-primary/10 text-primary";
