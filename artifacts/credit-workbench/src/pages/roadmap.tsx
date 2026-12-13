import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import {
  useListRoadmapItems,
  getListRoadmapItemsQueryKey,
  useCreateRoadmapItem,
  useUpdateRoadmapItem,
  useListCreditProducts,
  getGetPortfolioOverviewQueryKey,
  getGetExecutiveReportQueryKey,
  type RoadmapItem,
  type RoadmapItemInput,
  type RoadmapItemUpdate,
} from "@workspace/api-client-react";
import { PageHeader, Pill, ErrorState, EmptyState } from "@/components/kit";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { label, PHASE_LABEL } from "@/lib/format";
import { cn } from "@/lib/utils";

const PHASES = ["days_1_20", "days_21_40", "days_41_60"] as const;
const CATS = ["model_audit", "ai_rollout", "sharia_governance", "team_training"] as const;
const STATUSES = ["planned", "in_progress", "completed", "at_risk"] as const;
const SIGNOFFS = ["not_required", "pending", "approved"] as const;
const STATUS_DOT: Record<string, string> = { planned: "bg-mauve", in_progress: "bg-brass", completed: "bg-teal", at_risk: "bg-clay" };
const CAT_TONE: Record<string, "teal" | "brass" | "mauve" | "ink"> = { model_audit: "mauve", ai_rollout: "teal", sharia_governance: "brass", team_training: "ink" };

const BLANK: RoadmapItemInput = { phase: "days_1_20", category: "model_audit", title: "", productId: "", owner: "", targetDay: 10, status: "planned", shariaSignOff: "not_required", expectedImpact: "", description: "" };

