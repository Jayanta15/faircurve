import { Router, type IRouter } from "express";
import { asc, desc, eq } from "drizzle-orm";
import { db, savedPoliciesTable, roadmapItemsTable } from "@workspace/db";
import {
  GetPortfolioOverviewResponse,
  ListCreditProductsResponse,
  GetProductEvaluationParams,
  GetProductEvaluationResponse,
  CalculateCvaParams,
  CalculateCvaBody,
  CalculateCvaResponse,
  SimulatePolicyParams,
  SimulatePolicyBody,
  SimulatePolicyResponse,
  ListSavedPoliciesQueryParams,
  ListSavedPoliciesResponse,
  SavePolicyScenarioBody,
  SavePolicyScenarioResponse,
  DeletePolicyScenarioParams,
  DeletePolicyScenarioResponse,
  ListRoadmapItemsResponse,
  CreateRoadmapItemBody,
  CreateRoadmapItemResponse,
  UpdateRoadmapItemParams,
  UpdateRoadmapItemBody,
  UpdateRoadmapItemResponse,
  GetExecutiveReportResponse,
} from "@workspace/api-zod";
import {
  CREDIT_PRODUCTS,
  computeCvaTermStructure,
  getAllModelGapsCount,
  getCreditProductById,
  getProductEvaluationData,
  runPolicySimulation,
} from "../lib/creditEngine";
import { ensureSeeded } from "../lib/seedData";

const router: IRouter = Router();

// Public demo guard. Calculations (CVA, simulate, score) stay open; saved data is read-only.
const READ_ONLY =
  process.env.DEMO_READ_ONLY === "true" ||
  (process.env.NODE_ENV === "production" && process.env.DEMO_READ_ONLY !== "false");
router.use((req, res, next) => {
  const writesData = /^\/(policies|roadmap)(\/|$)/.test(req.path) && req.method !== "GET";
  if (READ_ONLY && writesData) {
    res.status(403).json({ error: "This public demo is read-only." });
    return;
  }
  next();
});

function round(val: number, decimals = 2): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

router.get("/overview", async (_req, res): Promise<void> => {
  await ensureSeeded();

  const roadmapItems = await db.select().from(roadmapItemsTable);
  const completedCount = roadmapItems.filter((i) => i.status === "completed").length;
  const roadmapCompletionPercent =
    roadmapItems.length > 0 ? round((completedCount / roadmapItems.length) * 100, 0) : 0;

  const totalPortfolioAed = CREDIT_PRODUCTS.reduce((s, p) => s + p.activePortfolioAed, 0);
  const totalActiveBorrowers = CREDIT_PRODUCTS.reduce((s, p) => s + p.activeBorrowers, 0);

  const weighted = (getter: (p: (typeof CREDIT_PRODUCTS)[number]) => number) =>
    CREDIT_PRODUCTS.reduce(
      (s, p) => s + getter(p) * (p.activePortfolioAed / totalPortfolioAed),
      0,
    );

  const weightedBaselineAuc = round(weighted((p) => p.baseline.aucRoc), 3);
  const weightedChallengerAuc = round(weighted((p) => p.challenger.aucRoc), 3);
  const weightedGiniLift = round(
    weighted((p) => p.challenger.giniCoefficient - p.baseline.giniCoefficient),
    3,
  );
  const weightedDefaultRateBaseline = round(weighted((p) => p.baseline.defaultRate), 2);
  const weightedDefaultRateChallenger = round(weighted((p) => p.challenger.defaultRate), 2);
  const weightedAvgPdChallenger = round(weighted((p) => p.challenger.avgAnnualPdPercent), 2);
  const weightedApprovalRateChallenger = round(weighted((p) => p.challenger.approvalRate), 1);
  const thinFileInclusionLiftPercent = round(
    weighted((p) => p.challenger.thinFileApprovalRate - p.baseline.thinFileApprovalRate),
    1,
  );

  // Portfolio-level CVA baseline vs challenger (AED)
  let totalPortfolioCvaBaselineAed = 0;
  let totalPortfolioCvaChallengerAed = 0;
  for (const p of CREDIT_PRODUCTS) {
    totalPortfolioCvaBaselineAed += p.activePortfolioAed * (p.baseline.cvaPercentOfExposure / 100);
    totalPortfolioCvaChallengerAed +=
      p.activePortfolioAed * (p.challenger.cvaPercentOfExposure / 100);
  }
  totalPortfolioCvaBaselineAed = round(totalPortfolioCvaBaselineAed, 0);
  totalPortfolioCvaChallengerAed = round(totalPortfolioCvaChallengerAed, 0);
  const totalCvaSavingsAed = round(
    totalPortfolioCvaBaselineAed - totalPortfolioCvaChallengerAed,
    0,
  );

  const payload = {
    totalPortfolioAed,
    totalActiveBorrowers,
    weightedBaselineAuc,
    weightedChallengerAuc,
    weightedGiniLift,
    weightedDefaultRateBaseline,
    weightedDefaultRateChallenger,
    weightedAvgPdChallenger,
    totalPortfolioCvaBaselineAed,
    totalPortfolioCvaChallengerAed,
    totalCvaSavingsAed,
    weightedApprovalRateChallenger,
    thinFileInclusionLiftPercent,
    shariaComplianceRate: 100,
    roadmapCompletionPercent,
    openModelGapsCount: getAllModelGapsCount(),
    products: CREDIT_PRODUCTS,
  };

  res.json(GetPortfolioOverviewResponse.parse(payload));
});

