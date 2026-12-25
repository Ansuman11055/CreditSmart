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

const loans = repaid.map((count, i) => count + defaulted[i]);

/** Loans and defaults among the `rank` safest test loans. */
function safest(rank: number) {
  let seen = 0;
  let bad = 0;
  for (let i = 0; i < loans.length; i += 1) {
    if (seen + loans[i] >= rank) return { bad: bad + (defaulted[i] * (rank - seen)) / loans[i], score: (first + i) / 10 };
    seen += loans[i];
    bad += defaulted[i];
  }
  return { bad, score: (first + loans.length) / 10 };
}

export const WINDOW = evaluation.loans.test / 10;

/** Default rate among the 1,000 test loans nearest each rank, safest loan first. */
export const riskCurve = Array.from({ length: 181 }, (_, i) => {
  const rank = WINDOW / 2 + (i / 180) * (evaluation.loans.test - WINDOW);
  return {
    rank: Math.round(rank),
    score: safest(rank).score,
    rate: (safest(rank + WINDOW / 2).bad - safest(rank - WINDOW / 2).bad) / WINDOW,
  };
});

// Loans with tied scores can fall on either side of a group's edge, so the ends use the published rates
riskCurve[0].rate = evaluation.default_rate_by_tenth[0];
riskCurve[riskCurve.length - 1].rate = evaluation.default_rate_by_tenth[9];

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
