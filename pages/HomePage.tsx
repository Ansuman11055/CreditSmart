import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DotField, HIGH, LOW, place } from '../components/DotField';
import { REPO } from '../components/Layout';
import { CandidatesChart, InfluenceList, RocChart, TenthsChart } from '../components/charts';
import { atCutOff, evaluation as e, INPUT_NAMES, percent } from '../src/lib/evaluation';

const tenths = e.default_rate_by_tenth;
const times = Math.round(tenths[9] / tenths[0]);
const total = e.loans.train + e.loans.validation + e.loans.test;
const topInputs = Object.keys(e.influence).slice(0, 3).map((name) => INPUT_NAMES[name].toLowerCase());
const REJECT = e.cut_offs.reject_from * 100;

const steps = [
  ['Prepare', 'Cleans the loans and splits them before fitting anything, so no test data leaks into training.', 'src/preprocess.py'],
  ['Train', 'Fits the model with balanced class weights, because few loans default.', 'src/train.py'],
  ['Measure', 'Compares candidates, adds 95% ranges and writes the numbers on this page.', 'src/evaluate.py'],
  ['Explain', 'Uses SHAP to split each score into the effect of every input.', 'app/ml/ml_inference.py'],
  ['Decide', 'Applies one set of cut-offs in every endpoint.', 'app/core/policy.py'],
  ['Test', 'Runs the test suite on every change, on two versions of Python.', '.github/workflows/tests.yml'],
];

const cutText = (cut: number) => {
  const { caughtShare, wrongedShare } = atCutOff(cut);
  return `Cut-off ${cut}: catches ${percent(caughtShare)} of defaults and turns away ${percent(wrongedShare)} of good loans`;
};

const Range: React.FC<{ cut: number; onChange: (cut: number) => void; className?: string }> = ({ cut, onChange, className }) => (
  <input
    type="range" min={LOW} max={HIGH} step={0.5} value={cut} className={className}
    aria-label="Cut-off score" aria-valuetext={cutText(cut)} onChange={(event) => onChange(Number(event.target.value))}
  />
);

