import React, { useEffect, useState } from 'react';
import { Waterfall } from './charts';
import { DotField, place } from './DotField';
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
  APPROVE: ['Approve', 'text-mint'],
  REVIEW: ['Send to a person', 'text-amber'],
  REJECT: ['Reject', 'text-coral'],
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

const field = 'mt-1 w-full h-10 rounded-lg bg-night-raised border border-white/[0.12] px-3 text-text tabular-nums hover:border-white/30 transition-colors duration-150 aria-[invalid=true]:border-coral';

export const Scorer: React.FC = () => {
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
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-6">
        <div>
          <h2 className="heading">Score an applicant</h2>
          <p className="prose-text mt-4 max-w-[34rem]">Change anything. The trained model scores it again and shows what moved the result.</p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl bg-night-panel border border-white/[0.07] p-1" role="group" aria-label="Example applicants">
          {Object.entries(SAMPLES).map(([name, sample]) => {
            const chosen = names.every((n) => form[n] === sample[n]);
            return (
              <button
                key={name} type="button" aria-pressed={chosen} onClick={() => setForm(sample)}
                className={`rounded-lg h-10 px-3 sm:px-4 text-[15px] transition-colors duration-150 ${chosen ? 'bg-night-raised text-text' : 'hover:text-text'}`}
              >
                {name.split(' ')[0]}
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-3 mt-8">
        <form className="panel lg:col-span-4 xl:col-span-3 order-2 lg:order-1 grid grid-cols-2 gap-x-3 gap-y-4 content-start" onSubmit={(event) => event.preventDefault()}>
          <h3 className="panel-title col-span-2">Applicant</h3>
          {NUMBERS.map(({ name, unit }) => {
            const problem = problemWith(name, form[name]);
            return (
              <div key={name} className="flex flex-col justify-end text-sm">
                <label htmlFor={name} className="leading-tight">{INPUT_NAMES[name]}{unit && ', $'}</label>
                <input
                  id={name} name={name} inputMode="decimal" autoComplete="off" value={form[name]} onChange={change} className={field}
                  aria-invalid={problem !== null} aria-describedby={problem ? `${name}-problem` : undefined}
                />
                {problem && <p id={`${name}-problem`} className="text-coral mt-1">{problem}</p>}
              </div>
            );
          })}
          {CHOICES.map(({ name, options }) => (
            <div key={name} className={`text-sm ${name === 'purpose' ? 'col-span-2' : ''}`}>
              <label htmlFor={name} className="leading-tight">{INPUT_NAMES[name]}</label>
              <select id={name} name={name} value={form[name]} onChange={change} className={field}>
                {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
          ))}
        </form>

        <div className={`lg:col-span-8 xl:col-span-9 order-1 lg:order-2 grid xl:grid-cols-9 gap-3 min-w-0 ${result ? '' : 'min-h-[28rem]'}`}>
          {error && (
            <div role="alert" className="panel xl:col-span-9 text-coral">
              {error}{' '}
              <button type="button" className="underline underline-offset-4 text-text" onClick={() => setAttempt(attempt + 1)}>Try again</button>
            </div>
          )}
          {!result && !error && <p className="panel xl:col-span-9 grid place-items-center text-center">Loading the model. The first score can take a minute if the server was asleep.</p>}
          {result && (
            <>
              <section aria-label="Result" aria-busy={loading} className={`panel xl:col-span-4 flex flex-col transition-opacity duration-150 motion-reduce:transition-none ${stale ? 'opacity-50' : ''}`}>
                <h3 className="panel-title">Risk score</h3>
                <p aria-live="polite" className="mt-4">
                  <span className={`block text-8xl font-medium tracking-[-0.05em] tabular-nums leading-none ${ACTIONS[result.action][1]}`}>{score.toFixed(0)}</span>
                  <span className={`block mt-4 text-2xl font-medium ${ACTIONS[result.action][1]}`}>{ACTIONS[result.action][0]}</span>
                  <span className="block mt-1">{riskier < 0.5 ? 'Safer' : 'Riskier'} than {Math.floor(Math.max(riskier, 1 - riskier) * 100)}% of {evaluation.loans.test.toLocaleString()} test loans</span>
                </p>
                <div className="mt-auto pt-16">
                  <DotField cut={0} className="h-36 sm:h-44" label={`This applicant among ${evaluation.loans.test.toLocaleString()} test loans, placed by predicted risk`}>
                    <div className="absolute inset-y-0 left-0 w-full pointer-events-none transition-transform duration-300 motion-reduce:transition-none" style={{ transform: `translateX(${place(score)})` }}>
                      <div className="absolute inset-y-0 -left-px w-0.5 bg-text" />
                      <div className="absolute -top-7 left-0 h-7 flex items-center rounded-md bg-text text-night px-2 text-sm font-medium" style={{ transform: `translateX(-${place(score)})` }}>Applicant</div>
                    </div>
                  </DotField>
                  <div className="flex gap-1 mt-2 text-sm" aria-hidden="true">
                    <span className="border-t-2 border-mint pt-1.5" style={{ width: place(approve_below * 100) }}>Approve</span>
                    <span className="border-t-2 border-amber pt-1.5" style={{ width: `calc(${place(reject_from * 100)} - ${place(approve_below * 100)})` }}>Review</span>
                    <span className="border-t-2 border-coral pt-1.5 flex-1">Reject</span>
                  </div>
                </div>
              </section>
              <section aria-label="Explanation" className={`panel xl:col-span-5 transition-opacity duration-150 motion-reduce:transition-none ${stale ? 'opacity-50' : ''}`}>
                <h3 className="panel-title">What moved the score</h3>
                {explained
                  ? <Waterfall start={start} end={score} rows={rows} />
                  : <p className="mt-4">The trained model is not available, so a simple rule-based score is shown without a breakdown.</p>}
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
