import React, { useEffect, useState } from 'react';
import { ContributionChart } from '../components/charts';
import { Applicant, Result, scoreApplicant } from '../src/lib/api';
import { evaluation, INPUT_NAMES } from '../src/lib/evaluation';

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

const field = 'mt-1.5 w-full rounded-lg bg-dark-900 border border-white/20 px-3 py-2.5 text-white focus:border-brand-400 aria-[invalid=true]:border-red-400';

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
  const stale = loading || !valid || error !== null;

  return (
    <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 sm:py-14">
      <h1 className="font-display font-bold text-white text-3xl sm:text-5xl">Score an applicant</h1>
      <p className="prose-text mt-4 text-lg max-w-2xl">Change anything below. The trained model scores it again and shows what moved the result.</p>

      <div className="flex flex-wrap gap-3 mt-7" role="group" aria-label="Example applicants">
        {Object.entries(SAMPLES).map(([name, sample]) => {
          const chosen = names.every((n) => form[n] === sample[n]);
          return (
            <button
              key={name} type="button" aria-pressed={chosen} onClick={() => setForm(sample)}
              className={`rounded-lg border px-4 py-2.5 ${chosen ? 'bg-white text-black border-white' : 'border-white/25 text-slate-200 hover:border-white'}`}
            >
              {name}
            </button>
          );
        })}
      </div>

      <div className="grid lg:grid-cols-[5fr_7fr] gap-8 lg:gap-12 mt-8 items-start">
        <form className="grid sm:grid-cols-2 gap-x-5 gap-y-5 order-2 lg:order-1" onSubmit={(event) => event.preventDefault()}>
          {NUMBERS.map(({ name, unit }) => {
            const problem = problemWith(name, form[name]);
            return (
              <div key={name}>
                <label htmlFor={name} className="text-slate-300">{INPUT_NAMES[name]}{unit && ` (${unit})`}</label>
                <input
                  id={name} name={name} inputMode="decimal" autoComplete="off" value={form[name]} onChange={change} className={field}
                  aria-invalid={problem !== null} aria-describedby={problem ? `${name}-problem` : undefined}
                />
                {problem && <p id={`${name}-problem`} className="text-red-300 mt-1.5">{problem}</p>}
              </div>
            );
          })}
          {CHOICES.map(({ name, options }) => (
            <div key={name}>
              <label htmlFor={name} className="text-slate-300">{INPUT_NAMES[name]}</label>
              <select id={name} name={name} value={form[name]} onChange={change} className={field}>
                {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          ))}
        </form>

        <section aria-label="Result" className="bg-dark-800 rounded-xl p-5 sm:p-8 order-1 lg:order-2 min-w-0">
          {error && (
            <div role="alert" className="mb-6 text-red-300">
              {error}{' '}
              <button type="button" className="underline underline-offset-4 text-white" onClick={() => setAttempt(attempt + 1)}>Try again</button>
            </div>
          )}
          {!result && !error && <p className="text-slate-300 py-20 text-center">Loading the model. The first score can take a minute if the server was asleep.</p>}
          {result && (
            <div className={`transition-opacity motion-reduce:transition-none ${stale ? 'opacity-50' : ''}`} aria-busy={loading}>
              <p aria-live="polite" className="flex flex-wrap items-baseline justify-between gap-x-6">
                <span className="text-2xl sm:text-3xl font-medium text-white">{ACTIONS[result.action]}</span>
                <span className="text-slate-300"><span className="text-4xl sm:text-5xl font-semibold text-white">{score.toFixed(0)}</span> risk out of 100</span>
              </p>

              <div className="relative mt-6 mb-9" aria-hidden="true">
                <div className="flex gap-0.5 h-3">
                  <div className="rounded-l bg-slate-600" style={{ width: `${approve_below * 100}%` }} />
                  <div className="bg-slate-500" style={{ width: `${(reject_from - approve_below) * 100}%` }} />
                  <div className="rounded-r bg-slate-400 flex-1" />
                </div>
                <div className="absolute -top-1.5 w-1.5 h-6 -ml-[3px] rounded bg-white outline outline-2 outline-dark-800 transition-[left] duration-300 motion-reduce:transition-none" style={{ left: `${score}%` }} />
                <span className="absolute top-5 left-0 text-slate-400">Approve</span>
                <span className="absolute top-5 -translate-x-1/2 text-slate-400" style={{ left: `${(approve_below + reject_from) * 50}%` }}>Review</span>
                <span className="absolute top-5 right-0 text-slate-400">Reject</span>
              </div>

              {explained ? (
                <>
                  <h2 className="text-xl font-medium text-white pt-4">What moved the score</h2>
                  <p className="prose-text mt-1 mb-5">
                    A typical loan starts at {start.toFixed(0)}. These add up to {score.toFixed(0)}.
                  </p>
                  <ContributionChart rows={rows} />
                </>
              ) : (
                <p className="text-slate-300">The trained model is not available, so a simple rule-based score is shown without a breakdown.</p>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
