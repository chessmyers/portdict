"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  HEADER_GRAMMAR_PATHS,
  HOW_TO_USE_PATH,
  getGuideByPath,
} from "@/lib/grammar/guides";
import ThemeToggle from "@/components/layout/theme-toggle";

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

type OpenMenu = "grammar" | "mobile" | null;

const HeaderNavigation = () => {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);
  const navigationRef = useRef<HTMLElement>(null);
  const grammarButtonRef = useRef<HTMLButtonElement>(null);
  const mobileButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!openMenu) {
      return;
    }

    const closeOnOutsidePointer = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !navigationRef.current?.contains(event.target)
      ) {
        setOpenMenu(null);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }

      const trigger =
        openMenu === "grammar"
          ? grammarButtonRef.current
          : mobileButtonRef.current;
      setOpenMenu(null);
      trigger?.focus();
    };

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);

    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [openMenu]);

  const closeMenu = () => setOpenMenu(null);
  const grammarIsActive = pathname.startsWith("/grammar/");

  return (
    <nav
      ref={navigationRef}
      aria-label="Primary navigation"
      className="relative flex shrink-0 items-center gap-1"
    >
      <div className="hidden items-center gap-1 md:flex">
        <HeaderLink
          href="/"
          isActive={pathname === "/"}
          onClick={closeMenu}
        >
          Search
        </HeaderLink>

        <div className="relative">
          <button
            ref={grammarButtonRef}
            type="button"
            aria-expanded={openMenu === "grammar"}
            aria-controls="grammar-navigation-menu"
            onClick={() =>
              setOpenMenu((current) =>
                current === "grammar" ? null : "grammar",
              )
            }
            className={navigationControlClass(grammarIsActive)}
          >
            Grammar
            <ChevronIcon isOpen={openMenu === "grammar"} />
          </button>

          {openMenu === "grammar" ? (
            <div
              id="grammar-navigation-menu"
              className="absolute right-0 top-full z-30 mt-2 w-72 rounded-xl border border-border bg-card p-2 shadow-lg"
            >
              {grammarLinks.map((link) => (
                <HeaderMenuLink
                  key={link.href}
                  href={link.href}
                  isActive={pathname === link.href}
                  onClick={closeMenu}
                >
                  {link.label}
                </HeaderMenuLink>
              ))}
            </div>
          ) : null}
        </div>

        <HeaderLink
          href={howToUseGuide.path}
          isActive={pathname === howToUseGuide.path}
          onClick={closeMenu}
        >
          How to use
        </HeaderLink>
      </div>

      <button
        ref={mobileButtonRef}
        type="button"
        aria-expanded={openMenu === "mobile"}
        aria-controls="mobile-navigation-menu"
        onClick={() =>
          setOpenMenu((current) => (current === "mobile" ? null : "mobile"))
        }
        className={`${navigationControlClass(false, true)} md:hidden`}
      >
        Menu
        <ChevronIcon isOpen={openMenu === "mobile"} />
      </button>

      {openMenu === "mobile" ? (
        <div
          id="mobile-navigation-menu"
          className="absolute right-0 top-full z-30 mt-2 w-[min(19rem,calc(100vw-2rem))] rounded-xl border border-border bg-card p-2 shadow-lg md:hidden"
        >
          <HeaderMenuLink
            href="/"
            isActive={pathname === "/"}
            onClick={closeMenu}
          >
            Search
          </HeaderMenuLink>
          <p className="px-3 pb-1 pt-3 text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            Grammar
          </p>
          {grammarLinks.map((link) => (
            <HeaderMenuLink
              key={link.href}
              href={link.href}
              isActive={pathname === link.href}
              onClick={closeMenu}
            >
              {link.label}
            </HeaderMenuLink>
          ))}
          <div className="my-2 border-t border-border" />
          <HeaderMenuLink
            href={howToUseGuide.path}
            isActive={pathname === howToUseGuide.path}
            onClick={closeMenu}
          >
            How to use
          </HeaderMenuLink>
        </div>
      ) : null}

      <ThemeToggle />
    </nav>
  );
};

export default HeaderNavigation;

function HeaderLink({
  children,
  href,
  isActive,
  onClick,
}: {
  children: React.ReactNode;
  href: string;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      onClick={onClick}
      className={navigationControlClass(isActive)}
    >
      {children}
    </Link>
  );
}

function HeaderMenuLink({
  children,
  href,
  isActive,
  onClick,
}: {
  children: React.ReactNode;
  href: string;
  isActive: boolean;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      aria-current={isActive ? "page" : undefined}
      onClick={onClick}
      className={`block rounded-lg px-3 py-2.5 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${
        isActive
          ? "bg-secondary text-accent-foreground"
          : "text-secondary-foreground hover:bg-secondary hover:text-accent-foreground"
      }`}
    >
      {children}
    </Link>
  );
}

function navigationControlClass(isActive: boolean, isCompact = false) {
  return `inline-flex min-h-10 items-center gap-1 rounded-lg ${isCompact ? "px-2" : "px-3"} text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
    isActive
      ? "bg-secondary text-accent-foreground"
      : "text-secondary-foreground hover:bg-secondary hover:text-accent-foreground"
  }`;
}

function ChevronIcon({ isOpen }: { isOpen: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      fill="none"
      className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`}
    >
      <path
        d="m6 8 4 4 4-4"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.75"
      />
    </svg>
  );
}