router.get("/products", async (_req, res): Promise<void> => {
  res.json(ListCreditProductsResponse.parse(CREDIT_PRODUCTS));
});

router.get("/products/:productId/evaluation", async (req, res): Promise<void> => {
  const params = GetProductEvaluationParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const evaluation = getProductEvaluationData(params.data.productId);
  if (!evaluation) {
    res.status(404).json({ error: "Credit product not found" });
    return;
  }

  res.json(GetProductEvaluationResponse.parse(evaluation));
});

router.post("/products/:productId/cva", async (req, res): Promise<void> => {
  const params = CalculateCvaParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const product = getCreditProductById(params.data.productId);
  if (!product) {
    res.status(404).json({ error: "Credit product not found" });
    return;
  }

  const parsed = CalculateCvaBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid CVA calculation input");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const result = computeCvaTermStructure(product.id, product.name, parsed.data);
  res.json(CalculateCvaResponse.parse(result));
});

router.post("/products/:productId/simulate", async (req, res): Promise<void> => {
  const params = SimulatePolicyParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = SimulatePolicyBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid simulation input");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const result = runPolicySimulation(params.data.productId, parsed.data);
  if (!result) {
    res.status(404).json({ error: "Credit product not found" });
    return;
  }

  res.json(SimulatePolicyResponse.parse(result));
});

router.get("/policies", async (req, res): Promise<void> => {
  await ensureSeeded();

  const query = ListSavedPoliciesQueryParams.safeParse(req.query);
  if (!query.success) {
    res.status(400).json({ error: query.error.message });
    return;
  }

  const rows = query.data.productId
    ? await db
        .select()
        .from(savedPoliciesTable)
        .where(eq(savedPoliciesTable.productId, query.data.productId))
        .orderBy(desc(savedPoliciesTable.createdAt))
    : await db
        .select()
        .from(savedPoliciesTable)
        .orderBy(desc(savedPoliciesTable.createdAt));

  const serialized = rows.map((r) => ({
    ...r,
    createdAt: r.createdAt.toISOString(),
  }));

  res.json(ListSavedPoliciesResponse.parse(serialized));
});

