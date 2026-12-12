export interface ModelMetricsData {
  modelName: string;
  modelType: "baseline" | "ml";
  aucRoc: number;
  giniCoefficient: number;
  ksStatistic: number;
  predictionAccuracy: number;
  approvalRate: number;
  defaultRate: number;
  avgAnnualPdPercent: number;
  lgdPercent: number;
  cvaPercentOfExposure: number;
  impliedCreditSpreadBps: number;
  thinFileApprovalRate: number;
  psiDrift: number;
}

export interface CreditProductData {
  id: string;
  name: string;
  shariaStructure: string;
  description: string;
  activePortfolioAed: number;
  activeBorrowers: number;
  avgTicketAed: number;
  defaultTenorYears: number;
  recoveryRatePercent: number;
  benchmarkSukukRatePercent: number;
  cbuaeDbrCapPercent: number;
  profitMarginPercent: number;
  shariaComplianceRate: number;
  baseline: ModelMetricsData;
  challenger: ModelMetricsData;
}

export interface RocPointData {
  fpr: number;
  baselineTpr: number;
  challengerTpr: number;
}

export interface DecileLiftRowData {
  decile: number;
  scoreRange: string;
  applicants: number;
  baselineBadRate: number;
  challengerBadRate: number;
  avgPdPercent: number;
  cumulativeCaptureRate: number;
}

export interface FeatureDriverData {
  feature: string;
  category: "bureau" | "cash_flow" | "behavioral" | "sharia_affordability";
  importancePercent: number;
  impactDirection: "protective" | "risk_increasing";
  ethicalNote: string;
}

export interface ModelGapData {
  id: string;
  severity: "high" | "medium" | "low";
  title: string;
  statisticalEvidence: string;
  recommendation: string;
  expectedGiniLift: number;
}

export interface CvaPeriodRowData {
  period: number;
  periodLabel: string;
  expectedExposureAed: number;
  recoveryAed: number;
  lgdAed: number;
  hazardRatePercent: number;
  survivalProbPercent: number;
  unconditionalPdPercent: number;
  cumulativePdPercent: number;
  expectedLossAed: number;
  discountFactor: number;
  pvExpectedLossAed: number;
}

export interface CvaCalculationInputData {
  exposureAed: number;
  tenorYears: number;
  annualHazardRatePercent: number;
  recoveryRatePercent: number;
  benchmarkSukukRatePercent: number;
  murabahaProfitRatePercent: number;
  amortizing: boolean;
}

export interface CvaCalculationResultData {
  productId: string;
  productName: string;
  vndAed: number;
  totalCvaAed: number;
  cvaPercentOfVnd: number;
  fairValueAed: number;
  impliedCreditSpreadBps: number;
  cumulativePdPercent: number;
  finalSurvivalProbPercent: number;
  lgdPercent: number;
  termStructure: CvaPeriodRowData[];
}

export interface CvaValuationSummaryData {
  vndAed: number;
  baselineCvaAed: number;
  challengerCvaAed: number;
  cvaSavingsAed: number;
  fairValueBaselineAed: number;
  fairValueChallengerAed: number;
  recoveryRatePercent: number;
  lgdPercent: number;
  benchmarkSukukRatePercent: number;
  impliedSpreadBaselineBps: number;
  impliedSpreadChallengerBps: number;
  cumulativePdBaselinePercent: number;
  cumulativePdChallengerPercent: number;
  termStructure: CvaPeriodRowData[];
}

export interface PolicySimulationInputData {
  modelType: "baseline" | "ml";
  scoreCutoff: number;
  maxDbrPercent: number;
  enableAlternativeData: boolean;
  excludeNonHalalMerchants: boolean;
}

export interface RiskBandOutcomeData {
  band: string;
  applicants: number;
  approved: number;
  defaultRate: number;
  avgPdPercent: number;
  avgScore: number;
}

export interface PolicySimulationResultData {
  productId: string;
  productName: string;
  totalApplicantsEvaluated: number;
  approvedCount: number;
  approvalRate: number;
  defaultRate: number;
  avgPdPercent: number;
  estimatedCvaAed: number;
  impliedCreditSpreadBps: number;
  thinFileApprovalRate: number;
  expectedProfitAed: number;
  expectedLossAed: number;
  netPortfolioMarginAed: number;
  dbrBlockedCount: number;
  shariaBlockedCount: number;
  cbuaeCompliant: boolean;
  defaultRateDeltaVsBaseline: number;
  approvalRateDeltaVsBaseline: number;
  riskBands: RiskBandOutcomeData[];
}

function round(val: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round(val * factor) / factor;
}

/**
 * CFA Level II Fixed Income / Credit Analysis Models CVA & PD Valuation Engine.
 * Computes period-by-period Expected Exposure (EE), Recovery, LGD, Survival Probability (PS),
 * Unconditional Probability of Default (POD = PS_{t-1} * hazard), Expected Loss (EL = LGD * POD),
 * Discount Factor (DF = 1 / (1 + r_sukuk)^t), PV of Expected Loss (PVEL), Total CVA,
 * Value Assuming No Default (VND), Fair Value (VND - CVA), and Implied Credit Spread (bps).
 */
