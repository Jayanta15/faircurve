import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useSearch } from "wouter";
import { Area, AreaChart, Bar, CartesianGrid, ComposedChart, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Calculator, ShieldCheck, TrendingDown, TrendingUp } from "lucide-react";
import {
  useGetProductEvaluation,
  getGetProductEvaluationQueryKey,
  useListCreditProducts,
  useCalculateCva,
  type CreditProduct,
  type CvaCalculationInput,
} from "@workspace/api-client-react";
import { PageHeader, Panel, Stat, Pill, ErrorState, SkeletonGrid, ProductSwitcher, EmptyState, tooltipStyle, axisTick } from "@/components/kit";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { aed, bps, dec, label, num, pctRaw } from "@/lib/format";
import { cn } from "@/lib/utils";

const CAT_TONE: Record<string, "teal" | "brass" | "mauve" | "ink"> = { bureau: "mauve", cash_flow: "teal", behavioral: "ink", sharia_affordability: "brass" };
const SEV_TONE: Record<string, "clay" | "brass" | "muted"> = { high: "clay", medium: "brass", low: "muted" };

export default function Evaluation() {
  const search = useSearch();
  const [, setLocation] = useLocation();
  const { data: products } = useListCreditProducts();
  const qp = new URLSearchParams(search).get("product");
  const productId = qp ?? products?.[0]?.id ?? "";
  const setProduct = (id: string) => setLocation(`/evaluation?product=${id}`);

  const { data, isLoading, isError, refetch } = useGetProductEvaluation(productId, {
    query: { enabled: !!productId, queryKey: getGetProductEvaluationQueryKey(productId) },
  });

  const s = data?.cvaSummary;
  const drivers = useMemo(() => [...(data?.featureDrivers ?? [])].sort((a, b) => b.importancePercent - a.importancePercent), [data]);
  const maxImp = drivers[0]?.importancePercent ?? 1;
  const gaps = useMemo(() => {
    const o = { high: 0, medium: 1, low: 2 } as Record<string, number>;
    return [...(data?.modelGaps ?? [])].sort((a, b) => o[a.severity] - o[b.severity]);
  }, [data]);

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Model Evaluation | CFA Level II CVA & PD"
        title={<>Scorecard against <span className="italic text-primary">challenger</span>, priced to the dirham.</>}
        sub="Discrimination, calibration, explainability and the hazard-rate CVA term structure for each Sharia-compliant product line."
        right={<ProductSwitcher value={productId} onChange={setProduct} />}
      />
      {(isLoading || !productId) && <SkeletonGrid />}
      {isError && <ErrorState onRetry={() => refetch()} />}
      {data && s && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <Stat label="AUC-ROC" value={dec(data.product.challenger.aucRoc)} sub={`Baseline ${dec(data.product.baseline.aucRoc)}`} tone="good" />
            <Stat label="Gini" value={dec(data.product.challenger.giniCoefficient)} sub={`Baseline ${dec(data.product.baseline.giniCoefficient)}`} tone="good" />
            <Stat label="KS statistic" value={dec(data.product.challenger.ksStatistic)} sub={`Baseline ${dec(data.product.baseline.ksStatistic)}`} />
            <Stat label="Cumulative PD" value={pctRaw(s.cumulativePdChallengerPercent)} sub={`Baseline ${pctRaw(s.cumulativePdBaselinePercent)}`} />
            <Stat label="CVA savings" value={aed(s.cvaSavingsAed, true)} sub={`${aed(s.baselineCvaAed, true)} to ${aed(s.challengerCvaAed, true)}`} tone="brass" />
            <Stat label="Implied spread" value={bps(s.impliedSpreadChallengerBps)} sub={`Baseline ${bps(s.impliedSpreadBaselineBps)}`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Panel kicker="Discrimination" title="ROC curve comparison" right={<span className="font-num text-[11px] text-muted-foreground">AUC {dec(data.product.baseline.aucRoc)} vs {dec(data.product.challenger.aucRoc)}</span>}>
              <div className="h-64">
                <ResponsiveContainer>
                  <AreaChart data={data.rocCurve.map((r) => ({ ...r, chance: r.fpr }))}>
                    <defs>
                      <linearGradient id="gc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="hsl(var(--teal))" stopOpacity={0.25} /><stop offset="1" stopColor="hsl(var(--teal))" stopOpacity={0} /></linearGradient>
                    </defs>
                    <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 4" />
                    <XAxis dataKey="fpr" type="number" domain={[0, 1]} tick={axisTick} tickFormatter={(v) => v.toFixed(1)} label={{ value: "False positive rate", position: "insideBottom", offset: -2, fontSize: 10, fill: "hsl(var(--muted-foreground))" }} />
                    <YAxis domain={[0, 1]} tick={axisTick} width={32} tickFormatter={(v) => v.toFixed(1)} />
                    <Tooltip {...tooltipStyle} formatter={(v: number) => v.toFixed(3)} labelFormatter={(v) => `FPR ${Number(v).toFixed(2)}`} />
                    <Legend iconType="plainline" wrapperStyle={{ fontSize: 11 }} />
                    <Area type="monotone" dataKey="challengerTpr" name="Challenger ML" stroke="hsl(var(--teal))" strokeWidth={2} fill="url(#gc)" />
                    <Area type="monotone" dataKey="baselineTpr" name="Baseline" stroke="hsl(var(--mauve))" strokeWidth={1.6} fill="none" />
                    <Area type="linear" dataKey="chance" name="Random" stroke="hsl(var(--border))" strokeDasharray="4 4" fill="none" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel kicker="Calibration" title="Decile lift and PD distribution">
              <div className="h-64">
                <ResponsiveContainer>
                  <ComposedChart data={data.decileLift}>
                    <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="2 4" />
                    <XAxis dataKey="decile" tick={axisTick} tickFormatter={(v) => `D${v}`} />
                    <YAxis yAxisId="l" tick={axisTick} width={34} />
                    <YAxis yAxisId="r" orientation="right" tick={axisTick} width={34} />
                    <Tooltip {...tooltipStyle} formatter={(v: number) => v.toFixed(2)} labelFormatter={(v) => `Decile ${v}`} />
                    <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                    <Bar yAxisId="l" dataKey="baselineBadRate" name="Baseline bad rate" fill="hsl(var(--mauve))" radius={[2, 2, 0, 0]} />
                    <Bar yAxisId="l" dataKey="challengerBadRate" name="Challenger bad rate" fill="hsl(var(--teal))" radius={[2, 2, 0, 0]} />
                    <Line yAxisId="r" dataKey="avgPdPercent" name="Avg PD %" stroke="hsl(var(--brass))" strokeWidth={2} dot={{ r: 2.5 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Panel kicker="Explainability" title="SHAP feature drivers" className="lg:col-span-3" bodyClass="p-0">
              {drivers.length === 0 ? <div className="p-4"><EmptyState title="No drivers reported" sub="SHAP attribution has not been computed for this product yet." /></div> : (
                <ul className="divide-y divide-border">
                  {drivers.map((f) => (
                    <li key={f.feature} className="group px-4 py-2.5 transition-colors hover:bg-accent/30">
                      <div className="flex items-center gap-3">
                        {f.impactDirection === "protective" ? <TrendingDown className="h-3.5 w-3.5 shrink-0 text-teal" /> : <TrendingUp className="h-3.5 w-3.5 shrink-0 text-clay" />}
                        <span className="w-48 shrink-0 truncate text-[12.5px] font-medium">{f.feature}</span>
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                          <div className={cn("h-full rounded-full transition-all duration-500", f.impactDirection === "protective" ? "bg-teal" : "bg-clay")} style={{ width: `${(f.importancePercent / maxImp) * 100}%` }} />
                        </div>
                        <span className="font-num w-12 text-right text-[12px]">{f.importancePercent.toFixed(1)}%</span>
                        <Pill tone={CAT_TONE[f.category]} className="hidden sm:inline-flex">{label(f.category)}</Pill>
                      </div>
                      <p className="mt-1 pl-[26px] text-[11.5px] leading-snug text-muted-foreground">{f.ethicalNote}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel kicker="Remediation" title={`Prioritized model gaps (${gaps.length})`} className="lg:col-span-2" bodyClass="p-3 space-y-2">
              {gaps.length === 0 ? <EmptyState title="No open gaps" sub="The challenger passes every validation check for this product." /> : gaps.map((g) => (
                <div key={g.id} className="lift rounded-md border border-border bg-background/60 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="text-[12.5px] font-semibold leading-snug">{g.title}</div>
                    <Pill tone={SEV_TONE[g.severity]}>{g.severity}</Pill>
                  </div>
                  <div className="font-num mt-1.5 text-[11px] text-muted-foreground">{g.statisticalEvidence}</div>
                  <div className="mt-1.5 text-[11.5px]">{g.recommendation}</div>
                  <div className="font-num mt-1.5 text-[11px] text-teal">Expected Gini lift +{dec(g.expectedGiniLift, 3)}</div>
                </div>
              ))}
            </Panel>
          </div>

          <Panel kicker="CFA Level II | Hazard-rate valuation" title="CVA and PD term structure" bodyClass="p-0"
            right={<div className="font-num hidden gap-4 text-[11px] md:flex"><span>VND {aed(s.vndAed, true)}</span><span>RR {pctRaw(s.recoveryRatePercent, 1)}</span><span>LGD {pctRaw(s.lgdPercent, 1)}</span><span>Sukuk {pctRaw(s.benchmarkSukukRatePercent)}</span></div>}>
            <div className="grid gap-px bg-border sm:grid-cols-2">
              <FV label="Fair value, Baseline" v={s.fairValueBaselineAed} cva={s.baselineCvaAed} spread={s.impliedSpreadBaselineBps} />
              <FV label="Fair value, Challenger" v={s.fairValueChallengerAed} cva={s.challengerCvaAed} spread={s.impliedSpreadChallengerBps} good />
            </div>
            <TermTable rows={s.termStructure} />
          </Panel>

          <CvaCalculator key={data.product.id} product={data.product} />
        </>
      )}
    </div>
  );
}

function FV({ label: l, v, cva, spread, good }: { label: string; v: number; cva: number; spread: number; good?: boolean }) {
  return (
    <div className="bg-card px-4 py-3">
      <div className="text-[10.5px] uppercase tracking-wider text-muted-foreground">{l}</div>
      <div className={cn("font-num text-[20px]", good && "text-teal")}>{aed(v)}</div>
      <div className="font-num text-[11px] text-muted-foreground">CVA {aed(cva)} | spread {bps(spread)}</div>
    </div>
  );
}

function TermTable({ rows }: { rows: import("@workspace/api-client-react").CvaPeriodRow[] }) {
  const tot = rows.reduce((a, r) => a + r.pvExpectedLossAed, 0);
  return (
    <div className="overflow-x-auto">
      <table className="font-num w-full text-[11.5px]">
        <thead className="bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
          <tr>{["Period", "Exposure", "Recovery", "LGD", "Hazard", "Survival", "Uncond. PD", "Cum. PD", "Exp. loss", "DF", "PV of EL"].map((h) => <th key={h} className="px-3 py-2 text-right font-medium first:text-left">{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.period} className="border-t border-border transition-colors hover:bg-accent/30">
              <td className="px-3 py-1.5 font-sans font-medium">{r.periodLabel}</td>
              <td className="px-3 text-right">{num(r.expectedExposureAed)}</td>
              <td className="px-3 text-right">{num(r.recoveryAed)}</td>
              <td className="px-3 text-right">{num(r.lgdAed)}</td>
              <td className="px-3 text-right">{pctRaw(r.hazardRatePercent)}</td>
              <td className="px-3 text-right">{pctRaw(r.survivalProbPercent)}</td>
              <td className="px-3 text-right">{pctRaw(r.unconditionalPdPercent)}</td>
              <td className="px-3 text-right">{pctRaw(r.cumulativePdPercent)}</td>
              <td className="px-3 text-right">{num(r.expectedLossAed)}</td>
              <td className="px-3 text-right">{r.discountFactor.toFixed(4)}</td>
              <td className="px-3 text-right font-medium text-ink">{num(r.pvExpectedLossAed)}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-ink/30 bg-accent/40 font-medium">
            <td className="px-3 py-2 font-sans" colSpan={10}>CVA = sum of PV of expected loss</td>
            <td className="px-3 text-right text-ink">{aed(tot)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function CvaCalculator({ product }: { product: CreditProduct }) {
  const [input, setInput] = useState<CvaCalculationInput>(() => ({
    exposureAed: Math.min(50000000, Math.max(1000, Math.round(product.avgTicketAed))),
    tenorYears: Math.min(10, Math.max(1, Math.round(product.defaultTenorYears))),
    annualHazardRatePercent: Math.min(25, Math.max(0.1, +product.challenger.avgAnnualPdPercent.toFixed(2))),
    recoveryRatePercent: product.recoveryRatePercent,
    benchmarkSukukRatePercent: product.benchmarkSukukRatePercent,
    murabahaProfitRatePercent: product.profitMarginPercent,
    amortizing: true,
  }));
  const calc = useCalculateCva();
  const mutateRef = useRef(calc.mutate);
  mutateRef.current = calc.mutate;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => mutateRef.current({ productId: product.id, data: input }), 280);
    return () => clearTimeout(timer.current);
  }, [input, product.id]);

  const set = <K extends keyof CvaCalculationInput>(k: K, v: CvaCalculationInput[K]) => setInput((p) => ({ ...p, [k]: v }));
  const r = calc.data;

  const sliders: { k: keyof CvaCalculationInput; l: string; min: number; max: number; step: number; fmt: (v: number) => string }[] = [
    { k: "exposureAed", l: "Exposure", min: 1000, max: Math.max(1000000, product.avgTicketAed * 4), step: 1000, fmt: (v) => aed(v) },
    { k: "tenorYears", l: "Tenor", min: 1, max: 10, step: 1, fmt: (v) => `${v} yr` },
    { k: "annualHazardRatePercent", l: "Annual hazard rate", min: 0.1, max: 25, step: 0.1, fmt: (v) => `${v.toFixed(1)}%` },
    { k: "recoveryRatePercent", l: "Recovery rate", min: 0, max: 90, step: 1, fmt: (v) => `${v.toFixed(0)}%` },
    { k: "benchmarkSukukRatePercent", l: "Sukuk benchmark rate", min: 0.5, max: 15, step: 0.05, fmt: (v) => `${v.toFixed(2)}%` },
    { k: "murabahaProfitRatePercent", l: "Murabaha profit rate", min: 0, max: 25, step: 0.05, fmt: (v) => `${v.toFixed(2)}%` },
  ];

  return (
    <Panel kicker="Interactive | CFA L2" title={<span className="flex items-center gap-2"><Calculator className="h-4 w-4 text-brass" /> CVA and PD calculator</span>}
      right={calc.isPending ? <span className="text-[11px] text-muted-foreground">Repricing...</span> : <Pill tone="teal"><ShieldCheck className="h-3 w-3" /> Live</Pill>}
      bodyClass="grid gap-5 lg:grid-cols-[320px_1fr]">
      <div className="space-y-4">
        {sliders.map((s) => (
          <div key={s.k}>
            <div className="mb-1.5 flex justify-between text-[12px]"><span className="text-muted-foreground">{s.l}</span><span className="font-num font-medium">{s.fmt(input[s.k] as number)}</span></div>
            <Slider data-testid={`slider-${s.k}`} min={s.min} max={s.max} step={s.step} value={[input[s.k] as number]} onValueChange={([v]) => set(s.k, v as never)} />
          </div>
        ))}
        <label className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-[12px]">
          <span>Amortizing structure<span className="block text-[10.5px] text-muted-foreground">Declining exposure per period</span></span>
          <Switch data-testid="switch-amortizing" checked={input.amortizing} onCheckedChange={(v) => set("amortizing", v)} />
        </label>
      </div>
      <div className="min-w-0 space-y-4">
        {calc.isError && <ErrorState message="Inputs were rejected or the pricing engine failed." onRetry={() => calc.mutate({ productId: product.id, data: input })} />}
        <div className={cn("grid grid-cols-2 gap-3 transition-opacity md:grid-cols-4", calc.isPending && "opacity-60")}>
          <Stat label="Total CVA" value={r ? aed(r.totalCvaAed) : "-"} sub={r ? `${pctRaw(r.cvaPercentOfVnd)} of VND` : ""} tone="brass" testId="text-calc-cva" />
          <Stat label="Fair value" value={r ? aed(r.fairValueAed, true) : "-"} sub={r ? `VND ${aed(r.vndAed, true)}` : ""} />
          <Stat label="Cumulative PD" value={r ? pctRaw(r.cumulativePdPercent) : "-"} sub={r ? `Survival ${pctRaw(r.finalSurvivalProbPercent)}` : ""} />
          <Stat label="Implied spread" value={r ? bps(r.impliedCreditSpreadBps) : "-"} sub={r ? `LGD ${pctRaw(r.lgdPercent, 1)}` : ""} />
        </div>
        <div className="h-48 rounded-md border border-border p-2">
          {r && (
            <ResponsiveContainer>
              <LineChart data={r.termStructure}>
                <CartesianGrid stroke="hsl(var(--border))" strokeDasharray="2 4" />
                <XAxis dataKey="periodLabel" tick={axisTick} />
                <YAxis yAxisId="l" tick={axisTick} width={40} />
                <YAxis yAxisId="r" orientation="right" tick={axisTick} width={34} />
                <Tooltip {...tooltipStyle} formatter={(v: number) => v.toFixed(2)} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Line yAxisId="l" dataKey="pvExpectedLossAed" name="PV of EL (AED)" stroke="hsl(var(--brass))" strokeWidth={2} dot={false} />
                <Line yAxisId="r" dataKey="cumulativePdPercent" name="Cum. PD %" stroke="hsl(var(--clay))" strokeWidth={1.6} dot={false} />
                <Line yAxisId="r" dataKey="survivalProbPercent" name="Survival %" stroke="hsl(var(--teal))" strokeWidth={1.6} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
        {r && <div className="rounded-md border border-border"><TermTable rows={r.termStructure} /></div>}
        <p className="text-[11px] text-muted-foreground">
          {product.name} ({product.shariaStructure}): profit is a fixed Murabaha mark-up on the asset sale, discounted at the Sukuk benchmark curve. No interest accrues and no late-payment penalty enters the valuation.
        </p>
      </div>
    </Panel>
  );
}
