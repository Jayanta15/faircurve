# FairCurve | Credit Intelligence Workbench

A prototype of the first 60 days of a Credit Intelligence Lead at a Sharia-compliant neobank. It evaluates credit models across three product lines, baselines KPIs, plans an AI rollout and produces an executive report.

> **Prototype on synthetic data.** Portfolio sizes, borrower counts and baseline vs challenger results in the workbench are an illustrative scenario, not live bank data. The only trained model is the Python pipeline described below.

## What it covers

| 60-day goal | Where it lives |
|---|---|
| Evaluate models for 3 product lines on AUC-ROC, Gini, KS | Overview, Evaluation |
| Baseline default rate, approval rate, accuracy per product | Overview, Evaluation |
| Roadmap for AI scoring upgrades within ethical risk limits | Roadmap |
| Team training on model evaluation and deployment | Roadmap (training track) |
| Executive report with benchmarks, priorities and timeline | Report |

Product lines are Murabaha Personal Financing, Halal BNPL and SME Murabaha Working Capital.

## Trained model (python-ml)

- **Data.** 2,000 synthetic thin-file applicants with alternative data (remittance consistency, utility payment streak, savings ratio, mobile top-up regularity, income, financing amount, collateral)
- **Model.** XGBoost with monotonic constraints, so risk moves in a direction a credit committee can defend (more collateral never raises risk, a larger request never lowers it)
- **Explainability.** Per-applicant TreeSHAP contributions
- **Holdout results (400 profiles).** AUC-ROC 0.742, Gini 0.484, KS 0.370, Brier 0.163

Run it with `python python-ml/generate_and_train.py`, then score an applicant with `python python-ml/score_applicant.py`.

## Credit valuation

The Evaluation page prices each product with a hazard-rate CVA and PD term structure (expected exposure, survival probability, LGD, discounted expected loss, fair value and implied credit spread) on a fixed-markup Murabaha cash flow.

## Sharia and UAE guardrails

- Non-halal merchant categories are screened out before any score is produced
- A CBUAE 50% debt-burden ratio ceiling is applied as a hard rule
- No compounding late-payment charges in any product structure

## Stack

React, Vite and Tailwind front end. Express 5 API with an OpenAPI contract and generated clients. PostgreSQL with Drizzle. Python, pandas and XGBoost for the model.

## Running and deploying

- `pnpm install`, then `pnpm --filter @workspace/api-server run dev` (needs `DATABASE_URL`)
- The public deployment is read-only for saved scenarios and roadmap edits. Set `DEMO_READ_ONLY=false` to allow edits.

## Next steps

- Serve the Python model behind the workbench scorer so live scores come from the trained model
- Add portfolio monitoring (default trend, PSI drift alerts)
- Validate on real bureau and open-banking data
