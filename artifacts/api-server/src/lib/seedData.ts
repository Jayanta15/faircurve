import { db, savedPoliciesTable, roadmapItemsTable } from "@workspace/db";
import { count, sql } from "drizzle-orm";
import { runPolicySimulation } from "./creditEngine";
import { logger } from "./logger";

let seededPromise: Promise<void> | null = null;

export function ensureSeeded(): Promise<void> {
  if (!seededPromise) {
    seededPromise = doSeed().catch((err) => {
      seededPromise = null;
      logger.error({ err }, "Failed to seed credit workbench tables");
      throw err;
    });
  }
  return seededPromise;
}

async function doSeed(): Promise<void> {
  // One-off cleanup for databases seeded before credential labels were removed
  await db.execute(sql`UPDATE roadmap_items SET
    title = replace(replace(title, 'CFA L2 CVA', 'Hazard-rate CVA'), 'CFA L2', 'Hazard-rate'),
    expected_impact = replace(replace(expected_impact, 'CFA L2 CVA', 'hazard-rate CVA'), 'CFA L2', 'hazard-rate'),
    description = replace(replace(description, 'CFA L2 CVA', 'hazard-rate CVA'), 'CFA L2', 'hazard-rate')
    WHERE title LIKE '%CFA%' OR expected_impact LIKE '%CFA%' OR description LIKE '%CFA%'`);
  await db.execute(sql`UPDATE roadmap_items SET expected_impact = 'Deterministic Sharia and CBUAE checks run before any ML score'
    WHERE expected_impact = '100% deterministic Sharia and CBUAE compliance prior to ML scoring'`);
  const [{ value: policyCount }] = await db
    .select({ value: count() })
    .from(savedPoliciesTable);

  if (policyCount === 0) {
    const presets = [
      {
        name: "Murabaha Challenger Balanced (CBUAE 50%)",
        productId: "murabaha-personal",
        modelType: "ml" as const,
        scoreCutoff: 615,
        maxDbrPercent: 50,
        enableAlternativeData: true,
        excludeNonHalalMerchants: true,
        notes: "Recommended 60-day production cut-off balancing thin-file inclusion and 171 bps implied spread.",
      },
      {
        name: "Halal BNPL Inclusive Cash-Flow Policy",
        productId: "halal-bnpl",
        modelType: "ml" as const,
        scoreCutoff: 590,
        maxDbrPercent: 45,
        enableAlternativeData: true,
        excludeNonHalalMerchants: true,
        notes: "Expands expat thin-file approval above 60% while cutting default rate vs. legacy rules.",
      },
      {
        name: "SME Trade Murabaha Prime Risk Guardrail",
        productId: "sme-working-capital",
        modelType: "ml" as const,
        scoreCutoff: 635,
        maxDbrPercent: 50,
        enableAlternativeData: true,
        excludeNonHalalMerchants: true,
        notes: "Asset-backed SME working capital cut-off aligned with 46% LGD and FTA VAT cadence signals.",
      },
    ];

    for (const p of presets) {
      const sim = runPolicySimulation(p.productId, {
        modelType: p.modelType,
        scoreCutoff: p.scoreCutoff,
        maxDbrPercent: p.maxDbrPercent,
        enableAlternativeData: p.enableAlternativeData,
        excludeNonHalalMerchants: p.excludeNonHalalMerchants,
      });
      if (!sim) continue;

      await db.insert(savedPoliciesTable).values({
        name: p.name,
        productId: p.productId,
        modelType: p.modelType,
        scoreCutoff: p.scoreCutoff,
        maxDbrPercent: p.maxDbrPercent,
        enableAlternativeData: p.enableAlternativeData,
        excludeNonHalalMerchants: p.excludeNonHalalMerchants,
        approvalRate: sim.approvalRate,
        defaultRate: sim.defaultRate,
        avgPdPercent: sim.avgPdPercent,
        estimatedCvaAed: sim.estimatedCvaAed,
        thinFileApprovalRate: sim.thinFileApprovalRate,
        netPortfolioMarginAed: sim.netPortfolioMarginAed,
        cbuaeCompliant: sim.cbuaeCompliant,
        notes: p.notes,
      });
    }
    logger.info("Seeded initial saved policy scenarios");
  }

  const [{ value: roadmapCount }] = await db
    .select({ value: count() })
    .from(roadmapItemsTable);

  if (roadmapCount === 0) {
    await db.insert(roadmapItemsTable).values([
      {
        phase: "days_1_20",
        category: "model_audit",
        title: "Quantitative Audit of Legacy Scorecards (3 Product Lines)",
        productId: "all",
        owner: "Credit Intelligence Lead",
        targetDay: 12,
        status: "completed",
        shariaSignOff: "approved",
        expectedImpact: "Baselines AUC-ROC, Gini, KS, PSI drift, and hazard-rate CVA across AED 385.5M book",
        description:
          "Completed backtesting across Murabaha Personal, Halal BNPL, and SME Working Capital portfolios, exposing 0.24-0.29 PSI drift and thin-file under-inclusion.",
      },
      {
        phase: "days_1_20",
        category: "sharia_governance",
        title: "CBUAE 50% DBR & Non-Halal MCC Hard Guardrail Specification",
        productId: "all",
        owner: "Sharia Compliance & Risk Policy",
        targetDay: 18,
        status: "completed",
        shariaSignOff: "approved",
        expectedImpact: "Deterministic Sharia and CBUAE checks run before any ML score",
        description:
          "Codified pre-scoring merchant category screening and CBUAE 50% Debt-Burden Ratio ceilings with zero-riba, zero-compounding-fee enforcement.",
      },
      {
        phase: "days_1_20",
        category: "team_training",
        title: "Workshop 1: Statistical Validation (AUC, Gini, KS & PSI Drift)",
        productId: "all",
        owner: "Credit Intelligence Lead",
        targetDay: 20,
        status: "completed",
        shariaSignOff: "not_required",
        expectedImpact: "Standardizes validation notebooks across 6 credit analysts and data scientists",
        description:
          "Hands-on Python evaluation session establishing unified model discrimination, calibration, and population stability reporting templates.",
      },
      {
        phase: "days_21_40",
        category: "ai_rollout",
        title: "Shadow Deployment: Murabaha Personal Gradient Boosting v2.1",
        productId: "murabaha-personal",
        owner: "Senior Credit Data Scientist",
        targetDay: 30,
        status: "in_progress",
        shariaSignOff: "approved",
        expectedImpact: "+0.244 Gini lift, -190 bps default rate, -37% CVA drag",
        description:
          "Running champion-challenger shadow scoring ingesting UAE WPS payroll regularity and rent/utility payment streaks.",
      },
      {
        phase: "days_21_40",
        category: "ai_rollout",
        title: "Open-Banking Cash-Flow Feature Pipeline for Halal BNPL",
        productId: "halal-bnpl",
        owner: "ML Engineering & Credit Risk",
        targetDay: 36,
        status: "in_progress",
        shariaSignOff: "pending",
        expectedImpact: "+30.8% thin-file approval gain while cutting default rate from 6.40% to 3.65%",
        description:
          "Integrating 90-day open-banking cash-flow surplus and cross-merchant installment stacking detection for LightGBM v2.0.",
      },
      {
        phase: "days_21_40",
        category: "team_training",
        title: "Workshop 2: Hazard-rate CVA/PD Term Structures & SHAP Explainability",
        productId: "all",
        owner: "Credit Intelligence Lead",
        targetDay: 38,
        status: "in_progress",
        shariaSignOff: "not_required",
        expectedImpact: "Connects ML PD outputs to Sukuk-discounted CVA and ethical reason codes",
        description:
          "Training analysts to translate hazard rates and LGD into CVA-adjusted Murabaha profit pricing and plain-English adverse action notices.",
      },
      {
        phase: "days_41_60",
        category: "ai_rollout",
        title: "SME Trade Murabaha Ensemble v2.2 & Dynamic LGD Integration",
        productId: "sme-working-capital",
        owner: "SME Risk Analytics Lead",
        targetDay: 48,
        status: "planned",
        shariaSignOff: "pending",
        expectedImpact: "AUC 0.861 (+0.119), implied credit spread reduced from 194 bps to 108 bps",
        description:
          "Deploying FTA VAT cadence and receivables aging features with inventory-backed recovery adjustments into CVA pricing.",
      },
      {
        phase: "days_41_60",
        category: "sharia_governance",
        title: "Sharia Supervisory Board Fairness & Ethical AI Attestation",
        productId: "all",
        owner: "Sharia Supervisory Board & Risk Lead",
        targetDay: 54,
        status: "planned",
        shariaSignOff: "pending",
        expectedImpact: "Formal Sharia board sign-off for full production cutover across all 3 lines",
        description:
          "Reviewing SHAP feature attribution, disparate impact audits, and ethical affordability boundaries before production promotion.",
      },
      {
        phase: "days_41_60",
        category: "team_training",
        title: "Workshop 3: Production MLOps, Drift Alerts & Executive Reporting",
        productId: "all",
        owner: "Credit Intelligence Lead",
        targetDay: 58,
        status: "planned",
        shariaSignOff: "not_required",
        expectedImpact: "Automated monthly PSI/CSI monitoring and board-ready KPI packs",
        description:
          "Establishing automated model health triggers, champion-challenger governance runbooks, and executive CVA/KPI briefing cadence.",
      },
    ]);
    logger.info("Seeded initial 60-day roadmap items");
  }
}
