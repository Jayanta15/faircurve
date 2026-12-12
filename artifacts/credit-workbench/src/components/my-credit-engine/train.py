import numpy as np
import pandas as pd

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