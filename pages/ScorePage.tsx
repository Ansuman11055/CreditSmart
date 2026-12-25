import React, { useEffect, useState } from 'react';
import { ContributionChart } from '../components/charts';
import { DotField, place } from '../components/DotField';
import { Applicant, Result, scoreApplicant } from '../src/lib/api';
import { evaluation, INPUT_NAMES, riskierThan } from '../src/lib/evaluation';

type Form = Record<keyof Applicant, string>;

const SAMPLES: Record<string, Form> = {
  'Safer applicant': {
    annual_income: '140000', monthly_debt: '700', credit_score: '790', loan_amount: '8000', loan_term_months: '36',
    employment_length_years: '10', home_ownership: 'MORTGAGE', purpose: 'car', number_of_open_accounts: '9', delinquencies_2y: '0', inquiries_6m: '0',
  },
  'Unclear case': {
    annual_income: '78000', monthly_debt: '1100', credit_score: '710', loan_amount: '14000', loan_term_months: '36',
    employment_length_years: '6', home_ownership: 'MORTGAGE', purpose: 'debt_consolidation', number_of_open_accounts: '10', delinquencies_2y: '0', inquiries_6m: '1',
  },
  'Riskier applicant': {
    annual_income: '38000', monthly_debt: '1050', credit_score: '640', loan_amount: '22000', loan_term_months: '60',
    employment_length_years: '1', home_ownership: 'RENT', purpose: 'debt_consolidation', number_of_open_accounts: '14', delinquencies_2y: '1', inquiries_6m: '3',
  },
};

// Same limits as the API (app/schemas/request.py)
const NUMBERS: { name: keyof Applicant; min: number; max: number; step?: string; unit?: string }[] = [
  { name: 'loan_amount', min: 1, max: 1_000_000, unit: 'USD' },
  { name: 'annual_income', min: 1, max: 10_000_000, unit: 'USD' },
  { name: 'monthly_debt', min: 0, max: 100_000, unit: 'USD' },
  { name: 'credit_score', min: 300, max: 850 },
  { name: 'employment_length_years', min: 0, max: 50, step: 'any' },
  { name: 'number_of_open_accounts', min: 0, max: 100 },
  { name: 'delinquencies_2y', min: 0, max: 50 },
  { name: 'inquiries_6m', min: 0, max: 20 },
];

const CHOICES: { name: keyof Applicant; options: [string, string][] }[] = [
  { name: 'loan_term_months', options: [['36', '36 months'], ['60', '60 months']] },
  { name: 'home_ownership', options: [['RENT', 'Rents'], ['MORTGAGE', 'Has a mortgage'], ['OWN', 'Owns outright'], ['OTHER', 'Other']] },
  {
    name: 'purpose',
    options: [
      ['debt_consolidation', 'Combine debts'], ['home_improvement', 'Home improvement'], ['major_purchase', 'Major purchase'], ['medical', 'Medical'],
      ['business', 'Business'], ['car', 'Car'], ['vacation', 'Holiday'], ['wedding', 'Wedding'], ['moving', 'Moving home'], ['other', 'Other'],
    ],
  },
];

const ACTIONS = {
  APPROVE: 'Approve',
  REVIEW: 'Send to a person',
  REJECT: 'Reject',
};

const problemWith = (name: keyof Applicant, text: string): string | null => {
  const rule = NUMBERS.find((n) => n.name === name);
  if (!rule) return null;
  const value = Number(text);
  if (text.trim() === '' || !Number.isFinite(value) || value < rule.min || value > rule.max) {
    return `Enter a number from ${rule.min.toLocaleString()} to ${rule.max.toLocaleString()}.`;
  }
  return rule.step || rule.unit || Number.isInteger(value) ? null : 'Enter a whole number.';
};

const describe = (name: string, value: string | number): string => {
  const choice = CHOICES.find((c) => c.name === name)?.options.find(([v]) => v === String(value));
  if (choice) return choice[1];
  if (NUMBERS.find((n) => n.name === name)?.unit) return `$${Number(value).toLocaleString()}`;
  return name === 'debt_to_income_ratio' ? `${Number(value).toFixed(0)}%` : String(value);
};

const field = 'mt-1 w-full h-11 rounded-lg bg-paper-raised border border-ink/25 px-3 text-ink tabular-nums hover:border-ink/50 transition-colors duration-150 aria-[invalid=true]:border-debt';

