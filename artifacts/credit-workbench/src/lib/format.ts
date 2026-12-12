// Rates without an explicit "Percent" suffix may arrive as fractions (0-1) or percents.
export const toPct = (v: number) => (Math.abs(v) <= 1 ? v * 100 : v);

export const pct = (v: number | null | undefined, d = 1) =>
  v == null || Number.isNaN(v) ? "-" : `${toPct(v).toFixed(d)}%`;

export const pctRaw = (v: number | null | undefined, d = 2) =>
  v == null || Number.isNaN(v) ? "-" : `${v.toFixed(d)}%`;

export const num = (v: number | null | undefined, d = 0) =>
  v == null ? "-" : v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });

export const dec = (v: number | null | undefined, d = 3) => (v == null ? "-" : v.toFixed(d));

export const aed = (v: number | null | undefined, compact = false) => {
  if (v == null) return "-";
  if (compact) {
    const a = Math.abs(v);
    if (a >= 1e9) return `AED ${(v / 1e9).toFixed(2)}B`;
    if (a >= 1e6) return `AED ${(v / 1e6).toFixed(2)}M`;
    if (a >= 1e3) return `AED ${(v / 1e3).toFixed(1)}K`;
  }
  return `AED ${Math.round(v).toLocaleString("en-US")}`;
};

export const bps = (v: number | null | undefined) => (v == null ? "-" : `${Math.round(v)} bps`);

export const signed = (v: number, d = 1, suffix = "") => `${v > 0 ? "+" : ""}${v.toFixed(d)}${suffix}`;

export const label = (s: string) => s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

export const PHASE_LABEL: Record<string, string> = {
  days_1_20: "Days 1-20",
  days_21_40: "Days 21-40",
  days_41_60: "Days 41-60",
};