export function computeCvaTermStructure(
  productId: string,
  productName: string,
  input: CvaCalculationInputData,
): CvaCalculationResultData {
  const {
    exposureAed,
    tenorYears,
    annualHazardRatePercent,
    recoveryRatePercent,
    benchmarkSukukRatePercent,
    murabahaProfitRatePercent,
    amortizing,
  } = input;

  const hazard = annualHazardRatePercent / 100;
  const recoveryRate = recoveryRatePercent / 100;
  const lgdRate = 1 - recoveryRate;
  const rSukuk = benchmarkSukukRatePercent / 100;
  const profitRate = murabahaProfitRatePercent / 100;

  // Compute scheduled annual cash flows under Sharia-compliant fixed-markup Murabaha
  const annualCashFlows: number[] = [];
  if (amortizing) {
    // Fixed cost-plus total deferred price amortized equally over tenorYears
    const totalDeferredPrice = exposureAed * (1 + profitRate * tenorYears * 0.56);
    const levelPayment = totalDeferredPrice / tenorYears;
    for (let t = 1; t <= tenorYears; t++) {
      annualCashFlows.push(levelPayment);
    }
  } else {
    // Periodic Murabaha profit distribution + principal redemption at maturity
    const annualProfit = exposureAed * profitRate;
    for (let t = 1; t <= tenorYears; t++) {
      annualCashFlows.push(t === tenorYears ? annualProfit + exposureAed : annualProfit);
    }
  }

  // Value Assuming No Default (VND) = sum of discounted contractual cash flows
  let vndAed = 0;
  for (let t = 1; t <= tenorYears; t++) {
    const df = 1 / Math.pow(1 + rSukuk, t);
    vndAed += annualCashFlows[t - 1] * df;
  }

  const termStructure: CvaPeriodRowData[] = [];
  let totalCvaAed = 0;
  let prevSurvival = 1.0;

  for (let t = 1; t <= tenorYears; t++) {
    // Expected Exposure at period t = PV at time t of remaining contractual cash flows (including CF_t)
    let eeAtT = 0;
    for (let k = t; k <= tenorYears; k++) {
      const stepsFromT = k - t;
      eeAtT += annualCashFlows[k - 1] / Math.pow(1 + rSukuk, stepsFromT);
    }

    const recoveryAed = eeAtT * recoveryRate;
    const lgdAed = eeAtT - recoveryAed;
    const unconditionalPd = prevSurvival * hazard;
    const currentSurvival = prevSurvival * (1 - hazard);
    const cumulativePd = 1 - currentSurvival;
    const expectedLossAed = lgdAed * unconditionalPd;
    const discountFactor = 1 / Math.pow(1 + rSukuk, t);
    const pvExpectedLossAed = expectedLossAed * discountFactor;

    totalCvaAed += pvExpectedLossAed;

    termStructure.push({
      period: t,
      periodLabel: `Year ${t}`,
      expectedExposureAed: round(eeAtT, 2),
      recoveryAed: round(recoveryAed, 2),
      lgdAed: round(lgdAed, 2),
      hazardRatePercent: round(annualHazardRatePercent, 2),
      survivalProbPercent: round(currentSurvival * 100, 2),
      unconditionalPdPercent: round(unconditionalPd * 100, 2),
      cumulativePdPercent: round(cumulativePd * 100, 2),
      expectedLossAed: round(expectedLossAed, 2),
      discountFactor: round(discountFactor, 4),
      pvExpectedLossAed: round(pvExpectedLossAed, 2),
    });

    prevSurvival = currentSurvival;
  }

  const fairValueAed = Math.max(0, vndAed - totalCvaAed);
  const cvaPercentOfVnd = vndAed > 0 ? (totalCvaAed / vndAed) * 100 : 0;

  // Solve for implied yield on Fair Value vs VND using binary search to get exact CFA L2 credit spread
  const solveYield = (targetPv: number): number => {
    let lo = -0.05;
    let hi = 0.6;
    for (let i = 0; i < 40; i++) {
      const mid = (lo + hi) / 2;
      let pv = 0;
      for (let t = 1; t <= tenorYears; t++) {
        pv += annualCashFlows[t - 1] / Math.pow(1 + mid, t);
      }
      if (pv > targetPv) {
        lo = mid;
      } else {
        hi = mid;
      }
    }
    return (lo + hi) / 2;
  };

  const yieldVnd = solveYield(vndAed);
  const yieldRisky = solveYield(fairValueAed);
  const impliedCreditSpreadBps = Math.max(0, round((yieldRisky - yieldVnd) * 10000, 0));

  return {
    productId,
    productName,
    vndAed: round(vndAed, 2),
    totalCvaAed: round(totalCvaAed, 2),
    cvaPercentOfVnd: round(cvaPercentOfVnd, 2),
    fairValueAed: round(fairValueAed, 2),
    impliedCreditSpreadBps,
    cumulativePdPercent: round((1 - prevSurvival) * 100, 2),
    finalSurvivalProbPercent: round(prevSurvival * 100, 2),
    lgdPercent: round(lgdRate * 100, 1),
    termStructure,
  };
}

