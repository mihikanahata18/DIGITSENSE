import type { RetailerId } from "@/types/dealsense";
import { cn } from "@/lib/utils";

export function DealSenseMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "flex h-9 w-9 items-center justify-center rounded-xl bg-[#625BEE] text-white shadow-sm",
        className
      )}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M4 7.5C4 5.567 5.567 4 7.5 4H13.5L20 10.5V16.5C20 18.433 18.433 20 16.5 20H7.5C5.567 20 4 18.433 4 16.5V7.5Z"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path
          d="M9 12.5L11.2 14.7L15.5 10"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  );
}

export function RetailerLogo({
  retailer,
  size = "md",
}: {
  retailer: RetailerId;
  size?: "sm" | "md";
}) {
  const box = size === "sm" ? "h-7 w-7 text-[11px]" : "h-9 w-9 text-xs";

  switch (retailer) {
    case "amazon":
      return (
        <div
          className={cn(
            box,
            "flex shrink-0 items-center justify-center rounded-xl bg-[#232F3E] text-white font-bold tracking-tight"
          )}
          title="Amazon India"
        >
          <span className="relative leading-none">
            a
            <span className="block h-[2px] w-3.5 rounded-full bg-[#FF9900] mt-0.5" />
          </span>
        </div>
      );
    case "flipkart":
      return (
        <div
          className={cn(
            box,
            "flex shrink-0 items-center justify-center rounded-xl bg-[#2874F0] text-[#FFE500] font-extrabold italic"
          )}
          title="Flipkart"
        >
          f
        </div>
      );
    case "croma":
      return (
        <div
          className={cn(
            box,
            "flex shrink-0 items-center justify-center rounded-xl bg-[#121212] text-[#00E9BF] font-bold tracking-tight"
          )}
          title="Croma"
        >
          c
        </div>
      );
    case "reliance_digital":
      return (
        <div
          className={cn(
            box,
            "flex shrink-0 items-center justify-center rounded-xl bg-[#E42529] text-white font-bold tracking-tight"
          )}
          title="Reliance Digital"
        >
          RD
        </div>
      );
  }
}
