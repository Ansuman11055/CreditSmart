import React, { useState } from 'react';
import { DotField, HIGH, LOW, place } from '../components/DotField';
import { Scorer } from '../components/Scorer';
import { CandidatesChart, InfluenceChart, RiskChart, RocChart } from '../components/charts';
import { atCutOff, evaluation as e, percent } from '../src/lib/evaluation';

const tenths = e.default_rate_by_tenth;
const times = Math.round(tenths[9] / tenths[0]);
const total = e.loans.train + e.loans.validation + e.loans.test;
const REJECT = e.cut_offs.reject_from * 100;

const figures = [
  ['ROC-AUC', e.roc_auc.toFixed(3), 'guessing is 0.500'],
  ['PR-AUC', e.pr_auc.toFixed(3), `guessing is ${e.default_rate.toFixed(3)}`],
  ['Defaults caught', percent(e.recall), `flagging scores of ${Math.round(e.threshold * 100)} or more`],
  ['Precision', percent(e.precision), 'of flagged loans defaulted'],
  ['Default rate', percent(e.default_rate, 1), `of ${e.loans.test.toLocaleString()} test loans`],
];

const steps = [
  ['Prepare', 'Cleans the loans and splits them before fitting anything, so no test data leaks into training.'],
  ['Train', 'Fits the model with balanced class weights, because few loans default.'],
  ['Measure', 'Compares candidates, adds 95% ranges and writes the numbers on this page.'],
  ['Explain', 'Uses SHAP to split each score into the effect of every input.'],
  ['Decide', 'Applies one set of cut-offs in every endpoint.'],
  ['Test', 'Runs the test suite on every change, on two versions of Python.'],
];