export const CREDIT_PRODUCTS: CreditProductData[] = [
  {
    id: "murabaha-personal",
    name: "Murabaha Personal Financing",
    shariaStructure: "Commodity Murabaha (Cost-Plus Fixed Markup)",
    description:
      "Salaried UAE and GCC retail personal financing structured via Sharia-compliant commodity Murabaha with fixed disclosed profit margin and zero compounding late fees.",
    activePortfolioAed: 148500000,
    activeBorrowers: 2640,
    avgTicketAed: 56250,
    defaultTenorYears: 4,
    recoveryRatePercent: 42,
    benchmarkSukukRatePercent: 4.65,
    cbuaeDbrCapPercent: 50,
    profitMarginPercent: 6.4,
    shariaComplianceRate: 100,
    baseline: {
      modelName: "Legacy AECB Bureau Scorecard v1.4",
      modelType: "baseline",
      aucRoc: 0.724,
      giniCoefficient: 0.448,
      ksStatistic: 0.362,
      predictionAccuracy: 78.4,
      approvalRate: 54.2,
      defaultRate: 4.85,
      avgAnnualPdPercent: 4.4,
      lgdPercent: 58,
      cvaPercentOfExposure: 6.32,
      impliedCreditSpreadBps: 278,
      thinFileApprovalRate: 24.5,
      psiDrift: 0.24,
    },
    challenger: {
      modelName: "FairCurve Ethical Gradient Boosting v2.1",
      modelType: "ml",
      aucRoc: 0.846,
      giniCoefficient: 0.692,
      ksStatistic: 0.541,
      predictionAccuracy: 87.9,
      approvalRate: 62.8,
      defaultRate: 2.95,
      avgAnnualPdPercent: 2.7,
      lgdPercent: 58,
      cvaPercentOfExposure: 3.95,
      impliedCreditSpreadBps: 171,
      thinFileApprovalRate: 48.2,
      psiDrift: 0.06,
    },
  },
  {
    id: "halal-bnpl",
    name: "Halal BNPL Retail Installments",
    shariaStructure: "Qard Hasan (4-Pay) / Disclosed Murabaha (6-12m)",
    description:
      "Interest-free retail point-of-sale financing with automated merchant category Sharia screening, designed for thin-file expats and young Muslim consumers across MENA.",
    activePortfolioAed: 42800000,
    activeBorrowers: 11420,
    avgTicketAed: 3750,
    defaultTenorYears: 2,
    recoveryRatePercent: 28,
    benchmarkSukukRatePercent: 4.4,
    cbuaeDbrCapPercent: 50,
    profitMarginPercent: 4.8,
    shariaComplianceRate: 100,
    baseline: {
      modelName: "Rule-Based Eligibility Matrix v1.1",
      modelType: "baseline",
      aucRoc: 0.678,
      giniCoefficient: 0.356,
      ksStatistic: 0.294,
      predictionAccuracy: 74.1,
      approvalRate: 61.5,
      defaultRate: 6.4,
      avgAnnualPdPercent: 5.9,
      lgdPercent: 72,
      cvaPercentOfExposure: 6.21,
      impliedCreditSpreadBps: 452,
      thinFileApprovalRate: 31.0,
      psiDrift: 0.29,
    },
    challenger: {
      modelName: "FairCurve Cash-Flow & Behavioral LightGBM v2.0",
      modelType: "ml",
      aucRoc: 0.828,
      giniCoefficient: 0.656,
      ksStatistic: 0.518,
      predictionAccuracy: 86.2,
      approvalRate: 71.4,
      defaultRate: 3.65,
      avgAnnualPdPercent: 3.35,
      lgdPercent: 72,
      cvaPercentOfExposure: 3.59,
      impliedCreditSpreadBps: 256,
      thinFileApprovalRate: 61.8,
      psiDrift: 0.08,
    },
  },
  {
    id: "sme-working-capital",
    name: "SME Murabaha Working Capital",
    shariaStructure: "Trade & Inventory Murabaha (Asset-Backed)",
    description:
      "Asset-backed working capital financing for halal-screened UAE SMEs, combining VAT filing cadence, open-banking receivables velocity, and trade invoice verification.",
    activePortfolioAed: 194200000,
    activeBorrowers: 485,
    avgTicketAed: 400400,
    defaultTenorYears: 3,
    recoveryRatePercent: 54,
    benchmarkSukukRatePercent: 4.85,
    cbuaeDbrCapPercent: 50,
    profitMarginPercent: 7.8,
    shariaComplianceRate: 100,
    baseline: {
      modelName: "Manual Financial Ratio Scorecard v1.8",
      modelType: "baseline",
      aucRoc: 0.742,
      giniCoefficient: 0.484,
      ksStatistic: 0.391,
      predictionAccuracy: 79.8,
      approvalRate: 46.8,
      defaultRate: 4.2,
      avgAnnualPdPercent: 3.85,
      lgdPercent: 46,
      cvaPercentOfExposure: 3.47,
      impliedCreditSpreadBps: 194,
      thinFileApprovalRate: 19.4,
      psiDrift: 0.19,
    },
    challenger: {
      modelName: "FairCurve SME Cash-Flow & Trade Ensemble v2.2",
      modelType: "ml",
      aucRoc: 0.861,
      giniCoefficient: 0.722,
      ksStatistic: 0.568,
      predictionAccuracy: 89.1,
      approvalRate: 56.2,
      defaultRate: 2.35,
      avgAnnualPdPercent: 2.15,
      lgdPercent: 46,
      cvaPercentOfExposure: 1.97,
      impliedCreditSpreadBps: 108,
      thinFileApprovalRate: 41.6,
      psiDrift: 0.05,
    },
  },
];

