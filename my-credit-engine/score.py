import numpy as np
import xgboost as xgb

FEATURES = [
    "monthly_remittance_consistency",
    "utility_payment_streak_months",
    "savings_to_income_ratio",
    "mobile_topup_regularity",
    "annual_income_aed",
    "requested_murabaha_amount",
    "asset_collateral_value",
]

LABELS = {
    "monthly_remittance_consistency": "Monthly Remittance Consistency",
    "utility_payment_streak_months": "Utility Payment Streak (months)",
    "savings_to_income_ratio": "Savings-to-Income Ratio",
    "mobile_topup_regularity": "Mobile Top-Up Regularity",
    "annual_income_aed": "Annual Income (AED)",
    "requested_murabaha_amount": "Requested Murabaha Financing (AED)",
    "asset_collateral_value": "Asset Collateral Value (AED)",
}

# Load the monotonic XGBoost model you trained in Step 2
booster = xgb.Booster()
booster.load_model("my-credit-engine/model.json")


def score_applicant(profile: dict) -> None:
    # 1. Deterministic Sharia & Ethical Rule Layer
    halal_ok = profile["merchant_halal_verified"] is True
    income_ratio = profile["requested_murabaha_amount"] / profile["annual_income_aed"]
    income_cap_ok = income_ratio <= 0.40

    # 2. Monotonic XGBoost Prediction
    row = [float(profile[f]) for f in FEATURES]
    dmat = xgb.DMatrix(np.array([row], dtype=np.float32), feature_names=FEATURES)

    repay_prob = float(booster.predict(dmat)[0])
    annual_pd = 1.0 - repay_prob
    credit_score = int(round(450 + repay_prob * 370))

    # 3. Exact TreeSHAP Feature Contributions (last element is the baseline bias)
    shap_values = booster.predict(dmat, pred_contribs=True)[0][:-1]

    # Sort features by strongest impact (positive or negative) and keep top 3
    ranked = sorted(
        zip(FEATURES, row, shap_values),
        key=lambda item: abs(item[2]),
        reverse=True,
    )
    top_3 = ranked[:3]

    # 4. CFA Level II 2-Year CVA Estimate (using collateral-adjusted LGD)
    collateral_cov = min(1.0, profile["asset_collateral_value"] / profile["requested_murabaha_amount"])
    recovery_rate = min(0.85, 0.20 + 0.65 * collateral_cov)
    lgd = 1.0 - recovery_rate
    r_sukuk = 0.0465
    # Simplified 2-year amortizing PV of Expected Loss
    el_y1 = profile["requested_murabaha_amount"] * lgd * annual_pd / (1 + r_sukuk)
    el_y2 = (profile["requested_murabaha_amount"] * 0.52) * lgd * ((1 - annual_pd) * annual_pd) / ((1 + r_sukuk) ** 2)
    cva_aed = el_y1 + el_y2

    # Final Decision
    if not halal_ok or not income_cap_ok:
        decision = "REJECTED (SHARIA / ETHICAL RULE)"
    elif repay_prob >= 0.72:
        decision = "APPROVED"
    elif repay_prob >= 0.55:
        decision = "MANUAL REVIEW"
    else:
        decision = "REJECTED (CREDIT RISK)"

    # Print clean underwriting readout
    print("\n" + "=" * 56)
    print(f"Applicant: {profile['name']}")
    print(f"Decision:  {decision}")
    print(f"Score:     {credit_score} | Repay Prob: {repay_prob*100:.1f}% | Annual PD: {annual_pd*100:.1f}%")
    print(f"LGD:       {lgd*100:.1f}% | Est. 2Y CVA: AED {cva_aed:,.0f}")
    print(f"Sharia Rules -> Halal Merchant: {'PASS' if halal_ok else 'FAIL'} | "
          f"Financing/Income: {income_ratio*100:.1f}% ({'PASS' if income_cap_ok else 'FAIL > 40%'})")
    print("Top 3 SHAP Drivers:")
    for feat, val, sv in top_3:
        direction = "helped (+)" if sv >= 0 else "hurt (-)"
        print(f"  - {LABELS[feat]} = {val} -> {direction} {sv:+.3f} log-odds")


# --- Test 3 Realistic Applicants ---
if __name__ == "__main__":
    applicants = [
        {
            "name": "Amina (Strong Thin-File Expat)",
            "monthly_remittance_consistency": 0.88,
            "utility_payment_streak_months": 28,
            "savings_to_income_ratio": 0.20,
            "mobile_topup_regularity": 0.92,
            "annual_income_aed": 120000,
            "requested_murabaha_amount": 30000,
            "asset_collateral_value": 18000,
            "merchant_halal_verified": True,
        },
        {
            "name": "Tariq (Fails 40% Income Cap)",
            "monthly_remittance_consistency": 0.90,
            "utility_payment_streak_months": 24,
            "savings_to_income_ratio": 0.22,
            "mobile_topup_regularity": 0.85,
            "annual_income_aed": 80000,
            "requested_murabaha_amount": 45000,  # 56.3% of income -> rejected!
            "asset_collateral_value": 20000,
            "merchant_halal_verified": True,
        },
        {
            "name": "Samir (Thin Buffer & High Risk)",
            "monthly_remittance_consistency": 0.25,
            "utility_payment_streak_months": 4,
            "savings_to_income_ratio": 0.04,
            "mobile_topup_regularity": 0.35,
            "annual_income_aed": 75000,
            "requested_murabaha_amount": 25000,
            "asset_collateral_value": 0,
            "merchant_halal_verified": True,
        },
    ]

    for person in applicants:
        score_applicant(person)
        