export const HomePage: React.FC = () => {
  const [cut, setCut] = useState(REJECT);
  const sweep = useRef(0);
  const { caught, wronged, allDefaulted, allRepaid, caughtShare, wrongedShare } = atCutOff(cut);

  // On arrival the line sweeps in from the riskiest end, which shows what it does. Any input stops it.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const begin = performance.now();
    const frame = (now: number) => {
      const done = Math.min((now - begin) / 1400, 1);
      setCut(Math.round((HIGH + (REJECT - HIGH) * (1 - (1 - done) ** 4)) * 2) / 2);
      if (done < 1) sweep.current = requestAnimationFrame(frame);
    };
    sweep.current = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(sweep.current);
  }, []);

  const move = (next: number) => {
    cancelAnimationFrame(sweep.current);
    setCut(next);
  };

  return (
    <>
      <section className="page relative pt-8 sm:pt-12 pb-10 lg:flex lg:flex-col lg:min-h-[max(720px,calc(100svh-72px))]">
        <div className="lg:flex lg:justify-between lg:gap-16">
          <div className="max-w-[36rem]">
            <h1 className="display text-[2.75rem] sm:text-6xl lg:text-[4.25rem]">Predicting which loans will default</h1>
            <p className="prose-text mt-6 max-w-[27rem]">
              A machine learning project by Ansuman Panda. Each dot is one of {e.loans.test.toLocaleString()} real loans the model had never seen.
            </p>
            <div className="relative z-[2] flex flex-wrap items-center gap-x-6 gap-y-4 mt-8">
              <Link to="/score" className="button">Score an applicant</Link>
              <a href={REPO} className="text-link">Read the code</a>
            </div>
          </div>

          <div className="mt-12 lg:mt-3 lg:w-[19rem] shrink-0 tabular-nums">
            <p className="text-ink">Turn away every loan scoring {cut.toFixed(cut % 1 ? 1 : 0)} or more</p>
            <dl className="mt-4 grid grid-cols-2 lg:grid-cols-1 gap-x-6 gap-y-5">
              <div className="flex flex-col-reverse justify-end">
                <dt className="mt-1">of defaults caught, {caught.toLocaleString()} of {allDefaulted.toLocaleString()}</dt>
                <dd className="text-debt text-4xl font-medium">{percent(caughtShare)}</dd>
              </div>
              <div className="flex flex-col-reverse justify-end">
                <dt className="mt-1">of good loans lost, {wronged.toLocaleString()} of {allRepaid.toLocaleString()}</dt>
                <dd className="text-ink text-4xl font-medium">{percent(wrongedShare)}</dd>
              </div>
            </dl>
          </div>
        </div>

        <div className="mt-14 lg:mt-auto lg:pt-10">
          <DotField
            cut={cut} className="h-[300px] sm:h-[380px] lg:h-[min(420px,48svh)] lg:-mt-44"
            label={`${e.loans.test.toLocaleString()} test loans placed by predicted risk. Defaults, in red, take a growing share of each column as the score rises.`}
          >
            <Range cut={cut} onChange={move} className="cut-range" />
            <div className="cut-line absolute inset-y-0 w-0 pointer-events-none" style={{ left: place(cut) }}>
              <div className="absolute inset-y-0 -left-px w-0.5 bg-ink" />
              <div className="cut-handle absolute -top-8 left-0 flex items-center gap-1.5 h-8 rounded-lg bg-ink text-paper px-2.5 text-sm font-medium whitespace-nowrap" style={{ transform: `translateX(-${place(cut)})` }}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 4.5 1.5 8 5 11.5M11 4.5 14.5 8 11 11.5" />
                </svg>
                Drag
              </div>
            </div>
          </DotField>
          <div className="relative h-7 border-t border-ink/30 pt-2 tabular-nums" aria-hidden="true">
            {[30, 40, 50, 60, 70].map((tick) => (
              <span key={tick} className="absolute -translate-x-1/2" style={{ left: place(tick) }}>{tick}</span>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap justify-between gap-x-8 gap-y-2">
            <span>Predicted risk score</span>
            <span className="flex flex-wrap gap-x-6 gap-y-1">
              <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-debt" />Defaulted</span>
              <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-[#5d7266]" />Repaid or still paying</span>
              <span>Paler dots are let through</span>
            </span>
          </div>
        </div>
      </section>

      <section className="page pt-20 sm:pt-32">
        <h2 className="heading max-w-[18ch]">The riskiest loans default {times} times as often</h2>
        <p className="prose-text mt-5 mb-12 max-w-[34rem]">
          I ranked the test loans by score and split them into ten equal groups. This is the share of each group that defaulted.
        </p>
        <TenthsChart />
      </section>

      <section className="page pt-24 sm:pt-36">
        <div className="grid lg:grid-cols-2 gap-x-16 gap-y-5">
          <h2 className="heading">{total.toLocaleString()} loans, split three ways</h2>
          <p className="prose-text max-w-[34rem]">
            The loans come from Lending Club's public records, with {e.inputs} inputs per applicant. The model learned from one part, was tuned on a second and measured on a third. Each part has the same share of defaults, {percent(e.default_rate, 1)}.
          </p>
        </div>
        <div className="flex h-36 sm:h-44 gap-1 mt-12" role="img" aria-label={`${e.loans.train} training, ${e.loans.validation} validation and ${e.loans.test} test loans`}>
          {([
            ['Training', e.loans.train, 'bg-paper-deep text-ink'],
            ['Validation', e.loans.validation, 'bg-[#c3cdc4] text-ink'],
            ['Test', e.loans.test, 'bg-ink text-paper'],
          ] as const).map(([name, loans, colour]) => (
            <div key={name} className={`rounded-lg p-3 sm:p-5 min-w-0 flex flex-col justify-between ${colour}`} style={{ flexGrow: loans, flexBasis: 0 }}>
              <div className="text-[13px] sm:text-base">{name}</div>
              <div className="text-lg sm:text-4xl font-medium tabular-nums">{loans.toLocaleString()}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="page pt-24 sm:pt-36 grid lg:grid-cols-12 gap-x-16 gap-y-10 items-center">
        <div className="lg:col-span-6 lg:order-2">
          <h2 className="heading">Better than guessing at every cut-off</h2>
          <p className="prose-text mt-5">
            ROC-AUC is {e.roc_auc.toFixed(3)}, where guessing scores 0.5 and perfect is 1. It is a modest result. On another sample of loans I would expect {e.roc_auc_interval[0].toFixed(3)} to {e.roc_auc_interval[1].toFixed(3)}.
          </p>
          <div className="mt-8">
            <div className="flex justify-between text-ink font-medium tabular-nums"><span>Cut-off</span><span>{cut.toFixed(cut % 1 ? 1 : 0)}</span></div>
            <Range cut={cut} onChange={move} className="w-full mt-2 h-8 accent-ink cursor-ew-resize" />
            <p className="mt-2 min-h-12 tabular-nums">Catches {percent(caughtShare)} of defaults and turns away {percent(wrongedShare)} of good loans.</p>
          </div>
        </div>
        <div className="lg:col-span-6 lg:order-1 min-w-0"><RocChart cut={cut} /></div>
      </section>

      <section className="page pt-24 sm:pt-36 grid lg:grid-cols-12 gap-x-16 gap-y-10 items-center">
        <div className="lg:col-span-5">
          <h2 className="heading">Three models, almost the same score</h2>
          <p className="prose-text mt-5">
            Their ranges overlap, so this data cannot say which is truly best. That points at the inputs, not the algorithm. Better data should help more than a more complex model.
          </p>
        </div>
        <div className="lg:col-span-7 min-w-0"><CandidatesChart /></div>
      </section>

      <section className="page pt-24 sm:pt-36">
        <h2 className="heading max-w-[24ch]">What the model looks at</h2>
        <p className="prose-text mt-5 mb-12 max-w-[34rem]">
          Mostly {topInputs[0]}, {topInputs[1]} and {topInputs[2]}. Size shows each input's share of the average SHAP value. You can see the same breakdown for <Link to="/score" className="text-link">one applicant</Link>.
        </p>
        <InfluenceList />
      </section>

      <section className="page pt-24 sm:pt-36 pb-24 sm:pb-36">
        <div className="grid lg:grid-cols-2 gap-x-16 gap-y-5">
          <h2 className="heading">From a score to a decision</h2>
          <p className="prose-text max-w-[34rem]">
            Two cut-offs turn the score into an action, and unclear cases go to a person. I set them after seeing the test results, so these rates are slightly optimistic.
          </p>
        </div>
        <table className="w-full text-left mt-12 text-base sm:text-2xl">
          <thead className="text-sm sm:text-base">
            <tr className="border-b border-ink/30">
              <th className="py-3 pr-3 font-normal">Score</th><th className="py-3 pr-3 font-normal">Action</th>
              <th className="py-3 pr-3 font-normal text-right">Loans</th><th className="py-3 font-normal text-right">Defaulted</th>
            </tr>
          </thead>
          <tbody className="text-ink tabular-nums">
            {([
              [`Below ${e.cut_offs.approve_below * 100}`, 'Approve', e.policy.approve],
              [`${e.cut_offs.approve_below * 100} to ${REJECT}`, 'Send to a person', e.policy.review],
              [`${REJECT} or more`, 'Reject', e.policy.reject],
            ] as const).map(([score, action, group]) => (
              <tr key={action} className="border-b border-ink/10">
                <td className="py-5 sm:py-6 pr-3">{score}</td><td className="py-5 sm:py-6 pr-3 font-medium">{action}</td>
                <td className="py-5 sm:py-6 pr-3 text-right">{group.loans.toLocaleString()}</td>
                <td className="py-5 sm:py-6 text-right text-debt font-medium">{group.default_rate === null ? 'None' : percent(group.default_rate, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="bg-ink text-[#b9c6bc]">
        <div className="page py-20 sm:py-28 grid lg:grid-cols-12 gap-x-16 gap-y-10">
          <h2 className="heading !text-paper lg:col-span-4">What it can't do</h2>
          <ul className="lg:col-span-8 space-y-10">
            {[
              ['The credit scores are made up', "Lending Club's public file had none, so a formula and random noise stand in."],
              ['Some defaults are hidden', 'Loans still being repaid count as good, even if they fail later.'],
              ['The score is a ranking, not a probability', 'A score of 56 does not mean a 56% chance of default.'],
            ].map(([limit, why]) => (
              <li key={limit}>
                <h3 className="text-paper text-2xl sm:text-3xl font-medium text-balance">{limit}</h3>
                <p className="prose-text mt-2">{why}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="page py-24 sm:py-32">
        <div className="grid lg:grid-cols-2 gap-x-16 gap-y-5">
          <h2 className="heading">How it is built</h2>
          <p className="prose-text max-w-[34rem]">Python, scikit-learn, SHAP and FastAPI, with a React site. Each step links to its code.</p>
        </div>
        <ol className="mt-12 border-t border-ink/30">
          {steps.map(([name, text, file]) => (
            <li key={name} className="border-b border-ink/10 py-5 grid md:grid-cols-12 gap-x-16 gap-y-1 items-baseline">
              <h3 className="md:col-span-2 text-xl font-medium text-ink">{name}</h3>
              <p className="md:col-span-6">{text}</p>
              <a className="text-link md:col-span-4 md:text-right break-all py-1" href={`${REPO}/blob/main/${file}`}>{file}</a>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
};
