import { Link } from "wouter";
import { ArrowUpRight } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useGetPortfolioOverview } from "@workspace/api-client-react";
import { PageHeader, Panel, Stat, Pill, ErrorState, SkeletonGrid, tooltipStyle, axisTick } from "@/components/kit";
import { aed, dec, num, pct, pctRaw, toPct, bps } from "@/lib/format";

export default function Overview() {
  const { data, isLoading, isError, refetch } = useGetPortfolioOverview();

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Portfolio Overview | Day 60 Readout"
        title={<>Three books. <span className="italic text-primary">One verdict</span> on the challenger.</>}
        sub="Baseline scorecard versus Challenger ML across Murabaha Personal Financing, Halal BNPL and SME Working Capital, weighted by active exposure."
        right={data && <Pill tone="teal">{pct(data.shariaComplianceRate)} Sharia compliant</Pill>}
      />
      {isLoading && <SkeletonGrid stats={8} />}
      {isError && <ErrorState onRetry={() => refetch()} />}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Stat testId="stat-auc" label="Weighted AUC-ROC" value={dec(data.weightedChallengerAuc)} sub={<>Baseline {dec(data.weightedBaselineAuc)} <span className="text-teal">+{dec(data.weightedChallengerAuc - data.weightedBaselineAuc)}</span></>} tone="good" />
            <Stat testId="stat-gini" label="Gini lift" value={`+${dec(data.weightedGiniLift, 3)}`} sub="Challenger over scorecard" tone="good" />
            <Stat testId="stat-default" label="Default rate" value={pct(data.weightedDefaultRateChallenger, 2)} sub={<>Baseline {pct(data.weightedDefaultRateBaseline, 2)}</>} />
            <Stat testId="stat-pd" label="Avg annual PD" value={pctRaw(data.weightedAvgPdChallenger)} sub="Challenger, exposure weighted" />
            <Stat testId="stat-cva" label="CVA savings" value={aed(data.totalCvaSavingsAed, true)} sub={<>{aed(data.totalPortfolioCvaBaselineAed, true)} to {aed(data.totalPortfolioCvaChallengerAed, true)}</>} tone="brass" />
            <Stat testId="stat-thin" label="Thin-file inclusion lift" value={`+${pctRaw(data.thinFileInclusionLiftPercent, 1)}`} sub="Approvals for no-bureau applicants" tone="brass" />
            <Stat testId="stat-approval" label="Approval rate" value={pct(data.weightedApprovalRateChallenger)} sub={`${num(data.totalActiveBorrowers)} active borrowers`} />
            <Stat testId="stat-roadmap" label="Roadmap complete" value={pct(data.roadmapCompletionPercent)} sub={`${data.openModelGapsCount} open model gaps`} tone={data.openModelGapsCount > 3 ? "bad" : "default"} />
          </div>

          <div className="grid gap-4 lg:grid-cols-5">
            <Panel kicker="Discrimination" title="AUC-ROC by product line" className="lg:col-span-3">
              <div className="h-64">
                <ResponsiveContainer>
                  <BarChart
                    data={data.products.map((p) => ({
                      name:
                        p.id === "murabaha-personal"
                          ? "Murabaha Personal"
                          : p.id === "halal-bnpl"
                            ? "Halal BNPL"
                            : "SME Working Capital",
                      Baseline: p.baseline.aucRoc,
                      Challenger: p.challenger.aucRoc,
                    }))}
                    barGap={3}
                  >
                    <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="2 4" />
                    <XAxis dataKey="name" tick={axisTick} axisLine={false} tickLine={false} />
                    <YAxis domain={[0.5, 1]} tick={axisTick} axisLine={false} tickLine={false} width={36} />
                    <Tooltip {...tooltipStyle} cursor={{ fill: "hsl(var(--muted))" }} formatter={(v: number) => v.toFixed(3)} />
                    <Legend iconType="square" iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                    <Bar dataKey="Baseline" fill="hsl(var(--mauve))" radius={[3, 3, 0, 0]} />
                    <Bar dataKey="Challenger" fill="hsl(var(--teal))" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
            <Panel kicker="Capital" title="Exposure and CVA" className="lg:col-span-2">
              <div className="space-y-3">
                {data.products.map((p) => {
                  const share = (p.activePortfolioAed / data.totalPortfolioAed) * 100;
                  return (
                    <div key={p.id} className="group">
                      <div className="flex items-baseline justify-between text-[12px]">
                        <span className="font-medium">{p.name}</span>
                        <span className="font-num text-muted-foreground">{aed(p.activePortfolioAed, true)}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                        <div className="h-full origin-left rounded-full bg-primary transition-transform duration-700 group-hover:bg-brass" style={{ width: `${share}%` }} />
                      </div>
                      <div className="font-num mt-1 flex justify-between text-[10.5px] text-muted-foreground">
                        <span>{share.toFixed(1)}% of book</span>
                        <span>CVA {pctRaw(toPct(p.baseline.cvaPercentOfExposure))} to <span className="text-teal">{pctRaw(toPct(p.challenger.cvaPercentOfExposure))}</span></span>
                      </div>
                    </div>
                  );
                })}
                <div className="border-t border-border pt-3 text-[12px] text-muted-foreground">
                  Total book <span className="font-num font-medium text-foreground">{aed(data.totalPortfolioAed, true)}</span>
                </div>
              </div>
            </Panel>
          </div>

          <Panel kicker="Product comparison" title="Baseline Scorecard vs Challenger ML" bodyClass="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-muted/50 text-[10.5px] uppercase tracking-wider text-muted-foreground">
                  <tr>
                    {["Product", "Structure", "AUC", "Gini", "KS", "Default", "PD", "Spread", "Thin-file", "PSI", "Sharia", ""].map((h) => (
                      <th key={h} className="px-3 py-2 text-left font-medium">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.products.map((p) => (
                    <tr key={p.id} className="border-t border-border transition-colors hover:bg-accent/40" data-testid={`row-product-${p.id}`}>
                      <td className="px-3 py-2.5 font-medium">{p.name}<div className="text-[10.5px] font-normal text-muted-foreground">{num(p.activeBorrowers)} borrowers | avg {aed(p.avgTicketAed, true)}</div></td>
                      <td className="px-3"><Pill tone="brass">{p.shariaStructure}</Pill></td>
                      <Cmp b={dec(p.baseline.aucRoc)} c={dec(p.challenger.aucRoc)} />
                      <Cmp b={dec(p.baseline.giniCoefficient)} c={dec(p.challenger.giniCoefficient)} />
                      <Cmp b={dec(p.baseline.ksStatistic)} c={dec(p.challenger.ksStatistic)} />
                      <Cmp b={pct(p.baseline.defaultRate, 2)} c={pct(p.challenger.defaultRate, 2)} />
                      <Cmp b={pctRaw(p.baseline.avgAnnualPdPercent)} c={pctRaw(p.challenger.avgAnnualPdPercent)} />
                      <Cmp b={bps(p.baseline.impliedCreditSpreadBps)} c={bps(p.challenger.impliedCreditSpreadBps)} />
                      <Cmp b={pct(p.baseline.thinFileApprovalRate)} c={pct(p.challenger.thinFileApprovalRate)} />
                      <td className="font-num px-3"><span className={p.challenger.psiDrift > 0.1 ? "text-clay" : ""}>{dec(p.challenger.psiDrift, 3)}</span></td>
                      <td className="font-num px-3">{pct(p.shariaComplianceRate)}</td>
                      <td className="px-3">
                        <Link href={`/evaluation?product=${p.id}`} className="inline-flex items-center gap-0.5 text-primary transition hover:gap-1.5" data-testid={`link-evaluate-${p.id}`}>
                          Evaluate <ArrowUpRight className="h-3.5 w-3.5" />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex gap-4 border-t border-border px-3 py-2 text-[10.5px] text-muted-foreground">
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-mauve" /> Baseline (top)</span>
              <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-teal" /> Challenger (bottom)</span>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}

function Cmp({ b, c }: { b: string; c: string }) {
  return (
    <td className="font-num px-3 py-2 leading-tight">
      <div className="text-muted-foreground">{b}</div>
      <div className="font-medium text-teal">{c}</div>
    </td>
  );
}
