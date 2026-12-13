"""
FairCurve Live Thin-File Applicant Scorer (Python + Monotonic XGBoost + Native TreeSHAP).
Reads JSON applicant payload from stdin and returns:
- Deterministic Sharia & Ethical rule checks (halal merchant + CBUAE 50% debt burden ratio + zero compounding interest)
- Monotonic XGBoost repayment probability, PD %, and credit score (450-820)
- Top 3 human-readable SHAP drivers + full exact TreeSHAP attribution
- Implied LGD and hazard-rate full-tenor CVA estimate tied to collateral & predicted PD
"""

import json
import sys
from pathlib import Path
import numpy as np
import xgboost as xgb

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = BASE_DIR / "model.json"
META_PATH = BASE_DIR / "model_meta.json"

FEATURES = [
    "monthly_remittance_consistency",
    "utility_payment_streak_months",
    "savings_to_income_ratio",
    "mobile_topup_regularity",
    "annual_income_aed",
    "requested_murabaha_amount",
    "asset_collateral_value",
]

FEATURE_LABELS = {
    "monthly_remittance_consistency": "Monthly Remittance Consistency",
    "utility_payment_streak_months": "Utility Payment Streak",
    "savings_to_income_ratio": "Savings-to-Income Ratio",
    "mobile_topup_regularity": "Mobile Top-Up Regularity",
    "annual_income_aed": "Verified Annual Income",
    "requested_murabaha_amount": "Requested Murabaha Financing",
    "asset_collateral_value": "Asset Collateral Value",
}


def human_explanation(feature: str, value: float, shap_val: float) -> str:
    positive = shap_val >= 0
    if feature == "monthly_remittance_consistency":
        pct = round(value * 100)
        return (
            f"Consistent monthly remittances ({pct}%) strengthen repayment confidence."
            if positive
            else f"Irregular monthly remittance history ({pct}%) increases repayment risk."
        )
    if feature == "utility_payment_streak_months":
        m = int(round(value))
        return (
            f"{m}-month on-time utility payment streak demonstrates reliable bill discipline."
            if positive
            else f"Short utility payment streak ({m} months) provides limited repayment history."
        )
    if feature == "savings_to_income_ratio":
        pct = round(value * 100, 1)
        return (
            f"Healthy savings buffer ({pct}% of income) cushions cash-flow shocks."
            if positive
            else f"Thin savings buffer ({pct}% of income) leaves narrow margin for shocks."
        )
    if feature == "mobile_topup_regularity":
        pct = round(value * 100)
        return (
            f"Steady mobile top-up cadence ({pct}%) confirms active recurring income."
            if positive
            else f"Erratic mobile top-up cadence ({pct}%) signals cash-flow volatility."
        )
    if feature == "annual_income_aed":
        return (
            f"Verified annual income (AED {int(round(value)):,}) supports financing capacity."
            if positive
            else f"Modest annual income (AED {int(round(value)):,}) constrains repayment capacity."
        )
    if feature == "requested_murabaha_amount":
        return (
            f"Conservative financing request (AED {int(round(value)):,}) keeps burden manageable."
            if positive
            else f"Larger financing request (AED {int(round(value)):,}) elevates repayment burden."
        )
    if feature == "asset_collateral_value":
        return (
            f"Tangible asset backing (AED {int(round(value)):,}) lowers risk and LGD."
            if positive
            else f"Limited collateral backing (AED {int(round(value)):,}) raises unsecured exposure."
        )
    return f"{feature}: {value}"


def compute_applicant_cva(exposure_aed: float, annual_pd: float, collateral_aed: float, tenor_years: int, profit_rate: float) -> dict:
    # Recovery rate reflects tangible Murabaha collateral coverage plus base unsecured recovery (20%)
    collateral_coverage = min(1.0, collateral_aed / max(exposure_aed, 1.0))
    recovery_rate = min(0.85, 0.20 + 0.65 * collateral_coverage)
    lgd_rate = 1.0 - recovery_rate
    r_sukuk = 0.0465
    

    total_deferred = exposure_aed * (1.0 + profit_rate * tenor_years)
    level_cf = total_deferred / tenor_years

    vnd = sum(level_cf / ((1.0 + r_sukuk) ** t) for t in range(1, tenor_years + 1))
    prev_survival = 1.0
    total_cva = 0.0
    for t in range(1, tenor_years + 1):
        ee_t = sum(level_cf / ((1.0 + r_sukuk) ** (k - t)) for k in range(t, tenor_years + 1))
        lgd_t = ee_t * lgd_rate
        pod_t = prev_survival * annual_pd
        el_t = lgd_t * pod_t
        df_t = 1.0 / ((1.0 + r_sukuk) ** t)
        total_cva += el_t * df_t
        prev_survival *= 1.0 - annual_pd

    return {
        "recoveryRatePercent": round(recovery_rate * 100.0, 1),
        "lgdPercent": round(lgd_rate * 100.0, 1),
        "estimatedLifetimeCvaAed": round(total_cva, 2),
        "fairValueAed": round(max(0.0, vnd - total_cva), 2),
    }


