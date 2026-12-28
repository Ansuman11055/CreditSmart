"""Turn Lending Club's loan file into the training sample.

Download accepted_2007_to_2018Q4.csv.gz from
https://www.kaggle.com/datasets/wordsforthewise/lending-club into data/raw/, then run:

    python scripts/prepare_original_data.py
"""

from pathlib import Path

import pandas as pd

RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
SOURCE = RAW / "accepted_2007_to_2018Q4.csv.gz"
COLUMNS = [
    "issue_d", "loan_status", "application_type", "loan_amnt", "term", "emp_length", "home_ownership", "purpose",
    "annual_inc", "dti", "fico_range_low", "fico_range_high", "open_acc", "delinq_2yrs", "inq_last_6mths",
]

# Every loan issued in these years had been repaid or written off when the file was made.
# Later years still have open loans, and leaving only those out would overstate defaults.
FIRST_YEAR, LAST_YEAR = 2010, 2013

HOME = {"RENT": "RENT", "OWN": "OWN", "MORTGAGE": "MORTGAGE"}
PURPOSE = {
    "debt_consolidation": "debt_consolidation", "credit_card": "debt_consolidation", "small_business": "business",
    **{p: p for p in ("home_improvement", "major_purchase", "medical", "car", "vacation", "wedding", "moving")},
}


def years_employed(text: pd.Series) -> pd.Series:
    """'10+ years' is 10, '< 1 year' is 0.5 and a missing answer is 0."""
    return text.str.extract(r"(\d+)")[0].astype(float).mask(text.str.startswith("<", na=False), 0.5).fillna(0)


def prepare(loans: pd.DataFrame) -> pd.DataFrame:
    """Finished loans from the chosen years, oldest first, with the inputs the model uses."""
    loans = loans.assign(issued=pd.to_datetime(loans["issue_d"], format="%b-%Y"))
    loans = loans[
        loans["issued"].dt.year.between(FIRST_YEAR, LAST_YEAR)
        & loans["loan_status"].isin(["Fully Paid", "Charged Off", "Default"])
        & (loans["application_type"] == "Individual")
        & (loans["annual_inc"] > 0)
        & loans["dti"].between(0, 100)
        & loans["fico_range_low"].notna()
    ]
    return pd.DataFrame({
        "issued": loans["issued"].dt.strftime("%Y-%m"),
        "loan_amount": loans["loan_amnt"],
        "annual_income": loans["annual_inc"],
        "home_ownership": loans["home_ownership"].map(HOME).fillna("OTHER"),
        "purpose": loans["purpose"].map(PURPOSE).fillna("other"),
        # The file gives each FICO score as a range of 4 or 5 points
        "credit_score": ((loans["fico_range_low"] + loans["fico_range_high"]) // 2).astype(int),
        "monthly_debt": (loans["dti"] / 100 * loans["annual_inc"] / 12).round(2),
        "employment_length_years": years_employed(loans["emp_length"]),
        "loan_term_months": loans["term"].str.extract(r"(\d+)")[0].astype(int),
        "number_of_open_accounts": loans["open_acc"].fillna(0).clip(0, 100).astype(int),
        "delinquencies_2y": loans["delinq_2yrs"].fillna(0).clip(0, 50).astype(int),
        "inquiries_6m": loans["inq_last_6mths"].fillna(0).clip(0, 20).astype(int),
        "default": (loans["loan_status"] != "Fully Paid").astype(int),
    }).sort_values("issued", kind="stable")


if __name__ == "__main__":
    loans = prepare(pd.read_csv(SOURCE, usecols=COLUMNS, low_memory=False))
    sample = loans.sample(50_000, random_state=42).sort_values("issued", kind="stable")
    sample.to_csv(RAW / "raw.csv", index=False)
    print(f"{len(loans):,} finished loans, {len(sample):,} sampled, {sample['default'].mean():.1%} defaulted")
