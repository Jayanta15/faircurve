import { useState, type ReactNode } from "react";
import { Link, useLocation } from "wouter";
import { LayoutGrid, Microscope, SlidersHorizontal, Route as RouteIcon, FileText, Menu, X } from "lucide-react";
import { cn } from "@/lib/utils";

const NAV = [
  { href: "/", label: "Portfolio Overview", icon: LayoutGrid, code: "01" },
  { href: "/evaluation", label: "Model Evaluation & CVA", icon: Microscope, code: "02" },
  { href: "/simulator", label: "Policy Simulator", icon: SlidersHorizontal, code: "03" },
  { href: "/roadmap", label: "60-Day Roadmap", icon: RouteIcon, code: "04" },
  { href: "/report", label: "Executive Report", icon: FileText, code: "05" },
];

function Mark() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8" aria-hidden>
      <rect x="6" y="6" width="20" height="20" fill="none" stroke="hsl(var(--brass))" strokeWidth="1.4" />
      <rect x="6" y="6" width="20" height="20" fill="none" stroke="hsl(var(--brass))" strokeWidth="1.4" transform="rotate(45 16 16)" />
      <circle cx="16" cy="16" r="3" fill="hsl(var(--brass))" />
    </svg>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [open, setOpen] = useState(false);
  const nav = (
    <nav className="flex flex-col gap-0.5 px-3">
      {NAV.map((n) => {
        const active = n.href === "/" ? location === "/" : location.startsWith(n.href);
        return (
          <Link
            key={n.href}
            href={n.href}
            onClick={() => setOpen(false)}
            data-testid={`link-nav-${n.code}`}
            className={cn(
              "group relative flex items-center gap-3 rounded-md px-3 py-2 text-[13px] transition-all duration-200",
              active ? "bg-sidebar-accent text-sidebar-accent-foreground" : "text-sidebar-foreground/65 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
            )}
          >
            <span className={cn("absolute left-0 top-2 bottom-2 w-[2px] rounded-full bg-brass transition-all", active ? "opacity-100" : "opacity-0 group-hover:opacity-40")} />
            <n.icon className={cn("h-4 w-4 transition-transform group-hover:scale-110", active && "text-brass")} />
            <span className="flex-1">{n.label}</span>
            <span className="font-num text-[10px] text-sidebar-foreground/35">{n.code}</span>
          </Link>
        );
      })}
    </nav>
  );
  const brand = (
    <div className="flex items-center gap-3 px-5 py-5">
      <Mark />
      <div>
        <div className="font-display text-[22px] leading-none text-sidebar-accent-foreground">FairCurve</div>
        <div className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-sidebar-foreground/55">Credit Intelligence</div>
      </div>
    </div>
  );
  const foot = (
    <div className="mt-auto space-y-2 border-t border-sidebar-border px-5 py-4 text-[11px] text-sidebar-foreground/55">
      <div className="flex items-center gap-2"><span className="h-1.5 w-1.5 rounded-full bg-[hsl(160_60%_50%)]" /> Prototype on synthetic data</div>
      <div className="font-num">60-day programme | UAE / MENA</div>
      <div>Sharia Supervisory Board review track</div>
    </div>
  );

  return (
    <div className="flex min-h-[100dvh] w-full">
      <aside className="no-print girih sticky top-0 hidden h-[100dvh] w-[248px] shrink-0 flex-col bg-sidebar lg:flex">
        {brand}
        <div className="px-5 pb-2 text-[10px] uppercase tracking-[0.18em] text-sidebar-foreground/40">Workbench</div>
        {nav}
        {foot}
      </aside>

      <div className="no-print fixed inset-x-0 top-0 z-40 flex items-center justify-between bg-sidebar px-3 py-1 lg:hidden">
        <div className="scale-90 origin-left">{brand}</div>
        <button onClick={() => setOpen((o) => !o)} className="rounded-md p-2 text-sidebar-foreground" data-testid="button-mobile-menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>
      {open && (
        <div className="no-print fixed inset-0 top-[60px] z-30 flex flex-col bg-sidebar pt-3 lg:hidden">{nav}{foot}</div>
      )}

      <main className="min-w-0 flex-1 px-4 pb-16 pt-[84px] md:px-8 lg:pt-7">
        <div className="mx-auto max-w-[1440px]">
          <div className="no-print mb-5 rounded-md border border-border bg-muted/60 px-4 py-2.5 text-[12px] leading-relaxed text-muted-foreground" data-testid="banner-prototype">
            <span className="font-semibold text-foreground">Prototype.</span> Portfolio sizes, borrower counts and baseline vs challenger results are an illustrative scenario, not live bank data. A separate Python pipeline trains a Monotonic XGBoost model on 2,000 synthetic thin-file profiles, which scores AUC-ROC 0.742, Gini 0.484, KS 0.370 on a 400-profile holdout.
          </div>
          {children}
        </div>
      </main>
    </div>
  );
}
