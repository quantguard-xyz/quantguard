"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { NAV } from "@/config/nav";
import { NavWallet } from "@/components/wallet/WalletButton";
import { CloseIcon, MenuIcon } from "@/components/site/Icons";
import { Wordmark } from "@/components/site/Mark";
import { LedgerChip } from "@/components/site/LedgerChip";

export function SiteHeader() {
  const path = usePathname();
  // The menu belongs to the page it was opened on: navigating closes it without an effect.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === path;
  const active = (href: string) => (href === "/" ? path === "/" : path.startsWith(href));
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-night/85 backdrop-blur-md" data-testid="header">
      <div className="qg-wrap flex h-16 items-center gap-3">
        <Link href="/" aria-label="QuantGuard home" className="shrink-0">
          <Wordmark />
        </Link>
        <nav aria-label="Main" className="ml-4 hidden items-center gap-1 lg:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`rounded-full px-3 py-1.5 text-[14px] transition-colors ${active(n.href) ? "bg-white/10 text-ink" : "text-muted hover:text-ink"}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex min-w-0 items-center gap-2">
          <span className="hidden xl:inline-flex">
            <LedgerChip />
          </span>
          <NavWallet />
          <button type="button" className="qg-iconbtn lg:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpenAt(open ? null : path)} data-testid="menu-toggle">
            {open ? <CloseIcon size={16} /> : <MenuIcon size={16} />}
          </button>
        </div>
      </div>
      {open ? (
        <nav aria-label="Mobile" className="border-t border-line bg-night lg:hidden" data-testid="mobile-nav">
          <div className="qg-wrap grid gap-1 py-3">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className={`rounded-xl px-3 py-2.5 text-[15px] ${active(n.href) ? "bg-white/10" : "text-muted"}`}>
                {n.label}
              </Link>
            ))}
            <Link href="/about-probe" className="rounded-xl px-3 py-2.5 text-[15px] text-muted">About our checks</Link>
            <Link href="/roadmap" className="rounded-xl px-3 py-2.5 text-[15px] text-muted">Roadmap</Link>
            <div className="px-3 pt-2">
              <LedgerChip />
            </div>
          </div>
        </nav>
      ) : null}
    </header>
  );
}
