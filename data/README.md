# The data

`raw/raw.csv` holds 50,000 loans sampled from Lending Club's public loan file, sorted by issue date. 15.6% of them defaulted.

## Source

[All Lending Club loan data](https://www.kaggle.com/datasets/wordsforthewise/lending-club) on Kaggle (CC0, public domain). The file covers 2.26 million loans issued from 2007 to 2018.

## Which loans are used

- **Issued from 2010 to 2013.** All of these had been repaid or written off when the file was made. By contrast, only 67% of the 60-month loans issued in 2015 had finished. Using just the finished ones would overstate defaults, because loans that fail end early.
- **Individual applications** with an income above zero and a debt-to-income ratio from 0 to 100%.

That leaves 221,428 loans, from which 50,000 are drawn at random.

## Split

By issue date, so the model is always tested on loans newer than the ones it learned from:

| Part | Loans |
|---|---|
| Training | oldest 30,000 |
| Validation | next 10,000 |
| Test | newest 10,000 |

## Columns

| Column | From | Notes |
|---|---|---|
| `issued` | `issue_d` | Orders the split. Not a model input |
| `credit_score` | `fico_range_low`, `fico_range_high` | Real FICO score, middle of the range given |
| `monthly_debt` | `dti`, `annual_inc` | Debt-to-income ratio turned into dollars |
| `employment_length_years` | `emp_length` | "10+ years" is 10, "< 1 year" is 0.5, missing is 0 |
| `purpose` | `purpose` | Paying off credit cards counts as debt consolidation |
| `loan_amount`, `annual_income`, `loan_term_months`, `home_ownership`, `number_of_open_accounts`, `delinquencies_2y`, `inquiries_6m` | `loan_amnt`, `annual_inc`, `term`, `home_ownership`, `open_acc`, `delinq_2yrs`, `inq_last_6mths` | |
| `default` | `loan_status` | 1 if charged off or in default, 0 if fully paid |

Lending Club's own grade and interest rate are left out on purpose. They already contain its risk decision.

## Rebuild it

Download `accepted_2007_to_2018Q4.csv.gz` (393 MB) from the Kaggle page into `data/raw/`, then:

```bash
python scripts/prepare_original_data.py
python -m src.train
```
