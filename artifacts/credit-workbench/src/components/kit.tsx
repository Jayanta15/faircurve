import type { ReactNode } from "react";
import { AlertTriangle, RotateCw } from "lucide-react";
import { useListCreditProducts } from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export function PageHeader({ eyebrow, title, sub, right }: { eyebrow: string; title: ReactNode; sub?: string; right?: ReactNode }) {
  return (
    <header className="rise flex flex-col gap-4 border-b border-border pb-5 md:flex-row md:items-end md:justify-between">
      <div>
        <div className="mb-1.5 flex items-center gap-2 text-[10.5px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
          <span className="h-1.5 w-1.5 rotate-45 bg-brass" />
          {eyebrow}
        </div>
        <h1 className="font-display text-[34px] leading-[1.05] text-ink md:text-[40px]" data-testid="text-page-title">{title}</h1>
        {sub && <p className="mt-2 max-w-2xl text-[13px] text-muted-foreground">{sub}</p>}
      </div>
      {right && <div className="flex flex-wrap items-center gap-2">{right}</div>}
    </header>
  );
}

export function Panel({ title, kicker, right, children, className, bodyClass }: { title?: ReactNode; kicker?: string; right?: ReactNode; children: ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn("rise print-break rounded-lg border border-card-border bg-card shadow-xs", className)}>
      {(title || right) && (
        <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-2.5">
          <div className="min-w-0">
            {kicker && <div className="text-[10px] uppercase tracking-[0.16em] text-muted-foreground">{kicker}</div>}
            <h2 className="truncate text-[13.5px] font-semibold text-foreground">{title}</h2>
          </div>
          {right}
        </div>
      )}
      <div className={cn("p-4", bodyClass)}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, tone = "default", testId }: { label: string; value: ReactNode; sub?: ReactNode; tone?: "default" | "good" | "bad" | "brass"; testId?: string }) {
  const bar = { default: "bg-primary/40", good: "bg-teal", bad: "bg-clay", brass: "bg-brass" }[tone];
  return (
    <div className="lift group relative overflow-hidden rounded-lg border border-card-border bg-card px-3.5 py-3" data-testid={testId}>
      <span className={cn("absolute left-0 top-3 bottom-3 w-[2px] rounded-full transition-all group-hover:top-0 group-hover:bottom-0", bar)} />
      <div className="text-[10.5px] font-medium uppercase tracking-[0.12em] text-muted-foreground">{label}</div>
      <div className="font-num mt-1 text-[21px] font-medium leading-tight text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-[11.5px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function Pill({ children, tone = "muted", className }: { children: ReactNode; tone?: "muted" | "teal" | "brass" | "clay" | "mauve" | "ink"; className?: string }) {
  const t = {
    muted: "bg-muted text-muted-foreground border-border",
    teal: "bg-teal/10 text-teal border-teal/25",
    brass: "bg-brass/12 text-[hsl(30_70%_30%)] border-brass/30",
    clay: "bg-clay/10 text-clay border-clay/25",
    mauve: "bg-mauve/12 text-[hsl(258_14%_38%)] border-mauve/25",
    ink: "bg-ink text-sidebar-foreground border-ink",
  }[tone];
  return <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-[4px] border px-1.5 py-[1px] text-[10.5px] font-medium", t, className)}>{children}</span>;
}

export function ErrorState({ onRetry, message }: { onRetry: () => void; message?: string }) {
  return (
    <div className="rise flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-clay/40 bg-clay/5 px-6 py-12 text-center">
      <AlertTriangle className="h-5 w-5 text-clay" />
      <div>
        <div className="text-sm font-semibold">The desk could not load this view</div>
        <div className="text-xs text-muted-foreground">{message ?? "The analytics service did not respond. Data on screen may be stale."}</div>
      </div>
      <button onClick={onRetry} data-testid="button-retry" className="inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-xs font-medium transition hover:border-primary/40 hover:text-primary">
        <RotateCw className="h-3.5 w-3.5" /> Retry
      </button>
    </div>
  );
}

export function EmptyState({ title, sub, action }: { title: string; sub: string; action?: ReactNode }) {
  return (
    <div className="girih flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border px-6 py-10 text-center">
      <div className="h-3 w-3 rotate-45 border border-brass" />
      <div className="text-sm font-semibold">{title}</div>
      <div className="max-w-sm text-xs text-muted-foreground">{sub}</div>
      {action}
    </div>
  );
}

export function SkeletonGrid({ stats = 4 }: { stats?: number }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: stats }).map((_, i) => <Skeleton key={i} className="h-[78px] rounded-lg bg-muted" />)}
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Skeleton className="h-72 rounded-lg bg-muted lg:col-span-2" />
        <Skeleton className="h-72 rounded-lg bg-muted" />
      </div>
    </div>
  );
}

export function ProductSwitcher({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const { data, isLoading } = useListCreditProducts();
  if (isLoading) return <Skeleton className="h-9 w-80 bg-muted" />;
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-border bg-card p-0.5" role="tablist">
      {(data ?? []).map((p) => (
        <button
          key={p.id}
          onClick={() => onChange(p.id)}
          data-testid={`button-product-${p.id}`}
          className={cn(
            "relative rounded-md px-3 py-1.5 text-[12px] font-medium transition-all duration-200",
            value === p.id ? "bg-ink text-sidebar-foreground shadow-sm" : "text-muted-foreground hover:text-foreground hover:bg-muted",
          )}
        >
          {p.name}
          <span className={cn("ml-1.5 text-[10px]", value === p.id ? "text-brass" : "text-muted-foreground/70")}>{p.shariaStructure}</span>
        </button>
      ))}
    </div>
  );
}

export const tooltipStyle = {
  contentStyle: {
    background: "hsl(var(--popover))",
    border: "1px solid hsl(var(--border))",
    borderRadius: 6,
    fontSize: 11.5,
    fontFamily: "var(--app-font-mono)",
    boxShadow: "var(--shadow-md)",
  },
  labelStyle: { color: "hsl(var(--muted-foreground))", marginBottom: 2 },
};
export const axisTick = { fontSize: 10.5, fill: "hsl(var(--muted-foreground))", fontFamily: "var(--app-font-mono)" };
