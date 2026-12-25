"""Generate realistic 1,200-row e-commerce/SaaS sample dataset for MetricMind."""

from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd


SAMPLE_DATA_PATH = Path(__file__).resolve().parent / "data" / "sample_business_data.csv"

REGIONS = ["North America", "Europe", "APAC", "LATAM"]
REGION_WEIGHTS = [0.42, 0.28, 0.20, 0.10]

CHANNELS = ["Organic Search", "Paid Social", "Enterprise Sales", "Partner Referral", "Email"]
CHANNEL_WEIGHTS = [0.30, 0.24, 0.20, 0.14, 0.12]

PRODUCT_CATEGORIES = [
    "SaaS Core",
    "Enterprise Add-on",
    "Analytics Suite",
    "API Usage",
    "Support Tier",
]
CATEGORY_WEIGHTS = [0.36, 0.22, 0.18, 0.14, 0.10]


def generate_sample_dataset(output_path: Path | str = SAMPLE_DATA_PATH, seed: int = 42) -> Path:
    """Create a 1,200-row realistic e-commerce/SaaS dataset with intentional anomalies."""
    output_path = Path(output_path)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    rng = np.random.default_rng(seed)

    # 300 days x 4 segments/day = 1,200 rows
    n_days = 300
    rows_per_day = 4
    n_rows = n_days * rows_per_day
    start_date = pd.Timestamp("2026-02-01")
    dates = np.repeat(pd.date_range(start_date, periods=n_days, freq="D"), rows_per_day)

    regions = rng.choice(REGIONS, size=n_rows, p=REGION_WEIGHTS)
    channels = rng.choice(CHANNELS, size=n_rows, p=CHANNEL_WEIGHTS)
    categories = rng.choice(PRODUCT_CATEGORIES, size=n_rows, p=CATEGORY_WEIGHTS)

    day_index = np.repeat(np.arange(n_days), rows_per_day)

    # Upward growth trend + weekly seasonality
    trend = 1.0 + 0.0014 * day_index
    day_of_week = pd.Series(dates).dt.dayofweek.to_numpy()
    weekly_factor = np.where(day_of_week < 5, 1.06, 0.86)

    region_mult = np.select(
        [regions == "North America", regions == "Europe", regions == "APAC", regions == "LATAM"],
        [1.30, 1.05, 0.92, 0.72],
        default=1.0,
    )
    channel_mult = np.select(
        [
            channels == "Enterprise Sales",
            channels == "Organic Search",
            channels == "Partner Referral",
            channels == "Paid Social",
            channels == "Email",
        ],
        [1.45, 1.08, 1.02, 0.94, 0.85],
        default=1.0,
    )

    base_rev = rng.normal(4200, 520, size=n_rows).clip(1200, 9000)
    revenue = np.round(base_rev * trend * weekly_factor * region_mult * channel_mult, 2)

    # Refunds normally 3% - 6% of revenue
    refund_rate = rng.normal(0.042, 0.011, size=n_rows).clip(0.01, 0.10)
    refunds = np.round(revenue * refund_rate, 2)

    # CAC depends on channel
    channel_cac_base = np.select(
        [
            channels == "Enterprise Sales",
            channels == "Paid Social",
            channels == "Partner Referral",
            channels == "Organic Search",
            channels == "Email",
        ],
        [410.0, 225.0, 165.0, 95.0, 62.0],
        default=150.0,
    )
    cac = np.round((channel_cac_base + rng.normal(0, 22, size=n_rows)).clip(30, 750), 2)

    # Churn (%) normally 1.8% - 4.2%
    churn = np.round(rng.normal(2.65, 0.55, size=n_rows).clip(0.6, 5.5), 2)

    orders = np.maximum(1, np.round(revenue / rng.uniform(180, 290, size=n_rows)).astype(int))
    active_customers = np.maximum(5, np.round(orders * rng.uniform(2.4, 3.8, size=n_rows)).astype(int))

    df = pd.DataFrame(
        {
            "date": pd.to_datetime(dates).strftime("%Y-%m-%d"),
            "region": regions,
            "channel": channels,
            "product_category": categories,
            "revenue": revenue,
            "refunds": refunds,
            "cac": cac,
            "churn": churn,
            "orders": orders,
            "active_customers": active_customers,
        }
    )

    # Inject intentional realistic anomalies for Anomaly Detection & Root Cause Investigation
    # 1. Revenue surge (Enterprise Q3 close / promo) on day 95
    mask_surge_1 = df["date"] == (start_date + pd.Timedelta(days=95)).strftime("%Y-%m-%d")
    df.loc[mask_surge_1, "revenue"] = np.round(df.loc[mask_surge_1, "revenue"] * 2.45, 2)
    df.loc[mask_surge_1, "region"] = "North America"
    df.loc[mask_surge_1, "channel"] = "Enterprise Sales"

    # 2. Revenue drop (Payment gateway outage) on day 150
    mask_drop_1 = df["date"] == (start_date + pd.Timedelta(days=150)).strftime("%Y-%m-%d")
    df.loc[mask_drop_1, "revenue"] = np.round(df.loc[mask_drop_1, "revenue"] * 0.28, 2)
    df.loc[mask_drop_1, "region"] = "Europe"

    # 3. Refund spike (Billing duplicate charge bug) on day 195
    mask_refund_1 = df["date"] == (start_date + pd.Timedelta(days=195)).strftime("%Y-%m-%d")
    df.loc[mask_refund_1, "refunds"] = np.round(df.loc[mask_refund_1, "revenue"] * 0.42, 2)
    df.loc[mask_refund_1, "product_category"] = "API Usage"
    df.loc[mask_refund_1, "region"] = "Europe"

    # 4. Churn spike (Pricing tier migration backlash) on day 240
    mask_churn_1 = df["date"] == (start_date + pd.Timedelta(days=240)).strftime("%Y-%m-%d")
    df.loc[mask_churn_1, "churn"] = np.round(rng.uniform(7.8, 9.6, size=mask_churn_1.sum()), 2)
    df.loc[mask_churn_1, "product_category"] = "SaaS Core"
    df.loc[mask_churn_1, "channel"] = "Paid Social"

    # 5. Black Friday / Cyber Week revenue spike on day 275
    mask_surge_2 = df["date"] == (start_date + pd.Timedelta(days=275)).strftime("%Y-%m-%d")
    df.loc[mask_surge_2, "revenue"] = np.round(df.loc[mask_surge_2, "revenue"] * 2.20, 2)
    df.loc[mask_surge_2, "orders"] = (df.loc[mask_surge_2, "orders"] * 2.1).astype(int)

    df.to_csv(output_path, index=False)
    return output_path


if __name__ == "__main__":
    path = generate_sample_dataset()
    print(f"Generated {path}")
