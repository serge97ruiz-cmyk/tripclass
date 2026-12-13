import { cva, type VariantProps } from "class-variance-authority";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export const badgeVariants = cva("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3", {
  variants: {
    variant: {
      default: "bg-navy-50 text-navy-800",
      accent: "bg-accent-50 text-accent-700",
      outline: "border border-border text-muted",
      demo: "bg-amber-100 text-amber-900 font-semibold tracking-wide",
      success: "bg-green-50 text-green-800",
      warning: "bg-amber-50 text-amber-800",
      danger: "bg-red-50 text-red-800",
      solid: "bg-navy-900 text-white",
    },
  },
  defaultVariants: { variant: "default" },
});

export function Badge({ className, variant, ...props }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[var(--radius-card)] border border-border bg-white", className)} {...props} />;
}

const alertIcons = { info: Info, success: CheckCircle2, warning: AlertTriangle, error: XCircle } as const;
const alertStyles = {
  info: "border-navy-100 bg-navy-50 text-navy-900",
  success: "border-green-200 bg-green-50 text-green-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  error: "border-red-200 bg-red-50 text-red-900",
} as const;

export function Alert({
  variant = "info", title, children, className, role,
}: { variant?: keyof typeof alertStyles; title?: ReactNode; children?: ReactNode; className?: string; role?: string }) {
  const Icon = alertIcons[variant];
  return (
    <div role={role ?? (variant === "error" ? "alert" : "status")} className={cn("flex gap-3 rounded-lg border p-4 text-sm", alertStyles[variant], className)}>
      <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
      <div className="space-y-1">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className="leading-relaxed">{children}</div>}
      </div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-md bg-surface", className)} aria-hidden />;
}

export function SectionHeading({ eyebrow, title, description, className }: { eyebrow?: string; title: ReactNode; description?: ReactNode; className?: string }) {
  return (
    <div className={cn("max-w-2xl", className)}>
      {eyebrow && <p className="mb-2 text-sm font-semibold uppercase tracking-wider text-accent-600">{eyebrow}</p>}
      <h2 className="text-3xl font-bold sm:text-4xl">{title}</h2>
      {description && <p className="mt-3 text-lg text-muted">{description}</p>}
    </div>
  );
}
