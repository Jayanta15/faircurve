import { Printer, ShieldCheck } from "lucide-react";
import { useGetExecutiveReport } from "@workspace/api-client-react";
import { PageHeader, Panel, Pill, ErrorState, SkeletonGrid } from "@/components/kit";
import { Button } from "@/components/ui/button";
import { aed, dec, label, pctRaw, PHASE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

export default function Report() {
  const { data, isLoading, isError, refetch } = useGetExecutiveReport();
  const t = data?.trainingReadiness;
  const ready = t && t.totalSessions ? (t.completedSessions / t.totalSessions) * 100 : 0;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Executive Benchmark Report"
        title={<>The 60-day brief, <span className="italic text-primary">board ready</span>.</>}
        sub={data ? `Prepared for ${data.preparedFor} | ${new Date(data.generatedDate).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}` : undefined}
        right={<Button onClick={() => window.print()} className="no-print" disabled={!data} data-testid="button-print"><Printer className="mr-1.5 h-4 w-4" /> Print / export PDF</Button>}
      />
      {isLoading && <SkeletonGrid />}
      {isError && <ErrorState onRetry={() => refetch()} />}
      {data && (
        <>
          <section className="rise girih relative overflow-hidden rounded-lg bg-ink p-6 text-sidebar-foreground md:p-8">
            <div className="text-[10.5px] uppercase tracking-[0.2em] text-brass">Headline</div>
            <p className="font-display mt-2 max-w-4xl text-[24px] leading-snug text-sidebar-accent-foreground md:text-[30px]" data-testid="text-headline">{data.headlineSummary}</p>
          </section>

          <div className="grid gap-4 lg:grid-cols-5">
            <Panel kicker="Findings" title="Key takeaways" className="lg:col-span-3">
              <ol className="space-y-2.5">
                {data.keyFindings.map((f, i) => (
                  <li key={i} className="flex gap-3 text-[13px] leading-snug">
                    <span className="font-num mt-0.5 text-[11px] text-brass">{String(i + 1).padStart(2, "0")}</span>
                    <span>{f}</span>
                  </li>
                ))}
              </ol>
            </Panel>
            <Panel kicker="Attestations" title="Sharia and CBUAE compliance" className="lg:col-span-2">
              <ul className="space-y-2">
                {data.shariaGuardrailsSummary.map((g, i) => (
                  <li key={i} className="flex gap-2 text-[12.5px] leading-snug">
                    <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-teal" />
                    <span>{g}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          </div>

          <Panel kicker="Benchmarks" title="Multi-product model benchmark" bodyClass="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                  <tr>{["Product", "AUC base", "AUC challenger", "Gini gain", "Default reduction", "Avg PD", "CVA savings", "Thin-file gain", "Recommendation"].map((h) => <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {data.benchmarks.map((b) => (
                    <tr key={b.productId} className="border-t border-border align-top hover:bg-accent/30" data-testid={`row-benchmark-${b.productId}`}>
                      <td className="px-3 py-2.5 font-medium">{b.productName}<div className="mt-0.5"><Pill tone="brass">{b.shariaStructure}</Pill></div></td>
                      <td className="font-num px-3 py-2.5 text-muted-foreground">{dec(b.baselineAuc)}</td>
                      <td className="font-num px-3 py-2.5 font-medium text-teal">{dec(b.challengerAuc)}</td>
                      <td className="font-num px-3 py-2.5">+{dec(b.giniGain)}</td>
                      <td className="font-num px-3 py-2.5">{Math.round(b.defaultRateReductionBps)} bps</td>
                      <td className="font-num px-3 py-2.5">{pctRaw(b.avgPdChallengerPercent)}</td>
                      <td className="font-num px-3 py-2.5 text-[hsl(30_70%_32%)]">{aed(b.cvaSavingsAed, true)}</td>
                      <td className="font-num px-3 py-2.5">+{pctRaw(b.thinFileInclusionGainPercent, 1)}</td>
                      <td className="max-w-[260px] px-3 py-2.5 text-[11.5px]">{b.recommendedAction}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>

          <div className="grid gap-4 lg:grid-cols-5">
            {t && (
              <Panel kicker="People" title="Team training readiness" className="lg:col-span-2">
                <div className="flex items-center gap-5">
                  <svg viewBox="0 0 80 80" className="h-24 w-24 shrink-0 -rotate-90">
                    <circle cx="40" cy="40" r="32" fill="none" stroke="hsl(var(--muted))" strokeWidth="7" />
                    <circle cx="40" cy="40" r="32" fill="none" stroke="hsl(var(--teal))" strokeWidth="7" strokeLinecap="round" strokeDasharray={`${(ready / 100) * 201} 201`} />
                  </svg>
                  <div>
                    <div className="font-num text-[26px]">{ready.toFixed(0)}%</div>
                    <div className="text-[12px] text-muted-foreground">{t.completedSessions} of {t.totalSessions} sessions | team of {t.teamSize}</div>
                  </div>
                </div>
                <div className="mt-4 flex flex-wrap gap-1.5">{t.focusAreas.map((f) => <Pill key={f} tone="teal">{f}</Pill>)}</div>
              </Panel>
            )}
            <Panel kicker="Timeline" title="Rollout timeline" className="lg:col-span-3" bodyClass="p-0">
              <ol className="relative">
                {[...data.rolloutTimeline].sort((a, b) => a.targetDay - b.targetDay).map((i) => (
                  <li key={i.id} className="flex items-start gap-3 border-b border-border px-4 py-2 last:border-0 hover:bg-accent/20">
                    <span className="font-num w-14 shrink-0 text-[11px] text-muted-foreground">Day {i.targetDay}</span>
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rotate-45", i.status === "completed" ? "bg-teal" : i.status === "at_risk" ? "bg-clay" : i.status === "in_progress" ? "bg-brass" : "bg-mauve")} />
                    <div className="min-w-0 flex-1">
                      <div className="text-[12.5px] font-medium">{i.title}</div>
                      <div className="text-[10.5px] text-muted-foreground">{PHASE_LABEL[i.phase]} | {label(i.category)} | {label(i.status)}{i.shariaSignOff !== "not_required" ? ` | SSB ${label(i.shariaSignOff)}` : ""}</div>
                    </div>
                  </li>
                ))}
              </ol>
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}
