import {
  pgTable,
  serial,
  text,
  doublePrecision,
  boolean,
  timestamp,
} from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const savedPoliciesTable = pgTable("saved_policies", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  productId: text("product_id").notNull(),
  modelType: text("model_type").notNull(),
  scoreCutoff: doublePrecision("score_cutoff").notNull(),
  maxDbrPercent: doublePrecision("max_dbr_percent").notNull(),
  enableAlternativeData: boolean("enable_alternative_data").notNull(),
  excludeNonHalalMerchants: boolean("exclude_non_halal_merchants").notNull(),
  approvalRate: doublePrecision("approval_rate").notNull(),
  defaultRate: doublePrecision("default_rate").notNull(),
  avgPdPercent: doublePrecision("avg_pd_percent").notNull(),
  estimatedCvaAed: doublePrecision("estimated_cva_aed").notNull(),
  thinFileApprovalRate: doublePrecision("thin_file_approval_rate").notNull(),
  netPortfolioMarginAed: doublePrecision("net_portfolio_margin_aed").notNull(),
  cbuaeCompliant: boolean("cbuae_compliant").notNull(),
  notes: text("notes"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertSavedPolicySchema = createInsertSchema(
  savedPoliciesTable,
).omit({ id: true, createdAt: true });
export type InsertSavedPolicy = z.infer<typeof insertSavedPolicySchema>;
export type SavedPolicyRow = typeof savedPoliciesTable.$inferSelect;