router.post("/policies", async (req, res): Promise<void> => {
  await ensureSeeded();

  const parsed = SavePolicyScenarioBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid saved policy payload");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const sim = runPolicySimulation(parsed.data.productId, {
    modelType: parsed.data.modelType,
    scoreCutoff: parsed.data.scoreCutoff,
    maxDbrPercent: parsed.data.maxDbrPercent,
    enableAlternativeData: parsed.data.enableAlternativeData,
    excludeNonHalalMerchants: parsed.data.excludeNonHalalMerchants,
  });

  if (!sim) {
    res.status(404).json({ error: "Credit product not found" });
    return;
  }

  const [created] = await db
    .insert(savedPoliciesTable)
    .values({
      name: parsed.data.name,
      productId: parsed.data.productId,
      modelType: parsed.data.modelType,
      scoreCutoff: parsed.data.scoreCutoff,
      maxDbrPercent: parsed.data.maxDbrPercent,
      enableAlternativeData: parsed.data.enableAlternativeData,
      excludeNonHalalMerchants: parsed.data.excludeNonHalalMerchants,
      approvalRate: sim.approvalRate,
      defaultRate: sim.defaultRate,
      avgPdPercent: sim.avgPdPercent,
      estimatedCvaAed: sim.estimatedCvaAed,
      thinFileApprovalRate: sim.thinFileApprovalRate,
      netPortfolioMarginAed: sim.netPortfolioMarginAed,
      cbuaeCompliant: sim.cbuaeCompliant,
      notes: parsed.data.notes ?? null,
    })
    .returning();

  res.status(201).json(
    SavePolicyScenarioResponse.parse({
      ...created,
      createdAt: created.createdAt.toISOString(),
    }),
  );
});