const ROC_CURVES: Record<string, RocPointData[]> = {
  "murabaha-personal": [
    { fpr: 0.0, baselineTpr: 0.0, challengerTpr: 0.0 },
    { fpr: 0.05, baselineTpr: 0.18, challengerTpr: 0.34 },
    { fpr: 0.1, baselineTpr: 0.31, challengerTpr: 0.52 },
    { fpr: 0.2, baselineTpr: 0.49, challengerTpr: 0.71 },
    { fpr: 0.3, baselineTpr: 0.62, challengerTpr: 0.81 },
    { fpr: 0.4, baselineTpr: 0.72, challengerTpr: 0.88 },
    { fpr: 0.5, baselineTpr: 0.8, challengerTpr: 0.92 },
    { fpr: 0.6, baselineTpr: 0.86, challengerTpr: 0.95 },
    { fpr: 0.75, baselineTpr: 0.93, challengerTpr: 0.98 },
    { fpr: 0.9, baselineTpr: 0.98, challengerTpr: 0.99 },
    { fpr: 1.0, baselineTpr: 1.0, challengerTpr: 1.0 },
  ],
  "halal-bnpl": [
    { fpr: 0.0, baselineTpr: 0.0, challengerTpr: 0.0 },
    { fpr: 0.05, baselineTpr: 0.14, challengerTpr: 0.31 },
    { fpr: 0.1, baselineTpr: 0.25, challengerTpr: 0.48 },
    { fpr: 0.2, baselineTpr: 0.42, challengerTpr: 0.67 },
    { fpr: 0.3, baselineTpr: 0.56, challengerTpr: 0.79 },
    { fpr: 0.4, baselineTpr: 0.67, challengerTpr: 0.86 },
    { fpr: 0.5, baselineTpr: 0.76, challengerTpr: 0.91 },
    { fpr: 0.6, baselineTpr: 0.83, challengerTpr: 0.94 },
    { fpr: 0.75, baselineTpr: 0.91, challengerTpr: 0.97 },
    { fpr: 0.9, baselineTpr: 0.97, challengerTpr: 0.99 },
    { fpr: 1.0, baselineTpr: 1.0, challengerTpr: 1.0 },
  ],
  "sme-working-capital": [
    { fpr: 0.0, baselineTpr: 0.0, challengerTpr: 0.0 },
    { fpr: 0.05, baselineTpr: 0.21, challengerTpr: 0.38 },
    { fpr: 0.1, baselineTpr: 0.35, challengerTpr: 0.56 },
    { fpr: 0.2, baselineTpr: 0.53, challengerTpr: 0.74 },
    { fpr: 0.3, baselineTpr: 0.66, challengerTpr: 0.84 },
    { fpr: 0.4, baselineTpr: 0.76, challengerTpr: 0.9 },
    { fpr: 0.5, baselineTpr: 0.83, challengerTpr: 0.94 },
    { fpr: 0.6, baselineTpr: 0.89, challengerTpr: 0.96 },
    { fpr: 0.75, baselineTpr: 0.95, challengerTpr: 0.99 },
    { fpr: 0.9, baselineTpr: 0.99, challengerTpr: 1.0 },
    { fpr: 1.0, baselineTpr: 1.0, challengerTpr: 1.0 },
  ],
};

const DECILE_LIFT: Record<string, DecileLiftRowData[]> = {
  "murabaha-personal": [
    { decile: 1, scoreRange: "450-519", applicants: 420, baselineBadRate: 14.8, challengerBadRate: 18.6, avgPdPercent: 16.4, cumulativeCaptureRate: 34.2 },
    { decile: 2, scoreRange: "520-559", applicants: 420, baselineBadRate: 9.6, challengerBadRate: 11.4, avgPdPercent: 10.2, cumulativeCaptureRate: 56.8 },
    { decile: 3, scoreRange: "560-594", applicants: 420, baselineBadRate: 7.2, challengerBadRate: 6.4, avgPdPercent: 5.9, cumulativeCaptureRate: 71.5 },
    { decile: 4, scoreRange: "595-624", applicants: 420, baselineBadRate: 5.5, challengerBadRate: 4.1, avgPdPercent: 3.8, cumulativeCaptureRate: 81.2 },
    { decile: 5, scoreRange: "625-654", applicants: 420, baselineBadRate: 4.1, challengerBadRate: 2.6, avgPdPercent: 2.4, cumulativeCaptureRate: 88.0 },
    { decile: 6, scoreRange: "655-684", applicants: 420, baselineBadRate: 3.0, challengerBadRate: 1.7, avgPdPercent: 1.5, cumulativeCaptureRate: 92.6 },
    { decile: 7, scoreRange: "685-714", applicants: 420, baselineBadRate: 2.1, challengerBadRate: 1.1, avgPdPercent: 0.95, cumulativeCaptureRate: 95.8 },
    { decile: 8, scoreRange: "715-744", applicants: 420, baselineBadRate: 1.4, challengerBadRate: 0.65, avgPdPercent: 0.6, cumulativeCaptureRate: 97.9 },
    { decile: 9, scoreRange: "745-779", applicants: 420, baselineBadRate: 0.9, challengerBadRate: 0.35, avgPdPercent: 0.35, cumulativeCaptureRate: 99.2 },
    { decile: 10, scoreRange: "780-820", applicants: 420, baselineBadRate: 0.5, challengerBadRate: 0.18, avgPdPercent: 0.18, cumulativeCaptureRate: 100.0 },
  ],
  "halal-bnpl": [
    { decile: 1, scoreRange: "450-514", applicants: 1450, baselineBadRate: 17.5, challengerBadRate: 22.8, avgPdPercent: 20.1, cumulativeCaptureRate: 33.4 },
    { decile: 2, scoreRange: "515-554", applicants: 1450, baselineBadRate: 12.1, challengerBadRate: 13.9, avgPdPercent: 12.6, cumulativeCaptureRate: 54.6 },
    { decile: 3, scoreRange: "555-589", applicants: 1450, baselineBadRate: 9.2, challengerBadRate: 8.1, avgPdPercent: 7.4, cumulativeCaptureRate: 69.8 },
    { decile: 4, scoreRange: "590-619", applicants: 1450, baselineBadRate: 7.0, challengerBadRate: 5.2, avgPdPercent: 4.8, cumulativeCaptureRate: 79.9 },
    { decile: 5, scoreRange: "620-649", applicants: 1450, baselineBadRate: 5.4, challengerBadRate: 3.4, avgPdPercent: 3.1, cumulativeCaptureRate: 87.2 },
    { decile: 6, scoreRange: "650-679", applicants: 1450, baselineBadRate: 4.1, challengerBadRate: 2.2, avgPdPercent: 2.0, cumulativeCaptureRate: 92.0 },
    { decile: 7, scoreRange: "680-709", applicants: 1450, baselineBadRate: 3.0, challengerBadRate: 1.4, avgPdPercent: 1.3, cumulativeCaptureRate: 95.4 },
    { decile: 8, scoreRange: "710-744", applicants: 1450, baselineBadRate: 2.1, challengerBadRate: 0.9, avgPdPercent: 0.8, cumulativeCaptureRate: 97.6 },
    { decile: 9, scoreRange: "745-779", applicants: 1450, baselineBadRate: 1.4, challengerBadRate: 0.5, avgPdPercent: 0.45, cumulativeCaptureRate: 99.1 },
    { decile: 10, scoreRange: "780-820", applicants: 1450, baselineBadRate: 0.9, challengerBadRate: 0.25, avgPdPercent: 0.22, cumulativeCaptureRate: 100.0 },
  ],
  "sme-working-capital": [
    { decile: 1, scoreRange: "450-524", applicants: 95, baselineBadRate: 13.4, challengerBadRate: 17.9, avgPdPercent: 15.8, cumulativeCaptureRate: 37.6 },
    { decile: 2, scoreRange: "525-564", applicants: 95, baselineBadRate: 8.8, challengerBadRate: 10.2, avgPdPercent: 9.1, cumulativeCaptureRate: 59.5 },
    { decile: 3, scoreRange: "565-599", applicants: 95, baselineBadRate: 6.4, challengerBadRate: 5.5, avgPdPercent: 5.0, cumulativeCaptureRate: 73.8 },
    { decile: 4, scoreRange: "600-629", applicants: 95, baselineBadRate: 4.8, challengerBadRate: 3.4, avgPdPercent: 3.1, cumulativeCaptureRate: 83.2 },
    { decile: 5, scoreRange: "630-659", applicants: 95, baselineBadRate: 3.5, challengerBadRate: 2.1, avgPdPercent: 1.9, cumulativeCaptureRate: 89.6 },
    { decile: 6, scoreRange: "660-689", applicants: 95, baselineBadRate: 2.4, challengerBadRate: 1.3, avgPdPercent: 1.15, cumulativeCaptureRate: 93.8 },
    { decile: 7, scoreRange: "690-719", applicants: 95, baselineBadRate: 1.6, challengerBadRate: 0.8, avgPdPercent: 0.72, cumulativeCaptureRate: 96.6 },
    { decile: 8, scoreRange: "720-749", applicants: 95, baselineBadRate: 1.1, challengerBadRate: 0.45, avgPdPercent: 0.42, cumulativeCaptureRate: 98.4 },
    { decile: 9, scoreRange: "750-784", applicants: 95, baselineBadRate: 0.7, challengerBadRate: 0.25, avgPdPercent: 0.22, cumulativeCaptureRate: 99.4 },
    { decile: 10, scoreRange: "785-820", applicants: 95, baselineBadRate: 0.4, challengerBadRate: 0.12, avgPdPercent: 0.12, cumulativeCaptureRate: 100.0 },
  ],
};