export const ScorePage: React.FC = () => {
  const [form, setForm] = useState<Form>(SAMPLES['Riskier applicant']);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

  const names = Object.keys(form) as (keyof Applicant)[];
  const valid = names.every((name) => !problemWith(name, form[name]));

  useEffect(() => {
    if (!valid) {
      setLoading(false);
      return;
    }
    const request = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      const applicant = Object.fromEntries(
        names.map((name) => [name, name === 'home_ownership' || name === 'purpose' ? form[name] : Number(form[name])]),
      ) as unknown as Applicant;
      try {
        const next = await scoreApplicant(applicant, request.signal);
        if (request.signal.aborted) return;
        setResult(next);
        setError(null);
      } catch (problem) {
        if (request.signal.aborted) return;
        setError(problem instanceof Error ? problem.message : 'Something went wrong. Try again.');
      }
      setLoading(false);
    }, 350);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [form, attempt]);

  const change = (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm({ ...form, [event.target.name]: event.target.value });

  const score = result ? result.score * 100 : 0;
  const explained = result?.factors.every((f) => f.change !== undefined) && result.factors.length > 0;
  const rows = explained
    ? result!.factors.map((f) => ({ name: f.name, label: describe(f.name, f.value), points: f.change! * 100 }))
    : [];
  const start = score - rows.reduce((sum, r) => sum + r.points, 0);
  const { approve_below, reject_from } = evaluation.cut_offs;
  const riskier = riskierThan(score);
  const stale = loading || !valid || error !== null;

  return (
    <div className="page pt-8 sm:pt-12 pb-20 sm:pb-28">
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-8">
        <div>
          <h1 className="display text-[2.5rem] sm:text-6xl">Score an applicant</h1>
          <p className="prose-text mt-4 max-w-[32rem]">Change anything below. The trained model scores it again and shows what moved the result.</p>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Example applicants">
          {Object.entries(SAMPLES).map(([name, sample]) => {
            const chosen = names.every((n) => form[n] === sample[n]);
            return (
              <button
                key={name} type="button" aria-pressed={chosen} onClick={() => setForm(sample)}
                className={`rounded-lg h-11 px-4 transition-colors duration-150 ${chosen ? 'bg-ink text-paper' : 'bg-paper-deep text-ink hover:bg-[#cfd6ca]'}`}
              >
                {name}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-10 lg:gap-16 mt-10 sm:mt-12 items-start">
        <form className="lg:col-span-4 grid grid-cols-2 gap-x-4 gap-y-5 items-end order-2 lg:order-1" onSubmit={(event) => event.preventDefault()}>
          {NUMBERS.map(({ name, unit }) => {
            const problem = problemWith(name, form[name]);
            return (
              <div key={name} className="self-start h-full flex flex-col justify-end">
                <label htmlFor={name}>{INPUT_NAMES[name]}{unit && ` (${unit})`}</label>
                <input
                  id={name} name={name} inputMode="decimal" autoComplete="off" value={form[name]} onChange={change} className={field}
                  aria-invalid={problem !== null} aria-describedby={problem ? `${name}-problem` : undefined}
                />
                {problem && <p id={`${name}-problem`} className="text-debt mt-1">{problem}</p>}
              </div>
            );
          })}
          {CHOICES.map(({ name, options }) => (
            <div key={name} className={name === 'purpose' ? 'col-span-2' : ''}>
              <label htmlFor={name}>{INPUT_NAMES[name]}</label>
              <select id={name} name={name} value={form[name]} onChange={change} className={field}>
                {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          ))}
        </form>

        <section aria-label="Result" className="lg:col-span-8 bg-paper-raised rounded-2xl p-5 sm:p-10 order-1 lg:order-2 min-w-0">
          {error && (
            <div role="alert" className="mb-6 text-debt">
              {error}{' '}
              <button type="button" className="text-link" onClick={() => setAttempt(attempt + 1)}>Try again</button>
            </div>
          )}
          {!result && !error && <p className="py-20 text-center">Loading the model. The first score can take a minute if the server was asleep.</p>}
          {result && (
            <div className={`transition-opacity duration-150 motion-reduce:transition-none ${stale ? 'opacity-50' : ''}`} aria-busy={loading}>
              <p aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
                <span className="heading">{ACTIONS[result.action]}</span>
                <span className="text-lg"><span className="text-ink font-medium tabular-nums">{score.toFixed(0)} out of 100</span>, {riskier < 0.5 ? 'safer' : 'riskier'} than {Math.floor(Math.max(riskier, 1 - riskier) * 100)}% of test loans</span>
              </p>

              <div className="mt-14">
                <DotField cut={reject_from * 100} className="h-40 sm:h-52" label={`This applicant among ${evaluation.loans.test.toLocaleString()} test loans, placed by predicted risk`}>
                  <div className="absolute inset-y-0 left-0 w-full pointer-events-none transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `translateX(${place(score)})` }}>
                    <div className="absolute inset-y-0 -left-px w-0.5 bg-ink" />
                    <div className="absolute -top-8 left-0 h-8 flex items-center rounded-lg bg-ink text-paper px-2.5 text-sm font-medium whitespace-nowrap" style={{ transform: `translateX(-${place(score)})` }}>Applicant</div>
                  </div>
                </DotField>
                <div className="flex gap-1 mt-2 text-ink text-sm sm:text-base" aria-hidden="true">
                  <span className="border-t-4 border-ink/20 pt-2" style={{ width: place(approve_below * 100) }}>Approve</span>
                  <span className="border-t-4 border-ink/40 pt-2" style={{ width: `calc(${place(reject_from * 100)} - ${place(approve_below * 100)})` }}>Review</span>
                  <span className="border-t-4 border-ink pt-2 flex-1">Reject</span>
                </div>
              </div>

              {explained ? (
                <>
                  <div className="mt-12 mb-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-1">
                    <h2 className="text-2xl font-medium text-ink">What moved the score</h2>
                    <p>
                      A typical loan starts at {start.toFixed(0)}. Inputs <span className="text-debt font-medium">raise</span> or <span className="text-safe font-medium">lower</span> it to {score.toFixed(0)}.
                    </p>
                  </div>
                  <ContributionChart rows={rows} />
                </>
              ) : (
                <p className="mt-10">The trained model is not available, so a simple rule-based score is shown without a breakdown.</p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
