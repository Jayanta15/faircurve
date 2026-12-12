import numpy as np
import pandas as pd
from sklearn.model_selection import train_test_split
from sklearn.metrics import roc_auc_score, roc_curve
import xgboost as xgb

# Seed = 42 means you get the same random numbers every time you run it
rng = np.random.default_rng(42)
n = 2000
# 0 to 1 score: how consistently they send monthly remittances
monthly_remittance_consistency = np.clip(rng.beta(3.2, 1.8, size=n), 0.0, 1.0)

# 0 to 48 months of on-time utility bills
utility_payment_streak_months = np.clip(
    np.round(rng.gamma(shape=2.6, scale=6.5, size=n)), 0, 48
).astype(int)

# Savings as a share of income (0% to 55%)
savings_to_income_ratio = np.clip(rng.beta(2.1, 7.5, size=n), 0.0, 0.55)

# 0 to 1 score: how regular their mobile top-ups are
mobile_topup_regularity = np.clip(rng.beta(3.5, 1.6, size=n), 0.0, 1.0)

# Annual income in AED (between 36,000 and 360,000)
annual_income_aed = np.round(
    np.clip(rng.lognormal(mean=11.45, sigma=0.45, size=n), 36000, 360000), -2
).astype(int)

# Requested Murabaha financing (usually 8% to 55% of annual income)
income_share = np.clip(rng.normal(loc=0.25, scale=0.11, size=n), 0.05, 0.58)
requested_murabaha_amount = np.round(
    np.clip(annual_income_aed * income_share, 2000, 180000), -2
).astype(int)

# Asset collateral (0 to 90% of requested financing; about 28% have zero collateral)
has_collateral = rng.random(size=n) < 0.72
collateral_ratio = np.where(has_collateral, rng.beta(2.2, 2.4, size=n), 0.0)
asset_collateral_value = np.round(
    np.clip(requested_murabaha_amount * collateral_ratio, 0, 150000), -2
).astype(int)

# True for ~91% of merchants, False for ~9%
merchant_halal_verified = rng.random(size=n) < 0.91
financing_to_income = requested_murabaha_amount / annual_income_aed
collateral_coverage = asset_collateral_value / requested_murabaha_amount

# Positive weights = higher repayment chance; negative weight = higher default risk
logit = (
    -0.55
    + 2.35 * (monthly_remittance_consistency - 0.5)
    + 0.065 * (utility_payment_streak_months - 12)
    + 4.40 * (savings_to_income_ratio - 0.14)
    + 1.35 * (mobile_topup_regularity - 0.5)
    - 4.60 * (financing_to_income - 0.25)
    + 1.75 * collateral_coverage
    + rng.normal(0.0, 0.55, size=n)  # real-world noise
)

repay_probability = 1 / (1 + np.exp(-logit))
repaid = (rng.random(size=n) < repay_probability).astype(int)
# If repaid == 1, they repaid 100% (1.0).
# If repaid == 0 (default), they partially repaid based on collateral + random recovery.
partial_recovery = np.clip(0.20 + 0.55 * collateral_coverage + rng.normal(0, 0.12, size=n), 0.05, 0.90)
fraction_repaid = np.where(repaid == 1, 1.0, np.round(partial_recovery, 2))

# Optional 3-class label: 2 = Fully Repaid, 1 = Partially Repaid (>= 40%), 0 = Severe Default (< 40%)
repayment_status = np.where(repaid == 1, 2, np.where(fraction_repaid >= 0.40, 1, 0))

# Put everything into a table (DataFrame)
df = pd.DataFrame({
  "fraction_repaid": fraction_repaid,
  "repayment_status": repayment_status,
  "monthly_remittance_consistency": np.round(monthly_remittance_consistency, 3),
    "utility_payment_streak_months": utility_payment_streak_months,
    "savings_to_income_ratio": np.round(savings_to_income_ratio, 3),
    "mobile_topup_regularity": np.round(mobile_topup_regularity, 3),
    "annual_income_aed": annual_income_aed,
    "requested_murabaha_amount": requested_murabaha_amount,
    "asset_collateral_value": asset_collateral_value,
    "merchant_halal_verified": merchant_halal_verified,
    "repaid": repaid,
})

print("Total rows:", len(df))
print(f"Repayment rate: {df['repaid'].mean() * 100:.1f}%")
print(f"Default rate:   {(1 - df['repaid'].mean()) * 100:.1f}%")
print("\nFirst 5 applicants:")
print(df.head())

print("\nRepayment status counts (2=Full, 1=Partial, 0=Severe Default):")
print(df["repayment_status"].value_counts().sort_index())
print(f"Average LGD on defaults: {(1 - df.loc[df['repaid'] == 0, 'fraction_repaid']).mean() * 100:.1f}%")

# --- STEP 2: Train Monotonic XGBoost Classifier ---

FEATURES = [
    "monthly_remittance_consistency",
    "utility_payment_streak_months",
    "savings_to_income_ratio",
    "mobile_topup_regularity",
    "annual_income_aed",
    "requested_murabaha_amount",
    "asset_collateral_value",
]

# Lock the economic direction of every feature
MONOTONE_CONSTRAINTS = (1, 1, 1, 1, 1, -1, 1)

X = df[FEATURES]
y = df["repaid"]

# Hold out 20% (400 applicants) for out-of-sample backtesting
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42, stratify=y
)

model = xgb.XGBClassifier(
    n_estimators=120,
    max_depth=4,
    learning_rate=0.06,
    subsample=0.85,
    colsample_bytree=0.85,
    monotone_constraints=MONOTONE_CONSTRAINTS,
    eval_metric="logloss",
    random_state=42,
)
model.fit(X_train, y_train)

# Predict repayment probabilities on the 400 unseen test applicants
y_prob = model.predict_proba(X_test)[:, 1]

auc = roc_auc_score(y_test, y_prob)
gini = 2 * auc - 1
fpr, tpr, _ = roc_curve(y_test, y_prob)
ks = (tpr - fpr).max()

print("\n--- Out-of-Sample Model Performance (400 Test Applicants) ---")
print(f"AUC-ROC:          {auc:.4f}")
print(f"Gini Coefficient: {gini:.4f}")
print(f"KS Statistic:     {ks:.4f}")

# Save the trained model so Step 3 can score live applicants
model.save_model("my-credit-engine/model.json")
print("Saved trained model to my-credit-engine/model.json")