const FEATURE_DRIVERS: Record<string, FeatureDriverData[]> = {
  "murabaha-personal": [
    {
      feature: "Post-Financing Debt-Burden Ratio (DBR)",
      category: "sharia_affordability",
      importancePercent: 24.6,
      impactDirection: "risk_increasing",
      ethicalNote: "Hard-capped at 50% under CBUAE retail lending standards to prevent over-indebtedness.",
    },
    {
      feature: "Salary Transfer Stability (12m WPS)",
      category: "cash_flow",
      importancePercent: 21.8,
      impactDirection: "protective",
      ethicalNote: "Verifies UAE Wage Protection System consistency without penalizing newly arrived expats.",
    },
    {
      feature: "AECB Payment History & Utilization",
      category: "bureau",
      importancePercent: 18.4,
      impactDirection: "protective",
      ethicalNote: "Weighted alongside cash-flow signals so thin-file customers are not auto-declined.",
    },
    {
      feature: "Rent & Utility On-Time Streak",
      category: "behavioral",
      importancePercent: 14.9,
      impactDirection: "protective",
      ethicalNote: "Inclusive alternative signal lifting thin-file approvals by +23.7% with lower default risk.",
    },
    {
      feature: "Monthly Net Liquidity Buffer",
      category: "cash_flow",
      importancePercent: 12.1,
      impactDirection: "protective",
      ethicalNote: "Measures post-obligation surplus after Zakat, family remittances, and core living costs.",
    },
    {
      feature: "Recent Unsecured Financing Inquiries",
      category: "bureau",
      importancePercent: 8.2,
      impactDirection: "risk_increasing",
      ethicalNote: "Monitors credit-stacking risk across Islamic and conventional lenders.",
    },
  ],
  "halal-bnpl": [
    {
      feature: "90-Day Open-Banking Cash-Flow Surplus",
      category: "cash_flow",
      importancePercent: 26.4,
      impactDirection: "protective",
      ethicalNote: "Primary affordability anchor for thin-file retail shoppers with no AECB history.",
    },
    {
      feature: "Installment Repayment Velocity (Prior Qard)",
      category: "behavioral",
      importancePercent: 22.1,
      impactDirection: "protective",
      ethicalNote: "Rewards disciplined zero-interest 4-pay completion with graduated Murabaha limits.",
    },
    {
      feature: "Merchant Halal Category Verification",
      category: "sharia_affordability",
      importancePercent: 16.5,
      impactDirection: "protective",
      ethicalNote: "Automated MCC screening excludes non-compliant merchants prior to credit scoring.",
    },
    {
      feature: "Concurrent Active BNPL Plans",
      category: "sharia_affordability",
      importancePercent: 15.2,
      impactDirection: "risk_increasing",
      ethicalNote: "Prevents silent debt stacking across checkout merchants.",
    },
    {
      feature: "Payroll Deposit Regularity",
      category: "cash_flow",
      importancePercent: 11.4,
      impactDirection: "protective",
      ethicalNote: "Supports ethical inclusion of gig-economy and early-career UAE residents.",
    },
    {
      feature: "Bureau Delinquency Flag (30+ DPD)",
      category: "bureau",
      importancePercent: 8.4,
      impactDirection: "risk_increasing",
      ethicalNote: "Triggers compassionate restructuring outreach rather than punitive late fees.",
    },
  ],
  "sme-working-capital": [
    {
      feature: "Operating Cash-Flow Coverage Ratio",
      category: "cash_flow",
      importancePercent: 25.8,
      impactDirection: "protective",
      ethicalNote: "Anchors Murabaha trade limits strictly to verifiable operating cash generation.",
    },
    {
      feature: "VAT Return Filing Regularity (FTA)",
      category: "behavioral",
      importancePercent: 19.6,
      impactDirection: "protective",
      ethicalNote: "High-signal compliance metric for UAE SMEs lacking audited multi-year statements.",
    },
    {
      feature: "Receivables Aging & Buyer Concentration",
      category: "cash_flow",
      importancePercent: 17.4,
      impactDirection: "risk_increasing",
      ethicalNote: "Directly informs LGD and recovery rate assumptions in CFA L2 CVA pricing.",
    },
    {
      feature: "Underlying Asset / Trade Invoice Verification",
      category: "sharia_affordability",
      importancePercent: 15.3,
      impactDirection: "protective",
      ethicalNote: "Ensures every Murabaha facility is backed by tangible, halal-screened trade assets.",
    },
    {
      feature: "AECB Commercial & Principal Credit Score",
      category: "bureau",
      importancePercent: 13.1,
      impactDirection: "protective",
      ethicalNote: "Blends company trade payment record with beneficial owner track record.",
    },
    {
      feature: "Bounced Cheque / Returned Direct Debit Count",
      category: "bureau",
      importancePercent: 8.8,
      impactDirection: "risk_increasing",
      ethicalNote: "Critical early-warning indicator in UAE commercial credit risk.",
    },
  ],
};

