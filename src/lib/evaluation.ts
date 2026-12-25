import data from '../../models/evaluation.json';

/** Written by training (src/evaluate.py), so the site always shows the current model. */
export const evaluation = data;

export const percent = (share: number, digits = 0) => `${(share * 100).toFixed(digits)}%`;

const { first, repaid, defaulted } = evaluation.score_counts;
const sum = (counts: number[]) => counts.reduce((a, b) => a + b, 0);
const allRepaid = sum(repaid);
const allDefaulted = sum(defaulted);

/** What happens to the test loans when everything scoring `cut` or more is turned away. */
export function atCutOff(cut: number) {
  const from = Math.max(0, Math.round(cut * 10) - first);
  const caught = sum(defaulted.slice(from));
  const wronged = sum(repaid.slice(from));
  return {
    caught, wronged, allDefaulted, allRepaid,
    caughtShare: caught / allDefaulted,
    wrongedShare: wronged / allRepaid,
  };
}

/** Share of test loans that score lower than this one. */
export const riskierThan = (score: number) => {
  const { caught, wronged } = atCutOff(score);
  return 1 - (caught + wronged) / (allDefaulted + allRepaid);
};

export const MODEL_NAMES: Record<string, string> = {
  logistic_regression: 'Logistic regression',
  gradient_boosting: 'Gradient boosting',
  random_forest: 'Random forest',
};

export const INPUT_NAMES: Record<string, string> = {
  annual_income: 'Annual income',
  monthly_debt: 'Monthly debt',
  credit_score: 'Credit score',
  loan_amount: 'Loan amount',
  loan_term_months: 'Loan term',
  employment_length_years: 'Years in job',
  home_ownership: 'Home ownership',
  purpose: 'Loan purpose',
  number_of_open_accounts: 'Open accounts',
  delinquencies_2y: 'Late payments, last 2 years',
  inquiries_6m: 'Credit checks, last 6 months',
  debt_to_income_ratio: 'Debt-to-income ratio',
};
