import { pgTable, serial, text, integer, timestamp } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";

export const roadmapItemsTable = pgTable("roadmap_items", {
  id: serial("id").primaryKey(),
  phase: text("phase").notNull(),
  category: text("category").notNull(),
  title: text("title").notNull(),
  productId: text("product_id").notNull(),
  owner: text("owner").notNull(),
  targetDay: integer("target_day").notNull(),
  status: text("status").notNull().default("planned"),
  shariaSignOff: text("sharia_sign_off").notNull().default("pending"),
  expectedImpact: text("expected_impact").notNull(),
  description: text("description").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const insertRoadmapItemSchema = createInsertSchema(
  roadmapItemsTable,
).omit({ id: true, createdAt: true });
export type InsertRoadmapItem = z.infer<typeof insertRoadmapItemSchema>;
export type RoadmapItemRow = typeof roadmapItemsTable.$inferSelect;