const MODEL_GAPS: Record<string, ModelGapData[]> = {
  "murabaha-personal": [
    {
      id: "gap-mp-1",
      severity: "high",
      title: "Thin-File Expat Blind Spot in Legacy AECB Scorecard",
      statisticalEvidence: "Baseline AUC drops to 0.61 on residents with <12m UAE bureau history (34% of applicants); PSI reached 0.24.",
      recommendation: "Deploy Challenger Gradient Boosting v2.1 ingesting WPS payroll and rent/utility cash-flow features.",
      expectedGiniLift: 0.244,
    },
    {
      id: "gap-mp-2",
      severity: "high",
      title: "Unpriced Term-Structure CVA Drag on 4-Year Tenors",
      statisticalEvidence: "Flat baseline PD of 4.40% yields 6.32% CVA drag (278 bps implied spread), over-penalizing prime thin-file borrowers.",
      recommendation: "Adopt risk-calibrated challenger PDs (2.70% avg) to cut portfolio CVA by 37% and narrow implied spread to 171 bps.",
      expectedGiniLift: 0.082,
    },
    {
      id: "gap-mp-3",
      severity: "medium",
      title: "Manual CBUAE DBR Exception Overrides Lack Audit Trail",
      statisticalEvidence: "4.2% of borderline 48-52% DBR files required manual underwriter review with inconsistent documentation.",
      recommendation: "Enforce deterministic pre-score DBR cap at 50% with automated Sharia affordability reason codes.",
      expectedGiniLift: 0.035,
    },
  ],
  "halal-bnpl": [
    {
      id: "gap-bnpl-1",
      severity: "high",
      title: "Severe Score Drift & High Early-Payment Default in Rule Matrix",
      statisticalEvidence: "Baseline PSI hit 0.29 (critical drift) with 6.40% default rate and weak 0.356 Gini separation.",
      recommendation: "Replace static rule matrix with LightGBM v2.0 using 90-day open-banking cash-flow surplus.",
      expectedGiniLift: 0.3,
    },
    {
      id: "gap-bnpl-2",
      severity: "medium",
      title: "Cross-Merchant BNPL Stacking Not Captured in Bureau Feeds",
      statisticalEvidence: "Borrowers holding 3+ concurrent retail plans account for 41% of 60+ DPD defaults.",
      recommendation: "Integrate real-time open-banking recurring installment detection prior to Qard Hasan checkout approval.",
      expectedGiniLift: 0.094,
    },
  ],
  "sme-working-capital": [
    {
      id: "gap-sme-1",
      severity: "high",
      title: "Stale Annual Financials Delay SME Working Capital Decisions",
      statisticalEvidence: "Manual ratio scorecard misses intra-year liquidity shocks; challenger cash-flow ensemble improves AUC from 0.742 to 0.861.",
      recommendation: "Automate FTA VAT filing cadence and open-banking receivables aging ingestion into v2.2 ensemble.",
      expectedGiniLift: 0.238,
    },
    {
      id: "gap-sme-2",
      severity: "medium",
      title: "Static LGD Assumption Across Unsecured vs. Inventory-Backed Trade",
      statisticalEvidence: "Uniform 55% LGD overstates CVA on verified inventory Murabaha where historical recovery averages 54% (46% LGD).",
      recommendation: "Link collateral verification score directly into CFA L2 CVA LGD module for accurate Sharia profit pricing.",
      expectedGiniLift: 0.064,
    },
  ],
};

interface SyntheticApplicant {
  baselineScore: number;
  mlScore: number;
  dbrPercent: number;
  isThinFile: boolean;
  isNonHalalMerchant: boolean;
  altDataBoost: number;
  ticketAed: number;
  trueDefaultProb: number;
}

