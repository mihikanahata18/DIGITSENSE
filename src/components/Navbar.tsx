"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Bookmark, Compass, Search, Activity } from "lucide-react";
import { DealSenseMark } from "@/components/RetailerLogo";
import { cn } from "@/lib/utils";

interface HealthState {
  tinyfish_configured: boolean;
  llm_mode: string;
  storage_mode: string;
}

export function Navbar() {
  const pathname = usePathname();
  const [health, setHealth] = useState<HealthState | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) setHealth(data);
      })
      .catch(() => {});
  }, []);

  const navItems = [
    { href: "/", label: "Overview", icon: Compass },
    { href: "/search", label: "Compare Live", icon: Search },
    { href: "/history", label: "Saved & History", icon: Bookmark },
  ];

  return (
    <header className="sticky top-0 z-40 border-b border-[#E8EBF1] bg-white/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link href="/" className="flex items-center gap-3 group">
          <DealSenseMark className="transition-transform group-hover:scale-105" />
          <div>
            <div className="flex items-center gap-2">
              <span className="text-base font-semibold tracking-tight text-[#172033]">
                DealSense
              </span>
              <span className="hidden sm:inline-flex items-center rounded-full bg-[#625BEE]/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#625BEE]">
                Live AI
              </span>
            </div>
            <p className="hidden sm:block text-[11px] text-[#788397]">
              True payable price intelligence
            </p>
          </div>
        </Link>

        <nav className="flex items-center gap-1 sm:gap-2">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/"
                ? pathname === "/"
                : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-[#625BEE]/10 text-[#625BEE]"
                    : "text-[#788397] hover:bg-[#F1F4FA] hover:text-[#172033]"
                )}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden md:inline">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <div
            className={cn(
              "flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
              health?.tinyfish_configured
                ? "border-[#159B72]/25 bg-[#159B72]/8 text-[#159B72]"
                : "border-amber-200 bg-amber-50 text-amber-800"
            )}
            title={
              health
                ? `TinyFish: ${health.tinyfish_configured ? "Connected" : "Missing key"} | AI: ${health.llm_mode} | Store: ${health.storage_mode}`
                : "Checking engine status"
            }
          >
            <Activity className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {health === null
                ? "Checking..."
                : health.tinyfish_configured
                  ? "TinyFish Live"
                  : "TinyFish Key Missing"}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
