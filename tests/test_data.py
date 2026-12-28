"""The training sample: finished loans only, real credit scores, oldest first."""

import pandas as pd

from scripts.prepare_original_data import RAW, prepare

LOAN = {
    "issue_d": "Mar-2012", "loan_status": "Fully Paid", "application_type": "Individual", "loan_amnt": 5000.0,
    "term": " 36 months", "emp_length": "10+ years", "home_ownership": "RENT", "purpose": "credit_card",
    "annual_inc": 60000.0, "dti": 12.0, "fico_range_low": 700.0, "fico_range_high": 704.0,
    "open_acc": 8.0, "delinq_2yrs": 0.0, "inq_last_6mths": 1.0,
}


def test_unfinished_and_out_of_range_loans_are_left_out():
    changes = [{}, {"loan_status": "Current"}, {"issue_d": "Jan-2015"}, {"annual_inc": 0.0}, {"dti": 999.0},
               {"issue_d": "Feb-2010", "loan_status": "Charged Off", "emp_length": "< 1 year"}]
    loans = prepare(pd.DataFrame([LOAN | change for change in changes]))
    assert loans["issued"].tolist() == ["2010-02", "2012-03"]
    assert loans["default"].tolist() == [1, 0]
    assert loans["employment_length_years"].tolist() == [0.5, 10]


def test_inputs_come_from_the_file():
    loan = prepare(pd.DataFrame([LOAN])).iloc[0]
    assert loan["credit_score"] == 702
    assert loan["monthly_debt"] == 600
    assert loan["purpose"] == "debt_consolidation"


def test_saved_sample_is_in_date_order():
    issued = pd.read_csv(RAW / "raw.csv", usecols=["issued"])["issued"]
    assert issued.is_monotonic_increasing
    assert len(issued) == 50_000