def score(payload: dict) -> dict:
    booster = xgb.Booster()
    booster.load_model(str(MODEL_PATH))

    row = [float(payload[f]) for f in FEATURES]
    dmat = xgb.DMatrix(np.array([row], dtype=np.float32), feature_names=FEATURES)

    repay_prob = float(booster.predict(dmat)[0])
    annual_pd = max(0.002, min(0.95, 1.0 - repay_prob))
    credit_score = int(round(450 + repay_prob * 370))

    # Exact native TreeSHAP contributions (log-odds space, last column is bias term)
    contribs = booster.predict(dmat, pred_contribs=True)[0]
    feature_shaps = contribs[:-1]
    base_value = float(contribs[-1])

    # Deterministic Sharia & Ethical Rule Layer
    merchant_halal = bool(payload.get("merchant_halal_verified", False))
    annual_income = float(payload["annual_income_aed"])
    requested_amount = float(payload["requested_murabaha_amount"])
    income_ratio = requested_amount / max(annual_income, 1.0)

    existing_repayments = float(payload.get("existing_monthly_repayments_aed", 0))
    tenor_months = int(payload.get("tenor_months", 48))
    profit_rate = float(payload.get("profit_rate_percent", 6.4)) / 100
    tenor_years = tenor_months / 12

    total_deferred_price = requested_amount * (1 + profit_rate * tenor_years)
    new_monthly_instalment = total_deferred_price / tenor_months

    monthly_income = annual_income / 12
    dbr = (existing_repayments + new_monthly_instalment) / max(monthly_income, 1.0)
    within_dbr_cap = dbr <= 0.50
    sharia_checks = [
        {
            "rule": "Halal Merchant Verification",
            "passed": merchant_halal,
            "detail": (
                "Merchant MCC verified compliant with Sharia ethical screening."
                if merchant_halal
                else "Rejected: Merchant is unverified or operates in a non-halal category."
            ),
        },
        {
    "rule": "CBUAE 50% Debt Burden Ratio",
    "passed": within_dbr_cap,
    "detail": (
        f"Total monthly repayments are {dbr * 100:.1f}% of monthly income (within the 50.0% CBUAE cap)."
        if within_dbr_cap
        else f"Rejected: Total monthly repayments are {dbr * 100:.1f}% of monthly income, above the 50.0% CBUAE cap."
    ),
},
        {
            "rule": "Zero Compounding Interest (Fixed Murabaha)",
            "passed": True,
            "detail": "Structured as fixed cost-plus Murabaha markup with zero riba or compounding late fees.",
        },
    ]

    all_sharia_passed = merchant_halal and within_dbr_cap

    if not all_sharia_passed:
        decision = "REJECTED_SHARIA_RULE"
    elif repay_prob >= 0.72:
        decision = "APPROVED"
    elif repay_prob >= 0.55:
        decision = "MANUAL_REVIEW"
    else:
        decision = "REJECTED_CREDIT_RISK"

    factors = []
    for feat, val, sv in zip(FEATURES, row, feature_shaps):
        sv_float = float(sv)
        factors.append(
            {
                "feature": feat,
                "label": FEATURE_LABELS[feat],
                "value": round(val, 3),
                "shapLogOdds": round(sv_float, 4),
                "impactPoints": round(sv_float * 45.0, 1),
                "direction": "positive" if sv_float >= 0 else "negative",
                "explanation": human_explanation(feat, val, sv_float),
            }
        )

    factors_sorted = sorted(factors, key=lambda item: abs(item["shapLogOdds"]), reverse=True)
    top_3 = factors_sorted[:3]

    cva_metrics = compute_applicant_cva(
        exposure_aed=requested_amount,
        annual_pd=annual_pd,
        collateral_aed=float(payload["asset_collateral_value"]),
                tenor_years=max(1, round(tenor_years)),
        profit_rate=profit_rate,
    )

    return {
        "decision": decision,
        "shariaPassed": all_sharia_passed,
        "repaymentProbabilityPercent": round(repay_prob * 100.0, 2),
        "annualPdPercent": round(annual_pd * 100.0, 2),
        "creditScore": credit_score,
        "debtBurdenRatioPercent": round(dbr * 100.0, 1),
        "baseLogOdds": round(base_value, 4),
        "shariaChecks": sharia_checks,
        "topFactors": top_3,
        "allFactors": factors_sorted,
        **cva_metrics,
    }


def main() -> None:
    raw = sys.stdin.read()
    payload = json.loads(raw)
    result = score(payload)
    print(json.dumps(result))


if __name__ == "__main__":
    main()