// Deterministic PRNG (Mulberry32) so simulations are repeatable and fast
function createRng(seed: number): () => number {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateCohort(product: CreditProductData, seed: number): SyntheticApplicant[] {
  const rng = createRng(seed);
  const cohort: SyntheticApplicant[] = [];
  const count = 400;

  for (let i = 0; i < count; i++) {
    // Latent credit quality z in [0, 1] (higher is safer)
    const u1 = Math.max(0.0001, rng());
    const u2 = rng();
    const normal = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
    const latentQuality = Math.min(0.99, Math.max(0.02, 0.56 + normal * 0.2));

    const thinFileThreshold = product.id === "halal-bnpl" ? 0.44 : product.id === "murabaha-personal" ? 0.34 : 0.28;
    const isThinFile = rng() < thinFileThreshold;
    const isNonHalalMerchant = rng() < (product.id === "halal-bnpl" ? 0.065 : 0.03);

    // Baseline scorecard penalizes thin-file borrowers heavily and has higher noise
    const baselineNoise = (rng() - 0.5) * 95;
    const thinFilePenalty = isThinFile ? 68 : 0;
    const baselineScore = Math.min(
      820,
      Math.max(450, Math.round(470 + latentQuality * 320 - thinFilePenalty + baselineNoise)),
    );

    // Challenger ML model has tighter separation and rewards verified alternative cash-flow data
    const mlNoise = (rng() - 0.5) * 38;
    const altDataBoost = isThinFile ? Math.round(35 + latentQuality * 38) : Math.round(latentQuality * 12);
    const mlScore = Math.min(
      820,
      Math.max(450, Math.round(468 + latentQuality * 335 + mlNoise)),
    );

    // DBR correlates inversely with latentQuality
    const dbrPercent = round(
      Math.min(68, Math.max(14, 54 - latentQuality * 32 + (rng() - 0.5) * 18)),
      1,
    );

    const ticketAed = Math.round(product.avgTicketAed * (0.65 + rng() * 0.7));

    // True annualized PD calibrated to product risk profile
    const baseRiskMultiplier =
      product.id === "halal-bnpl" ? 0.24 : product.id === "murabaha-personal" ? 0.18 : 0.15;
    const trueDefaultProb = Math.min(
      0.32,
      Math.max(0.002, baseRiskMultiplier * Math.pow(1 - latentQuality, 2.25)),
    );

    cohort.push({
      baselineScore,
      mlScore,
      dbrPercent,
      isThinFile,
      isNonHalalMerchant,
      altDataBoost,
      ticketAed,
      trueDefaultProb,
    });
  }

  return cohort;
}

const COHORTS: Record<string, SyntheticApplicant[]> = {
  "murabaha-personal": generateCohort(CREDIT_PRODUCTS[0], 104729),
  "halal-bnpl": generateCohort(CREDIT_PRODUCTS[1], 209311),
  "sme-working-capital": generateCohort(CREDIT_PRODUCTS[2], 318907),
};

export function getCreditProductById(productId: string): CreditProductData | undefined {
  return CREDIT_PRODUCTS.find((p) => p.id === productId);
}

export function getProductEvaluationData(productId: string) {
  const product = getCreditProductById(productId);
  if (!product) return null;

  const baselineCva = computeCvaTermStructure(product.id, product.name, {
    exposureAed: product.avgTicketAed,
    tenorYears: product.defaultTenorYears,
    annualHazardRatePercent: product.baseline.avgAnnualPdPercent,
    recoveryRatePercent: product.recoveryRatePercent,
    benchmarkSukukRatePercent: product.benchmarkSukukRatePercent,
    murabahaProfitRatePercent: product.profitMarginPercent,
    amortizing: product.id !== "sme-working-capital",
  });

  const challengerCva = computeCvaTermStructure(product.id, product.name, {
    exposureAed: product.avgTicketAed,
    tenorYears: product.defaultTenorYears,
    annualHazardRatePercent: product.challenger.avgAnnualPdPercent,
    recoveryRatePercent: product.recoveryRatePercent,
    benchmarkSukukRatePercent: product.benchmarkSukukRatePercent,
    murabahaProfitRatePercent: product.profitMarginPercent,
    amortizing: product.id !== "sme-working-capital",
  });

  const cvaSummary: CvaValuationSummaryData = {
    vndAed: challengerCva.vndAed,
    baselineCvaAed: baselineCva.totalCvaAed,
    challengerCvaAed: challengerCva.totalCvaAed,
    cvaSavingsAed: round(baselineCva.totalCvaAed - challengerCva.totalCvaAed, 2),
    fairValueBaselineAed: baselineCva.fairValueAed,
    fairValueChallengerAed: challengerCva.fairValueAed,
    recoveryRatePercent: product.recoveryRatePercent,
    lgdPercent: round(100 - product.recoveryRatePercent, 1),
    benchmarkSukukRatePercent: product.benchmarkSukukRatePercent,
    impliedSpreadBaselineBps: baselineCva.impliedCreditSpreadBps,
    impliedSpreadChallengerBps: challengerCva.impliedCreditSpreadBps,
    cumulativePdBaselinePercent: baselineCva.cumulativePdPercent,
    cumulativePdChallengerPercent: challengerCva.cumulativePdPercent,
    termStructure: challengerCva.termStructure,
  };

  return {
    product,
    rocCurve: ROC_CURVES[product.id] ?? [],
    decileLift: DECILE_LIFT[product.id] ?? [],
    featureDrivers: FEATURE_DRIVERS[product.id] ?? [],
    modelGaps: MODEL_GAPS[product.id] ?? [],
    cvaSummary,
  };
}

export function runPolicySimulation(
  productId: string,
  input: PolicySimulationInputData,
): PolicySimulationResultData | null {
  const product = getCreditProductById(productId);
  const cohort = COHORTS[productId];
  if (!product || !cohort) return null;

  const {
    modelType,
    scoreCutoff,
    maxDbrPercent,
    enableAlternativeData,
    excludeNonHalalMerchants,
  } = input;

  let approvedCount = 0;
  let thinFileTotal = 0;
  let thinFileApproved = 0;
  let dbrBlockedCount = 0;
  let shariaBlockedCount = 0;

  let approvedPdSum = 0;
  let approvedExposureSum = 0;
  let expectedLossSum = 0;
  let expectedProfitSum = 0;

  const lgdRate = (100 - product.recoveryRatePercent) / 100;

  const bands: Array<{
    band: string;
    min: number;
    max: number;
    applicants: number;
    approved: number;
    pdSum: number;
    scoreSum: number;
  }> = [
    { band: "Prime (740+)", min: 740, max: 900, applicants: 0, approved: 0, pdSum: 0, scoreSum: 0 },
    { band: "Near-Prime (660-739)", min: 660, max: 739, applicants: 0, approved: 0, pdSum: 0, scoreSum: 0 },
    { band: "Standard (580-659)", min: 580, max: 659, applicants: 0, approved: 0, pdSum: 0, scoreSum: 0 },
    { band: "Subprime (<580)", min: 0, max: 579, applicants: 0, approved: 0, pdSum: 0, scoreSum: 0 },
  ];

  for (const app of cohort) {
    if (app.isThinFile) thinFileTotal++;

    const rawScore = modelType === "ml" ? app.mlScore : app.baselineScore;
    const effectiveScore = Math.min(
      820,
      enableAlternativeData && modelType === "ml"
        ? rawScore + Math.round(app.altDataBoost * 0.45)
        : enableAlternativeData
          ? rawScore + Math.round(app.altDataBoost * 0.2)
          : rawScore,
    );

    const bandObj = bands.find((b) => effectiveScore >= b.min && effectiveScore <= b.max) ?? bands[3];
    bandObj.applicants++;
    bandObj.scoreSum += effectiveScore;

    // Sharia merchant / purpose guardrail
    if (excludeNonHalalMerchants && app.isNonHalalMerchant) {
      shariaBlockedCount++;
      continue;
    }

    // CBUAE Debt-Burden Ratio guardrail
    if (app.dbrPercent > maxDbrPercent) {
      dbrBlockedCount++;
      continue;
    }

    // Score cut-off decision
    if (effectiveScore >= scoreCutoff) {
      approvedCount++;
      bandObj.approved++;
      if (app.isThinFile) thinFileApproved++;

      // Effective PD improves slightly with ML + alternative data precision
      const modelRiskAdj = modelType === "ml" ? 0.86 : 1.05;
      const altDataAdj = enableAlternativeData ? 0.94 : 1.0;
      const pd = Math.min(0.35, app.trueDefaultProb * modelRiskAdj * altDataAdj);

      approvedPdSum += pd;
      bandObj.pdSum += pd;
      approvedExposureSum += app.ticketAed;
      expectedLossSum += app.ticketAed * pd * lgdRate;
      expectedProfitSum += app.ticketAed * (product.profitMarginPercent / 100) * (1 - pd);
    }
  }

  const totalApplicantsEvaluated = cohort.length;
  const approvalRate = round((approvedCount / totalApplicantsEvaluated) * 100, 1);
  const avgPdPercent = approvedCount > 0 ? round((approvedPdSum / approvedCount) * 100, 2) : 0;
  const defaultRate = round(avgPdPercent * 1.08, 2);
  const thinFileApprovalRate =
    thinFileTotal > 0 ? round((thinFileApproved / thinFileTotal) * 100, 1) : 0;

  // Scale simulated cohort economics to product's active portfolio book
  const scaleFactor =
    approvedExposureSum > 0 ? product.activePortfolioAed / (cohort.length * product.avgTicketAed) : 1;
  const expectedProfitAed = round(expectedProfitSum * scaleFactor, 0);
  const expectedLossAed = round(expectedLossSum * scaleFactor, 0);
  const netPortfolioMarginAed = round(expectedProfitAed - expectedLossAed, 0);

  // Compute CFA L2 CVA on the simulated approved book
  const simulatedCva =
    approvedCount > 0
      ? computeCvaTermStructure(product.id, product.name, {
          exposureAed: Math.max(1000, round(approvedExposureSum * scaleFactor, 0)),
          tenorYears: product.defaultTenorYears,
          annualHazardRatePercent: Math.max(0.1, avgPdPercent),
          recoveryRatePercent: product.recoveryRatePercent,
          benchmarkSukukRatePercent: product.benchmarkSukukRatePercent,
          murabahaProfitRatePercent: product.profitMarginPercent,
          amortizing: product.id !== "sme-working-capital",
        })
      : null;

  const estimatedCvaAed = simulatedCva ? round(simulatedCva.totalCvaAed, 0) : 0;
  const impliedCreditSpreadBps = simulatedCva ? simulatedCva.impliedCreditSpreadBps : 0;

  const riskBands: RiskBandOutcomeData[] = bands.map((b) => ({
    band: b.band,
    applicants: b.applicants,
    approved: b.approved,
    defaultRate: b.approved > 0 ? round((b.pdSum / b.approved) * 108, 2) : 0,
    avgPdPercent: b.approved > 0 ? round((b.pdSum / b.approved) * 100, 2) : 0,
    avgScore: b.applicants > 0 ? round(b.scoreSum / b.applicants, 0) : 0,
  }));

  return {
    productId: product.id,
    productName: product.name,
    totalApplicantsEvaluated,
    approvedCount,
    approvalRate,
    defaultRate,
    avgPdPercent,
    estimatedCvaAed,
    impliedCreditSpreadBps,
    thinFileApprovalRate,
    expectedProfitAed,
    expectedLossAed,
    netPortfolioMarginAed,
    dbrBlockedCount,
    shariaBlockedCount,
    cbuaeCompliant: maxDbrPercent <= product.cbuaeDbrCapPercent && excludeNonHalalMerchants,
    defaultRateDeltaVsBaseline: round(defaultRate - product.baseline.defaultRate, 2),
    approvalRateDeltaVsBaseline: round(approvalRate - product.baseline.approvalRate, 1),
    riskBands,
  };
}

export function getAllModelGapsCount(): number {
  return Object.values(MODEL_GAPS).reduce((sum, list) => sum + list.length, 0);
}