export default function Roadmap() {
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data, isLoading, isError, refetch } = useListRoadmapItems();
  const { data: products } = useListCreditProducts();
  const [cat, setCat] = useState("all");
  const [status, setStatus] = useState("all");
  const [prod, setProd] = useState("all");
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<RoadmapItemInput>(BLANK);

  const create = useCreateRoadmapItem();
  const update = useUpdateRoadmapItem();
  const invalidate = () => {
    qc.invalidateQueries({ queryKey: getListRoadmapItemsQueryKey() });
    qc.invalidateQueries({ queryKey: getGetPortfolioOverviewQueryKey() });
    qc.invalidateQueries({ queryKey: getGetExecutiveReportQueryKey() });
  };

  const filtered = useMemo(() => (data ?? []).filter((i) => (cat === "all" || i.category === cat) && (status === "all" || i.status === status) && (prod === "all" || i.productId === prod)), [data, cat, status, prod]);
  const done = (data ?? []).filter((i) => i.status === "completed").length;
  const total = data?.length ?? 0;
  const pName = (id: string) => products?.find((p) => p.id === id)?.name ?? (id === "all" || !id ? "All products" : id);

  const patch = (item: RoadmapItem, d: RoadmapItemUpdate) =>
    update.mutate({ id: item.id, data: d }, {
      onSuccess: () => { invalidate(); toast({ title: "Roadmap updated", description: item.title }); },
      onError: () => toast({ title: "Update failed", description: "Editing is turned off in the public demo.", variant: "destructive" }),
    });

  const submit = () =>
    create.mutate({ data: { ...form, targetDay: Number(form.targetDay), productId: form.productId || "all" } }, {
      onSuccess: () => { invalidate(); setOpen(false); setForm(BLANK); toast({ title: "Milestone added" }); },
      onError: () => toast({ title: "Could not add milestone", description: "Editing is turned off in the public demo.", variant: "destructive" }),
    });

  const valid = form.title.trim() && form.owner.trim() && form.expectedImpact.trim() && form.description.trim() && form.targetDay >= 1 && form.targetDay <= 90;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="60-Day AI Rollout | Team Training"
        title={<>Sixty days, <span className="italic text-primary">three gates</span>, one board sign-off.</>}
        sub="Model audits, AI rollouts, Sharia governance and Credit Intelligence workshops, tracked to the day."
        right={<Button onClick={() => setOpen(true)} data-testid="button-add-milestone"><Plus className="mr-1 h-4 w-4" /> Add milestone</Button>}
      />

      <div className="rise rounded-lg border border-card-border bg-card p-4">
        <div className="mb-2 flex items-baseline justify-between text-[12px]">
          <span className="text-muted-foreground">Programme completion</span>
          <span className="font-num">{done} / {total} milestones</span>
        </div>
        <div className="relative h-2 rounded-full bg-muted">
          <div className="h-full rounded-full bg-teal transition-all duration-700" style={{ width: `${total ? (done / total) * 100 : 0}%` }} />
          {[20, 40].map((d) => <span key={d} className="absolute top-[-3px] h-[14px] w-px bg-ink/40" style={{ left: `${(d / 60) * 100}%` }} />)}
        </div>
        <div className="font-num mt-1 flex justify-between text-[10px] text-muted-foreground"><span>Day 1</span><span>Day 20</span><span>Day 40</span><span>Day 60</span></div>
      </div>

      <div className="flex flex-wrap gap-2">
        <Filter value={cat} onChange={setCat} all="All categories" opts={CATS} id="category" />
        <Filter value={status} onChange={setStatus} all="All statuses" opts={STATUSES} id="status" />
        <Select value={prod} onValueChange={setProd}>
          <SelectTrigger className="h-8 w-[200px] bg-card text-[12px]" data-testid="select-filter-product"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All products</SelectItem>
            {products?.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <span className="ml-auto self-center text-[11px] text-muted-foreground">{filtered.length} shown</span>
      </div>

      {isError && <ErrorState onRetry={() => refetch()} />}
      {isLoading && <div className="grid gap-4 lg:grid-cols-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-96 bg-muted" />)}</div>}
      {data && (
        <div className="grid gap-4 lg:grid-cols-3">
          {PHASES.map((ph, pi) => {
            const items = filtered.filter((i) => i.phase === ph).sort((a, b) => a.targetDay - b.targetDay);
            return (
              <section key={ph} className={cn("rise rounded-lg border border-border bg-muted/40", `rise-${pi + 1}`)}>
                <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
                  <div className="font-display text-[20px] leading-none">{PHASE_LABEL[ph]}</div>
                  <span className="font-num text-[11px] text-muted-foreground">{items.length}</span>
                </div>
                <div className="space-y-2 p-2">
                  {items.length === 0 && <EmptyState title="Nothing here" sub="No milestones match the current filters in this phase." />}
                  {items.map((i) => (
                    <article key={i.id} className="lift rounded-md border border-card-border bg-card p-3" data-testid={`card-roadmap-${i.id}`}>
                      <div className="flex items-start gap-2">
                        <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", STATUS_DOT[i.status])} />
                        <div className="min-w-0 flex-1">
                          <div className="text-[12.5px] font-semibold leading-snug">{i.title}</div>
                          <div className="mt-1 flex flex-wrap gap-1">
                            <Pill tone={CAT_TONE[i.category]}>{label(i.category)}</Pill>
                            <Pill>{pName(i.productId)}</Pill>
                            <span className="font-num text-[10.5px] text-muted-foreground">Day {i.targetDay}</span>
                          </div>
                        </div>
                      </div>
                      <p className="mt-2 text-[11.5px] leading-snug text-muted-foreground">{i.description}</p>
                      <p className="mt-1.5 text-[11.5px]"><span className="text-muted-foreground">Impact: </span>{i.expectedImpact}</p>
                      <div className="mt-2 text-[10.5px] text-muted-foreground">Owner: <span className="text-foreground">{i.owner}</span></div>
                      <div className="mt-2 grid grid-cols-2 gap-1.5">
                        <Select value={i.status} onValueChange={(v) => patch(i, { status: v as RoadmapItemUpdate["status"] })}>
                          <SelectTrigger className="h-7 text-[11px]" data-testid={`select-status-${i.id}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{STATUSES.map((s) => <SelectItem key={s} value={s}>{label(s)}</SelectItem>)}</SelectContent>
                        </Select>
                        <Select value={i.shariaSignOff} onValueChange={(v) => patch(i, { shariaSignOff: v as RoadmapItemUpdate["shariaSignOff"] })}>
                          <SelectTrigger className={cn("h-7 text-[11px]", i.shariaSignOff === "approved" && "border-teal/40 text-teal", i.shariaSignOff === "pending" && "border-brass/50")} data-testid={`select-signoff-${i.id}`}><SelectValue /></SelectTrigger>
                          <SelectContent>{SIGNOFFS.map((s) => <SelectItem key={s} value={s}>SSB: {label(s)}</SelectItem>)}</SelectContent>
                        </Select>
                      </div>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl font-normal">New roadmap milestone</DialogTitle>
            <DialogDescription>Add an audit, rollout, governance or training checkpoint.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <Input className="col-span-2" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} data-testid="input-title" />
            <FormSelect value={form.phase} onChange={(v) => setForm({ ...form, phase: v as RoadmapItemInput["phase"] })} opts={PHASES} fmt={(v) => PHASE_LABEL[v]} id="phase" />
            <FormSelect value={form.category} onChange={(v) => setForm({ ...form, category: v as RoadmapItemInput["category"] })} opts={CATS} id="category" />
            <Select value={form.productId || "all"} onValueChange={(v) => setForm({ ...form, productId: v })}>
              <SelectTrigger data-testid="select-form-product"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All products</SelectItem>
                {products?.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <Input type="number" min={1} max={90} placeholder="Target day" value={form.targetDay} onChange={(e) => setForm({ ...form, targetDay: Number(e.target.value) })} data-testid="input-target-day" />
            <Input placeholder="Owner" value={form.owner} onChange={(e) => setForm({ ...form, owner: e.target.value })} data-testid="input-owner" />
            <FormSelect value={form.shariaSignOff ?? "not_required"} onChange={(v) => setForm({ ...form, shariaSignOff: v as RoadmapItemInput["shariaSignOff"] })} opts={SIGNOFFS} id="signoff" />
            <Input className="col-span-2" placeholder="Expected impact, e.g. +0.04 Gini on SME book" value={form.expectedImpact} onChange={(e) => setForm({ ...form, expectedImpact: e.target.value })} data-testid="input-impact" />
            <Textarea className="col-span-2" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} data-testid="input-description" />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button onClick={submit} disabled={!valid || create.isPending} data-testid="button-create-milestone">{create.isPending ? "Adding..." : "Add milestone"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function Filter({ value, onChange, all, opts, id }: { value: string; onChange: (v: string) => void; all: string; opts: readonly string[]; id: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger className="h-8 w-[180px] bg-card text-[12px]" data-testid={`select-filter-${id}`}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value="all">{all}</SelectItem>
        {opts.map((o) => <SelectItem key={o} value={o}>{label(o)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}

function FormSelect({ value, onChange, opts, fmt = label, id }: { value: string; onChange: (v: string) => void; opts: readonly string[]; fmt?: (v: string) => string; id: string }) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger data-testid={`select-form-${id}`}><SelectValue /></SelectTrigger>
      <SelectContent>{opts.map((o) => <SelectItem key={o} value={o}>{fmt(o)}</SelectItem>)}</SelectContent>
    </Select>
  );
}
