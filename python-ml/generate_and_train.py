"""
FairCurve Python ML Pipeline:
Generates 2,000 synthetic thin-file underbanked borrower profiles using pandas & numpy,
trains a monotonic XGBoost classifier predicting repayment probability,
and exports the model + validation metrics (AUC-ROC, Gini, KS, Brier) + dataset CSV.
"""

import json
from pathlib import Path
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score, brier_score_loss, roc_auc_score, roc_curve
from sklearn.model_selection import train_test_split
import xgboost as xgb

OUT_DIR = Path(__file__).resolve().parent

FEATURES = [
    "monthly_remittance_consistency",
    "utility_payment_streak_months",
    "savings_to_income_ratio",
    "mobile_topup_regularity",
    "annual_income_aed",
    "requested_murabaha_amount",
    "asset_collateral_value",
]

# Monotonic constraints for repayment probability (y = 1 means repaid):
# +1: higher feature value can only increase or maintain repayment probability
# -1: higher feature value can only decrease or maintain repayment probability
MONOTONE_CONSTRAINTS = (1, 1, 1, 1, 1, -1, 1)


def generate_synthetic_profiles(n: int = 2000, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)

    monthly_remittance_consistency = np.clip(rng.beta(3.2, 1.8, size=n), 0.0, 1.0)
    utility_payment_streak_months = np.clip(
        np.round(rng.gamma(shape=2.6, scale=6.5, size=n)), 0, 48
    ).astype(int)
    savings_to_income_ratio = np.clip(rng.beta(2.1, 7.5, size=n), 0.0, 0.55)
    mobile_topup_regularity = np.clip(rng.beta(3.5, 1.6, size=n), 0.0, 1.0)

    annual_income_aed = np.round(
        np.clip(rng.lognormal(mean=11.45, sigma=0.45, size=n), 36000, 360000), -2
    )
    # Financing request typically 8% to 52% of annual income
    income_multiple = np.clip(rng.normal(loc=0.25, scale=0.11, size=n), 0.05, 0.58)
    requested_murabaha_amount = np.round(
        np.clip(annual_income_aed * income_multiple, 2000, 180000), -2
    )

    # Asset collateral covers 0% to 90% of requested financing
    has_collateral = rng.random(size=n) < 0.72
    collateral_ratio = np.where(has_collateral, rng.beta(2.2, 2.4, size=n), 0.0)
    asset_collateral_value = np.round(
        np.clip(requested_murabaha_amount * collateral_ratio, 0, 150000), -2
    )

    merchant_halal_verified = rng.random(size=n) < 0.91

    # Calibrated latent log-odds for repayment (y = 1 repaid, y = 0 default)
    financing_to_income = requested_murabaha_amount / np.maximum(annual_income_aed, 1.0)
    collateral_coverage = asset_collateral_value / np.maximum(requested_murabaha_amount, 1.0)

    logit = (
        -0.55
        + 2.35 * (monthly_remittance_consistency - 0.5)
        + 0.065 * (utility_payment_streak_months - 12.0)
        + 4.4 * (savings_to_income_ratio - 0.14)
        + 1.35 * (mobile_topup_regularity - 0.5)
        - 4.6 * (financing_to_income - 0.25)
        + 1.75 * collateral_coverage
        + 0.000004 * (annual_income_aed - 95000)
        + rng.normal(0.0, 0.55, size=n)
    )

    true_repay_prob = 1.0 / (1.0 + np.exp(-logit))
    repaid = (rng.random(size=n) < true_repay_prob).astype(int)

    df = pd.DataFrame(
        {
            "monthly_remittance_consistency": np.round(monthly_remittance_consistency, 3),
            "utility_payment_streak_months": utility_payment_streak_months,
            "savings_to_income_ratio": np.round(savings_to_income_ratio, 3),
            "mobile_topup_regularity": np.round(mobile_topup_regularity, 3),
            "annual_income_aed": annual_income_aed.astype(int),
            "requested_murabaha_amount": requested_murabaha_amount.astype(int),
            "asset_collateral_value": asset_collateral_value.astype(int),
            "merchant_halal_verified": merchant_halal_verified,
            "repaid": repaid,
        }
    )
    return df


def train_and_export() -> None:
    df = generate_synthetic_profiles(n=2000, seed=42)
    csv_path = OUT_DIR / "synthetic_thin_file_2000.csv"
    df.to_csv(csv_path, index=False)

    X = df[FEATURES]
    y = df["repaid"]

    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )

    model = xgb.XGBClassifier(
        n_estimators=120,
        max_depth=4,
        learning_rate=0.06,
        subsample=0.85,
        colsample_bytree=0.85,
        min_child_weight=12,
        reg_lambda=2.0,
        monotone_constraints=MONOTONE_CONSTRAINTS,
        objective="binary:logistic",
        eval_metric="logloss",
        random_state=42,
        n_jobs=1,
    )
    model.fit(X_train, y_train)

    y_prob = model.predict_proba(X_test)[:, 1]
    y_pred = (y_prob >= 0.5).astype(int)

    auc = float(roc_auc_score(y_test, y_prob))
    gini = float(2.0 * auc - 1.0)
    fpr, tpr, _ = roc_curve(y_test, y_prob)
    ks = float(np.max(np.abs(tpr - fpr)))
    brier = float(brier_score_loss(y_test, y_prob))
    acc = float(accuracy_score(y_test, y_pred))

    model_path = OUT_DIR / "model.json"
    model.save_model(str(model_path))

    meta = {
        "modelName": "FairCurve Monotonic XGBoost v1.0 (Python)",
        "datasetSize": int(len(df)),
        "trainSize": int(len(X_train)),
        "testSize": int(len(X_test)),
        "repaymentRatePercent": round(float(y.mean() * 100.0), 2),
        "defaultRatePercent": round(float((1.0 - y.mean()) * 100.0), 2),
        "aucRoc": round(auc, 4),
        "giniCoefficient": round(gini, 4),
        "ksStatistic": round(ks, 4),
        "brierScore": round(brier, 4),
        "accuracyPercent": round(acc * 100.0, 2),
        "features": FEATURES,
        "monotoneConstraints": {
            feat: int(c) for feat, c in zip(FEATURES, MONOTONE_CONSTRAINTS)
        },
        "explainabilityEngine": "XGBoost Native Exact TreeSHAP (pred_contribs)",
    }

    meta_path = OUT_DIR / "model_meta.json"
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")
    print(json.dumps(meta, indent=2))


if __name__ == "__main__":
    train_and_export()
