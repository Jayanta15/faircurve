import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Ban, Check, Save, ShieldAlert, ShieldCheck, Trash2, Upload } from "lucide-react";
import {
  useListCreditProducts,
  useSimulatePolicy,
  useListSavedPolicies,
  getListSavedPoliciesQueryKey,
  useSavePolicyScenario,
  useDeletePolicyScenario,
  type PolicySimulationInput,
  type SavedPolicy,
} from "@workspace/api-client-react";
import { PageHeader, Panel, Stat, Pill, ErrorState, ProductSwitcher, EmptyState, tooltipStyle, axisTick } from "@/components/kit";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { aed, bps, num, pct, pctRaw, signed, toPct } from "@/lib/format";
import { cn } from "@/lib/utils";

const DEFAULTS: PolicySimulationInput = { modelType: "ml", scoreCutoff: 620, maxDbrPercent: 50, enableAlternativeData: true, excludeNonHalalMerchants: true };

export default function Simulator() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: products } = useListCreditProducts();
  const [picked, setPicked] = useState("");
  const productId = picked || products?.[0]?.id || "";
  const [input, setInput] = useState<PolicySimulationInput>(DEFAULTS);
  const [compare, setCompare] = useState<number[]>([]);
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState("");
  const [notes, setNotes] = useState("");
  const [toDelete, setToDelete] = useState<SavedPolicy | null>(null);

  const sim = useSimulatePolicy();
  const simRef = useRef(sim.mutate);
  simRef.current = sim.mutate;
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => {
    if (!productId) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => simRef.current({ productId, data: input }), 250);
    return () => clearTimeout(timer.current);
  }, [input, productId]);

  const params = { productId };
  const saved = useListSavedPolicies(params, { query: { enabled: !!productId, queryKey: getListSavedPoliciesQueryKey(params) } });
  const savePol = useSavePolicyScenario();
  const delPol = useDeletePolicyScenario();
  const invalidate = () => qc.invalidateQueries({ queryKey: getListSavedPoliciesQueryKey() });

  const set = <K extends keyof PolicySimulationInput>(k: K, v: PolicySimulationInput[K]) => setInput((p) => ({ ...p, [k]: v }));
  const r = sim.data;

  const doSave = () => {
    savePol.mutate(
      { data: { name: name.trim(), productId, ...input, notes: notes.trim() || undefined } },
      {
        onSuccess: (p) => { invalidate(); setSaveOpen(false); setName(""); setNotes(""); toast({ title: "Scenario saved", description: p.name }); },
        onError: () => toast({ title: "Could not save scenario", description: "Saving is turned off in the public demo.", variant: "destructive" }),
      },
    );
  };
  const doDelete = () => {
    if (!toDelete) return;
    const id = toDelete.id;
    delPol.mutate({ id }, {
      onSuccess: () => { invalidate(); setCompare((c) => c.filter((x) => x !== id)); toast({ title: "Scenario deleted" }); },
      onError: () => toast({ title: "Delete failed", description: "Deleting is turned off in the public demo.", variant: "destructive" }),
      onSettled: () => setToDelete(null),
    });
  };
  const load = (p: SavedPolicy) => setInput({ modelType: p.modelType, scoreCutoff: p.scoreCutoff, maxDbrPercent: p.maxDbrPercent, enableAlternativeData: p.enableAlternativeData, excludeNonHalalMerchants: p.excludeNonHalalMerchants });
  const comparing = (saved.data ?? []).filter((p) => compare.includes(p.id));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Policy & Sharia Guardrail Simulator"
        title={<>Move the cut-off. <span className="italic text-primary">Watch who gets in.</span></>}
        sub="Underwriting cut-off and CBUAE Debt-Burden Ratio policy, replayed against the evaluation population with Sharia screens enforced."
        right={<ProductSwitcher value={productId} onChange={(id) => { setPicked(id); setCompare([]); }} />}
      />

      <div className="grid gap-4 xl:grid-cols-[300px_1fr]">
        <Panel kicker="Policy levers" title="Controls" bodyClass="space-y-5">
          <div>
            <div className="mb-1.5 text-[12px] text-muted-foreground">Model</div>
            <div className="grid grid-cols-2 rounded-md border border-border p-0.5">
              {(["baseline", "ml"] as const).map((m) => (
                <button key={m} data-testid={`button-model-${m}`} onClick={() => set("modelType", m)}
                  className={cn("rounded px-2 py-1.5 text-[12px] font-medium transition-all", input.modelType === m ? (m === "ml" ? "bg-teal text-primary-foreground" : "bg-mauve text-primary-foreground") : "text-muted-foreground hover:bg-muted")}>
                  {m === "ml" ? "Challenger ML" : "Baseline"}
                </button>
              ))}
            </div>
          </div>
          <Lever label="Score cut-off" value={String(input.scoreCutoff)} min={450} max={820} step={5} v={input.scoreCutoff} on={(v) => set("scoreCutoff", v)} id="cutoff" ends={["450 inclusive", "820 strict"]} />
          <Lever label="Max DBR" value={`${input.maxDbrPercent}%`} min={30} max={60} step={1} v={input.maxDbrPercent} on={(v) => set("maxDbrPercent", v)} id="dbr" ends={["30%", "CBUAE cap 50% | 60%"]} warn={input.maxDbrPercent > 50} />
          <Toggle label="Alternative cash-flow data" sub="Open-banking salary and spend signals" checked={input.enableAlternativeData} on={(v) => set("enableAlternativeData", v)} id="altdata" />
          <Toggle label="Exclude non-halal merchants" sub="Sharia screen on BNPL and spend" checked={input.excludeNonHalalMerchants} on={(v) => set("excludeNonHalalMerchants", v)} id="halal" />
          <div className="flex gap-2">
            <Button variant="outline" size="sm" className="flex-1" onClick={() => setInput(DEFAULTS)} data-testid="button-reset">Reset</Button>
            <Button size="sm" className="flex-1" onClick={() => setSaveOpen(true)} disabled={!r} data-testid="button-open-save"><Save className="mr-1 h-3.5 w-3.5" /> Save scenario</Button>
          </div>
        </Panel>

        <div className="min-w-0 space-y-4">
          {sim.isError && <ErrorState onRetry={() => sim.mutate({ productId, data: input })} message="Simulation failed for these settings." />}
          {!r && !sim.isError && <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} className="h-[78px] bg-muted" />)}</div>}
          {r && (
            <>
              <div className={cn("flex flex-wrap items-center gap-2 rounded-lg border px-3 py-2 text-[12px] transition-colors", r.cbuaeCompliant ? "border-teal/30 bg-teal/5" : "border-clay/40 bg-clay/5")} data-testid="status-cbuae">
                {r.cbuaeCompliant ? <ShieldCheck className="h-4 w-4 text-teal" /> : <ShieldAlert className="h-4 w-4 text-clay" />}
                <span className="font-medium">{r.cbuaeCompliant ? "CBUAE compliant" : "Breaches CBUAE DBR guidance"}</span>
                <span className="text-muted-foreground">{num(r.totalApplicantsEvaluated)} applicants evaluated | {num(r.approvedCount)} approved</span>
                {sim.isPending && <span className="ml-auto text-muted-foreground">Recomputing...</span>}
              </div>
              <div className={cn("grid grid-cols-2 gap-3 transition-opacity md:grid-cols-4", sim.isPending && "opacity-70")}>
                <Stat testId="text-approval" label="Approval rate" value={pct(r.approvalRate)} sub={`${signed(toPct(r.approvalRateDeltaVsBaseline), 1, " pts")} vs baseline`} tone="good" />
                <Stat testId="text-default" label="Default rate" value={pct(r.defaultRate, 2)} sub={`${signed(toPct(r.defaultRateDeltaVsBaseline), 2, " pts")} vs baseline`} tone={r.defaultRateDeltaVsBaseline > 0 ? "bad" : "good"} />
                <Stat label="Average PD" value={pctRaw(r.avgPdPercent)} />
                <Stat label="Estimated CVA" value={aed(r.estimatedCvaAed, true)} tone="brass" />
                <Stat label="Implied spread" value={bps(r.impliedCreditSpreadBps)} />
                <Stat testId="text-margin" label="Net portfolio margin" value={aed(r.netPortfolioMarginAed, true)} sub={`Profit ${aed(r.expectedProfitAed, true)} | EL ${aed(r.expectedLossAed, true)}`} tone={r.netPortfolioMarginAed >= 0 ? "good" : "bad"} />
                <Stat label="Thin-file approval" value={pct(r.thinFileApprovalRate)} tone="brass" />
                <Stat label="Blocked" value={<span>{num(r.dbrBlockedCount)}<span className="text-muted-foreground"> / </span>{num(r.shariaBlockedCount)}</span>} sub="DBR / Sharia screen" tone="bad" />
              </div>
              <Panel kicker="Risk bands" title="Outcome by band" bodyClass="grid gap-4 p-0 lg:grid-cols-2">
                <div className="h-60 p-3">
                  <ResponsiveContainer>
                    <BarChart data={r.riskBands}>
                      <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeDasharray="2 4" />
                      <XAxis dataKey="band" tick={axisTick} />
                      <YAxis tick={axisTick} width={40} />
                      <Tooltip {...tooltipStyle} cursor={{ fill: "hsl(var(--muted))" }} />
                      <Legend iconSize={8} wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="applicants" name="Applicants" fill="hsl(var(--mauve) / 0.45)" radius={[2, 2, 0, 0]} />
                      <Bar dataKey="approved" name="Approved" fill="hsl(var(--teal))" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <table className="font-num w-full self-start text-[11.5px]">
                  <thead className="text-[10px] uppercase tracking-wider text-muted-foreground"><tr>{["Band", "Apps", "Approved", "Default", "PD", "Score"].map((h) => <th key={h} className="px-3 py-2 text-right first:text-left">{h}</th>)}</tr></thead>
                  <tbody>
                    {r.riskBands.map((b) => (
                      <tr key={b.band} className="border-t border-border hover:bg-accent/30">
                        <td className="px-3 py-1.5 font-sans font-medium">{b.band}</td>
                        <td className="px-3 text-right">{num(b.applicants)}</td>
                        <td className="px-3 text-right">{num(b.approved)}</td>
                        <td className="px-3 text-right">{pct(b.defaultRate, 2)}</td>
                        <td className="px-3 text-right">{pctRaw(b.avgPdPercent)}</td>
                        <td className="px-3 text-right">{num(b.avgScore)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Panel>
            </>
          )}
        </div>
      </div>

      <Panel kicker="Scenario library" title="Saved policy scenarios" right={<span className="text-[11px] text-muted-foreground">Select up to 3 to compare</span>} bodyClass="p-0">
        {saved.isLoading && <div className="space-y-2 p-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-10 bg-muted" />)}</div>}
        {saved.isError && <div className="p-4"><ErrorState onRetry={() => saved.refetch()} /></div>}
        {saved.data && saved.data.length === 0 && <div className="p-4"><EmptyState title="No scenarios yet" sub="Tune the levers above and save the configuration you want to take to credit committee." /></div>}
        {saved.data && saved.data.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead className="bg-muted/50 text-[10px] uppercase tracking-wider text-muted-foreground">
                <tr>{["", "Scenario", "Model", "Cut-off", "DBR", "Approval", "Default", "PD", "CVA", "Thin-file", "Margin", "CBUAE", ""].map((h, i) => <th key={i} className="px-3 py-2 text-left font-medium">{h}</th>)}</tr>
              </thead>
              <tbody>
                {saved.data.map((p) => {
                  const on = compare.includes(p.id);
                  return (
                    <tr key={p.id} className={cn("border-t border-border transition-colors hover:bg-accent/30", on && "bg-accent/40")} data-testid={`row-policy-${p.id}`}>
                      <td className="px-3">
                        <button data-testid={`button-compare-${p.id}`} onClick={() => setCompare((c) => on ? c.filter((x) => x !== p.id) : c.length >= 3 ? c : [...c, p.id])}
                          className={cn("flex h-4 w-4 items-center justify-center rounded-[3px] border transition", on ? "border-primary bg-primary text-primary-foreground" : "border-input hover:border-primary")}>
                          {on && <Check className="h-3 w-3" />}
                        </button>
                      </td>
                      <td className="px-3 py-2"><div className="font-medium">{p.name}</div>{p.notes && <div className="max-w-[220px] truncate text-[10.5px] text-muted-foreground">{p.notes}</div>}</td>
                      <td className="px-3"><Pill tone={p.modelType === "ml" ? "teal" : "mauve"}>{p.modelType === "ml" ? "ML" : "Baseline"}</Pill></td>
                      <td className="font-num px-3">{p.scoreCutoff}</td>
                      <td className="font-num px-3">{p.maxDbrPercent}%</td>
                      <td className="font-num px-3">{pct(p.approvalRate)}</td>
                      <td className="font-num px-3">{pct(p.defaultRate, 2)}</td>
                      <td className="font-num px-3">{pctRaw(p.avgPdPercent)}</td>
                      <td className="font-num px-3">{aed(p.estimatedCvaAed, true)}</td>
                      <td className="font-num px-3">{pct(p.thinFileApprovalRate)}</td>
                      <td className="font-num px-3">{aed(p.netPortfolioMarginAed, true)}</td>
                      <td className="px-3">{p.cbuaeCompliant ? <Pill tone="teal">Pass</Pill> : <Pill tone="clay">Breach</Pill>}</td>
                      <td className="px-3">
                        <div className="flex gap-1">
                          <button title="Load into simulator" onClick={() => load(p)} data-testid={`button-load-${p.id}`} className="rounded p-1.5 text-muted-foreground transition hover:bg-muted hover:text-primary"><Upload className="h-3.5 w-3.5" /></button>
                          <button title="Delete" onClick={() => setToDelete(p)} data-testid={`button-delete-${p.id}`} className="rounded p-1.5 text-muted-foreground transition hover:bg-clay/10 hover:text-clay"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        {comparing.length >= 2 && <CompareStrip items={comparing} />}
      </Panel>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-normal">Save policy scenario</DialogTitle>
            <DialogDescription>Cut-off {input.scoreCutoff}, DBR {input.maxDbrPercent}%, {input.modelType === "ml" ? "Challenger ML" : "Baseline"}{input.enableAlternativeData ? ", alt data on" : ""}{input.excludeNonHalalMerchants ? ", halal screen on" : ""}.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Scenario name, e.g. Inclusion-first 600 / 45%" value={name} onChange={(e) => setName(e.target.value)} data-testid="input-scenario-name" />
            <Textarea placeholder="Notes for credit committee (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} data-testid="input-scenario-notes" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSaveOpen(false)}>Cancel</Button>
            <Button onClick={doSave} disabled={!name.trim() || savePol.isPending} data-testid="button-save-scenario">{savePol.isPending ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{toDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>This scenario will be removed from the library. Simulation results can be regenerated from the levers.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction onClick={doDelete} className="bg-destructive text-destructive-foreground" data-testid="button-confirm-delete">Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Lever({ label, value, min, max, step, v, on, id, ends, warn }: { label: string; value: string; min: number; max: number; step: number; v: number; on: (v: number) => void; id: string; ends: [string, string]; warn?: boolean }) {
  return (
    <div>
      <div className="mb-1.5 flex justify-between text-[12px]"><span className="text-muted-foreground">{label}</span><span className={cn("font-num font-medium", warn && "text-clay")}>{value}</span></div>
      <Slider data-testid={`slider-${id}`} min={min} max={max} step={step} value={[v]} onValueChange={([x]) => on(x)} />
      <div className="font-num mt-1 flex justify-between text-[10px] text-muted-foreground"><span>{ends[0]}</span><span>{ends[1]}</span></div>
    </div>
  );
}

function Toggle({ label, sub, checked, on, id }: { label: string; sub: string; checked: boolean; on: (v: boolean) => void; id: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-md border border-border px-3 py-2 transition hover:border-primary/30">
      <span className="text-[12px]">{label}<span className="block text-[10.5px] text-muted-foreground">{sub}</span></span>
      <Switch data-testid={`switch-${id}`} checked={checked} onCheckedChange={on} />
    </label>
  );
}

function CompareStrip({ items }: { items: SavedPolicy[] }) {
  const rows: [string, (p: SavedPolicy) => string][] = [
    ["Approval", (p) => pct(p.approvalRate)],
    ["Default", (p) => pct(p.defaultRate, 2)],
    ["Avg PD", (p) => pctRaw(p.avgPdPercent)],
    ["CVA", (p) => aed(p.estimatedCvaAed, true)],
    ["Thin-file", (p) => pct(p.thinFileApprovalRate)],
    ["Net margin", (p) => aed(p.netPortfolioMarginAed, true)],
  ];
  return (
    <div className="rise border-t-2 border-brass/50 bg-accent/30 p-4">
      <div className="mb-2 flex items-center gap-2 text-[11px] uppercase tracking-[0.14em] text-muted-foreground"><Ban className="h-3 w-3 rotate-45 text-brass" /> Side-by-side comparison</div>
      <div className="grid gap-3" style={{ gridTemplateColumns: `120px repeat(${items.length}, minmax(0,1fr))` }}>
        <div />
        {items.map((p) => <div key={p.id} className="truncate text-[12.5px] font-semibold">{p.name}</div>)}
        {rows.map(([l, f]) => (
          <div key={l} className="contents">
            <div className="text-[11.5px] text-muted-foreground">{l}</div>
            {items.map((p) => <div key={p.id} className="font-num text-[12.5px]">{f(p)}</div>)}
          </div>
        ))}
      </div>
    </div>
  );
}
