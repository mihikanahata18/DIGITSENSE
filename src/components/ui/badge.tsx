import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "bg-[#F1F4FA] text-[#172033] border border-[#E8EBF1]",
        accent: "bg-[#625BEE]/10 text-[#625BEE] border border-[#625BEE]/20",
        verified: "bg-[#159B72]/10 text-[#159B72] border border-[#159B72]/25",
        warning: "bg-amber-50 text-amber-800 border border-amber-200",
        error: "bg-red-50 text-red-700 border border-red-200",
        neutral: "bg-slate-100 text-slate-600 border border-slate-200",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