const CutOff: React.FC = () => {
  const [cut, setCut] = useState(REJECT);
  const { caught, wronged, allDefaulted, allRepaid, caughtShare, wrongedShare } = atCutOff(cut);
  return (
    <div className="grid lg:grid-cols-12 gap-3">
      <div className="panel lg:col-span-8">
        <div className="flex flex-wrap items-start justify-between gap-x-10 gap-y-5 tabular-nums">
          <h3 className="panel-title max-w-[15rem]">Turn away every loan scoring {cut.toFixed(cut % 1 ? 1 : 0)} or more</h3>
          <dl className="flex flex-wrap gap-x-10 gap-y-4">
            <div className="flex flex-col-reverse">
              <dt>of defaults caught, {caught.toLocaleString()} of {allDefaulted.toLocaleString()}</dt>
              <dd className="text-coral text-4xl font-medium tracking-[-0.03em]">{percent(caughtShare)}</dd>
            </div>
            <div className="flex flex-col-reverse">
              <dt>of good loans lost, {wronged.toLocaleString()} of {allRepaid.toLocaleString()}</dt>
              <dd className="text-text text-4xl font-medium tracking-[-0.03em]">{percent(wrongedShare)}</dd>
            </div>
          </dl>
        </div>
        <DotField cut={cut} className="h-64 sm:h-80 mt-14" label={`${e.loans.test.toLocaleString()} test loans placed by predicted risk, defaults in coral`}>
          <input
            type="range" min={LOW} max={HIGH} step={0.5} value={cut} className="chart-range" aria-label="Cut-off score"
            aria-valuetext={`Cut-off ${cut}: catches ${percent(caughtShare)} of defaults and turns away ${percent(wrongedShare)} of good loans`}
            onChange={(event) => setCut(Number(event.target.value))}
          />
          <div className="chart-line absolute inset-y-0 w-0 pointer-events-none" style={{ left: place(cut) }}>
            <div className="absolute inset-y-0 -left-px w-0.5 bg-text" />
            <div className="chart-handle absolute -top-8 left-0 flex items-center gap-1.5 h-8 rounded-lg bg-text text-night px-2.5 text-sm font-medium whitespace-nowrap" style={{ transform: `translateX(-${place(cut)})` }}>
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M5 4.5 1.5 8 5 11.5M11 4.5 14.5 8 11 11.5" />
              </svg>
              Drag
            </div>
          </div>
        </DotField>
        <div className="relative h-7 border-t border-white/20 pt-2 text-sm tabular-nums" aria-hidden="true">
          {[30, 40, 50, 60, 70].map((tick) => (
            <span key={tick} className="absolute -translate-x-1/2" style={{ left: place(tick) }}>{tick}</span>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-[15px]">
          <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-coral" />Defaulted</span>
          <span className="flex items-center gap-2"><span className="w-2.5 h-2.5 rounded-full bg-[#94a1a1]" />Repaid or still paying</span>
          <span>Dimmed loans are let through</span>
        </div>
      </div>
      <div className="panel lg:col-span-4 flex flex-col">
        <h3 className="panel-title">Every possible cut-off</h3>
        <p className="mt-2 mb-6">
          The model beats guessing throughout. On another sample of loans I would expect a ROC-AUC of {e.roc_auc_interval[0].toFixed(3)} to {e.roc_auc_interval[1].toFixed(3)}.
        </p>
        <div className="mt-auto"><RocChart cut={cut} /></div>
      </div>
    </div>
  );
};

export const HomePage: React.FC = () => (
  <>
    <section className="relative pb-28 lg:pb-0 lg:min-h-[max(600px,calc(100svh-168px))]">
      <div className="page relative z-[2] pt-14 sm:pt-20 lg:pointer-events-none">
        <h1 className="text-text font-medium text-[2.75rem] sm:text-7xl xl:text-[5.25rem] tracking-[-0.045em] leading-[0.98] max-w-[11ch] sm:max-w-[12ch]">
          Predicting which loans will default
        </h1>
        <p className="prose-text sm:text-xl mt-6 max-w-[29rem]">
          A machine learning project by Ansuman Panda. The loans it rates riskiest default {times} times as often as the safest.
        </p>
        <a href="#try" className="button h-12 px-6 mt-8 text-lg lg:pointer-events-auto">Score an applicant</a>
      </div>
      <RiskChart className="h-80 mt-16 lg:mt-0 lg:absolute lg:inset-x-0 lg:bottom-0 lg:h-[82%]" />
    </section>

    <section aria-label="Test results" className="border-y border-white/[0.07] bg-night-panel">
      <dl className="page grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-x-8 gap-y-6 py-5">
        {figures.map(([name, value, note]) => (
          <div key={name}>
            <dt className="text-[15px]">{name}</dt>
            <dd className="text-text text-2xl font-medium tabular-nums tracking-[-0.02em]">{value}</dd>
            <dd className="text-sm text-text-muted">{note}</dd>
          </div>
        ))}
      </dl>
    </section>

    <section id="try" className="page pt-20 sm:pt-28"><Scorer /></section>

    <section id="results" className="page pt-24 sm:pt-36">
      <h2 className="heading max-w-[20ch]">Catching more defaults costs good customers</h2>
      <p className="prose-text mt-4 mb-8 max-w-[34rem]">
        Each dot is one of {e.loans.test.toLocaleString()} real loans the model had never seen. Drag the line to choose who gets turned away.
      </p>
      <CutOff />
    </section>

    <section className="page pt-3 grid lg:grid-cols-2 gap-3">
      <div className="panel flex flex-col">
        <h3 className="panel-title">Three models, almost the same score</h3>
        <p className="mt-2 mb-8 max-w-[34rem]">
          ROC-AUC on the validation loans, with 95% ranges. The ranges overlap, so the inputs are the limit, not the algorithm. Better data should help more than a more complex model.
        </p>
        <div className="mt-auto"><CandidatesChart /></div>
      </div>
      <div className="panel">
        <h3 className="panel-title">What the model looks at</h3>
        <p className="mt-2 mb-6">Each input's share of the average SHAP value</p>
        <InfluenceChart />
      </div>
      <div className="panel">
        <h3 className="panel-title">{total.toLocaleString()} loans, split three ways</h3>
        <p className="mt-2 mb-8 max-w-[34rem]">
          Sampled from Lending Club's public records. The model learned from one part, was tuned on a second and measured on a third. Each part has the same share of defaults.
        </p>
        <div className="flex h-28 gap-1" role="img" aria-label={`${e.loans.train} training, ${e.loans.validation} validation and ${e.loans.test} test loans`}>
          {([
            ['Training', e.loans.train, 'bg-night-raised text-text'],
            ['Validation', e.loans.validation, 'bg-[#343d40] text-text'],
            ['Test', e.loans.test, 'bg-mint text-night'],
          ] as const).map(([name, loans, colour]) => (
            <div key={name} className={`rounded-lg p-3 min-w-0 flex flex-col justify-between ${colour}`} style={{ flexGrow: loans, flexBasis: 0 }}>
              <div className="text-[11px] sm:text-[15px]">{name}</div>
              <div className="sm:text-2xl font-medium tabular-nums">{loans.toLocaleString()}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="panel">
        <h3 className="panel-title">From a score to a decision</h3>
        <p className="mt-2 max-w-[34rem]">Unclear cases go to a person. I set the cut-offs after seeing the test results, so these rates are slightly optimistic.</p>
        <table className="w-full text-left mt-4">
          <thead className="text-sm text-text-muted">
            <tr>
              <th className="py-2 pr-3 font-normal">Score</th><th className="py-2 pr-3 font-normal">Action</th>
              <th className="py-2 pr-3 font-normal text-right">Loans</th><th className="py-2 font-normal text-right">Defaulted</th>
            </tr>
          </thead>
          <tbody className="text-text sm:text-lg tabular-nums">
            {([
              [`Below ${e.cut_offs.approve_below * 100}`, 'Approve', e.policy.approve, 'text-mint'],
              [`${e.cut_offs.approve_below * 100} to ${REJECT}`, 'Send to a person', e.policy.review, 'text-amber'],
              [`${REJECT} or more`, 'Reject', e.policy.reject, 'text-coral'],
            ] as const).map(([score, action, group, colour]) => (
              <tr key={action} className="border-t border-white/[0.07]">
                <td className="py-3 pr-3">{score}</td><td className={`py-3 pr-3 ${colour}`}>{action}</td>
                <td className="py-3 pr-3 text-right">{group.loans.toLocaleString()}</td>
                <td className="py-3 text-right font-medium">{group.default_rate === null ? 'None' : percent(group.default_rate, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section id="limits" className="page pt-24 sm:pt-36 grid lg:grid-cols-12 gap-x-16 gap-y-10">
      <h2 className="heading lg:col-span-4">What it can't do</h2>
      <ul className="lg:col-span-8 space-y-8">
        {[
          ['The credit scores are made up', "Lending Club's public file had none, so a formula and random noise stand in."],
          ['Some defaults are hidden', 'Loans still being repaid count as good, even if they fail later.'],
          ['The score is a ranking, not a probability', 'A score of 56 does not mean a 56% chance of default.'],
        ].map(([limit, why]) => (
          <li key={limit}>
            <h3 className="text-text text-2xl sm:text-3xl font-medium tracking-[-0.02em] text-balance">{limit}</h3>
            <p className="prose-text mt-2">{why}</p>
          </li>
        ))}
      </ul>
    </section>

    <section id="build" className="page py-24 sm:py-36">
      <h2 className="heading">How it is built</h2>
      <p className="prose-text mt-4">Python, scikit-learn, SHAP and FastAPI, with a React site</p>
      <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-8">
        {steps.map(([name, text]) => (
          <li key={name} className="border-t border-white/15 pt-4">
            <h3 className="panel-title">{name}</h3>
            <p className="mt-2 leading-relaxed">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  </>
);