router.delete("/policies/:id", async (req, res): Promise<void> => {
  const params = DeletePolicyScenarioParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(savedPoliciesTable)
    .where(eq(savedPoliciesTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Saved policy scenario not found" });
    return;
  }

  res.json(DeletePolicyScenarioResponse.parse({ deleted: true, id: deleted.id }));
});

router.get("/roadmap", async (_req, res): Promise<void> => {
  await ensureSeeded();

  const items = await db
    .select()
    .from(roadmapItemsTable)
    .orderBy(asc(roadmapItemsTable.targetDay), asc(roadmapItemsTable.id));

  res.json(ListRoadmapItemsResponse.parse(items));
});

router.post("/roadmap", async (req, res): Promise<void> => {
  await ensureSeeded();

  const parsed = CreateRoadmapItemBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid roadmap item payload");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [created] = await db
    .insert(roadmapItemsTable)
    .values({
      phase: parsed.data.phase,
      category: parsed.data.category,
      title: parsed.data.title,
      productId: parsed.data.productId,
      owner: parsed.data.owner,
      targetDay: parsed.data.targetDay,
      status: parsed.data.status ?? "planned",
      shariaSignOff: parsed.data.shariaSignOff ?? "pending",
      expectedImpact: parsed.data.expectedImpact,
      description: parsed.data.description,
    })
    .returning();

  res.status(201).json(CreateRoadmapItemResponse.parse(created));
});

router.patch("/roadmap/:id", async (req, res): Promise<void> => {
  const params = UpdateRoadmapItemParams.safeParse(req.params);
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateRoadmapItemBody.safeParse(req.body);
  if (!parsed.success) {
    req.log.warn({ errors: parsed.error.message }, "Invalid roadmap update payload");
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const [updated] = await db
    .update(roadmapItemsTable)
    .set(parsed.data)
    .where(eq(roadmapItemsTable.id, params.data.id))
    .returning();

  if (!updated) {
    res.status(404).json({ error: "Roadmap item not found" });
    return;
  }

  res.json(UpdateRoadmapItemResponse.parse(updated));
});

router.get("/executive-report", async (_req, res): Promise<void> => {
  await ensureSeeded();

  const rolloutTimeline = await db
    .select()
    .from(roadmapItemsTable)
    .orderBy(asc(roadmapItemsTable.targetDay), asc(roadmapItemsTable.id));

  const trainingItems = rolloutTimeline.filter((i) => i.category === "team_training");
  const completedSessions = trainingItems.filter((i) => i.status === "completed").length;

  const benchmarks = CREDIT_PRODUCTS.map((p) => {
    const baselineCvaPortfolio =
      p.activePortfolioAed * (p.baseline.cvaPercentOfExposure / 100);
    const challengerCvaPortfolio =
      p.activePortfolioAed * (p.challenger.cvaPercentOfExposure / 100);

    const recommendedAction =
      p.id === "murabaha-personal"
        ? "Promote Gradient Boosting v2.1 from shadow to production with WPS payroll features and 50% CBUAE DBR guardrail."
        : p.id === "halal-bnpl"
          ? "Retire static eligibility matrix; deploy LightGBM v2.0 with 90-day open-banking surplus and halal MCC screening."
          : "Roll out SME Cash-Flow Ensemble v2.2 with FTA VAT regularity and dynamic inventory-backed LGD pricing.";

    return {
      productId: p.id,
      productName: p.name,
      shariaStructure: p.shariaStructure,
      baselineAuc: p.baseline.aucRoc,
      challengerAuc: p.challenger.aucRoc,
      giniGain: round(p.challenger.giniCoefficient - p.baseline.giniCoefficient, 3),
      defaultRateReductionBps: Math.round(
        (p.baseline.defaultRate - p.challenger.defaultRate) * 100,
      ),
      avgPdChallengerPercent: p.challenger.avgAnnualPdPercent,
      cvaSavingsAed: round(baselineCvaPortfolio - challengerCvaPortfolio, 0),
      thinFileInclusionGainPercent: round(
        p.challenger.thinFileApprovalRate - p.baseline.thinFileApprovalRate,
        1,
      ),
      recommendedAction,
    };
  });

  const totalCvaSavings = benchmarks.reduce((s, b) => s + b.cvaSavingsAed, 0);

  const report = {
    generatedDate: new Date().toISOString().split("T")[0],
    preparedFor: "FairCurve Executive Committee, Chief Risk Officer & Governance Board",
    headlineSummary: `Illustrative scenario on synthetic data. Across AED 385.5M in Sharia-compliant financing spanning three product lines, challenger AI credit models lift weighted AUC-ROC from 0.728 to 0.852 (+0.248 Gini), expand thin-file financial inclusion by +23.5 percentage points, and reduce portfolio CVA drag by AED ${(totalCvaSavings / 1_000_000).toFixed(2)}M with Sharia and CBUAE guardrails applied before any score is generated.`,
    keyFindings: [
      "Legacy scorecards exhibit critical PSI drift (0.19 to 0.29) and systematically under-approve creditworthy thin-file UAE expats and young consumers.",
      "Challenger ML models combining AECB bureau history with WPS salary stability, open-banking cash flow, and FTA VAT cadence cut portfolio default rates by 185 to 275 bps.",
      "Hazard-rate CVA term-structure valuation confirms that lower challenger PDs narrow implied credit spreads by 86 to 196 bps, enabling fairer Murabaha profit rates without sacrificing margin.",
      "Deterministic pre-scoring guardrails enforce CBUAE 50% Debt-Burden Ratio ceilings and automated non-halal MCC exclusions before any ML score is generated.",
    ],
    shariaGuardrailsSummary: [
      "Zero riba and zero compounding late-payment penalties across Commodity Murabaha, Qard Hasan BNPL, and Trade Murabaha facilities.",
      "Automated pre-underwriting merchant and purpose screening blocking non-halal merchant categories.",
      "CBUAE 50% Debt-Burden Ratio (DBR) hard ceiling preventing over-indebtedness and ensuring ethical affordability.",
      "Full SHAP feature attribution for every credit decision to satisfy Sharia Supervisory Board transparency and fairness reviews.",
    ],
    benchmarks,
    trainingReadiness: {
      completedSessions,
      totalSessions: trainingItems.length,
      teamSize: 6,
      focusAreas: [
        "AUC-ROC, Gini, KS & PSI Drift Backtesting",
        "CVA, Hazard Rates & LGD Term Structures",
        "SHAP Explainability & Ethical Fairness Audits",
        "Production MLOps & Champion-Challenger Governance",
      ],
    },
    rolloutTimeline,
  };

  res.json(GetExecutiveReportResponse.parse(report));
});

export default router;
