// Set when the page is hosted apart from the API. Otherwise the API serves the page, so it calls its own origin
export const API_BASE_URL: string =
  import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '') ?? (import.meta.env.DEV ? 'http://localhost:8000' : '');

export interface Applicant {
  annual_income: number;
  monthly_debt: number;
  credit_score: number;
  loan_amount: number;
  loan_term_months: number;
  employment_length_years: number;
  home_ownership: string;
  purpose: string;
  number_of_open_accounts: number;
  delinquencies_2y: number;
  inquiries_6m: number;
}

export interface Factor {
  name: string;
  value: string | number;
  /** Signed movement of the score. Missing when the rule-based fallback answered. */
  change?: number;
}

export interface Result {
  score: number;
  action: 'APPROVE' | 'REVIEW' | 'REJECT';
  modelVersion: string;
  factors: Factor[];
}

export async function scoreApplicant(applicant: Applicant, signal: AbortSignal): Promise<Result> {
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}/api/v1/predict`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(applicant),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new Error('The model could not be reached. Check your connection and try again.');
  }
  const body = await response.json().catch(() => null);
  if (response.status === 429) throw new Error('That was a lot of scores at once. Try again in a minute.');
  if (response.status === 422) throw new Error('One of the values is outside the range the model accepts.');
  if (!response.ok || !body?.data) throw new Error('The model could not score this applicant. Try again in a moment.');

  const factors = Object.entries(body.data.key_factors ?? {}) as [string, { value: string | number; score_change?: number }][];
  return {
    score: body.data.risk_score,
    action: body.data.recommended_action,
    modelVersion: body.model_version,
    factors: factors.map(([name, factor]) => ({ name, value: factor.value, change: factor.score_change })),
  };
}
