import React from 'react';
import { Link } from 'react-router-dom';
import { REPO } from '../components/Layout';
import { CandidatesChart, InfluenceChart, RocChart, TenthsChart } from '../components/charts';
import { evaluation as e, INPUT_NAMES, percent } from '../src/lib/evaluation';

const tenths = e.default_rate_by_tenth;
const times = Math.round(tenths[9] / tenths[0]);
const total = e.loans.train + e.loans.validation + e.loans.test;
const topInputs = Object.keys(e.influence).slice(0, 3).map((name) => INPUT_NAMES[name].toLowerCase());

const Section: React.FC<{ title: string; text: React.ReactNode; children: React.ReactNode; flip?: boolean }> = ({ title, text, children, flip }) => (
  <section className="max-w-6xl mx-auto px-5 sm:px-8 py-14 sm:py-20 grid gap-8 lg:gap-16 items-center lg:grid-cols-12">
    <div className={`lg:col-span-5 ${flip ? 'lg:order-2' : ''}`}>
      <h2 className="heading">{title}</h2>
      <div className="prose-text mt-5 space-y-4">{text}</div>
    </div>
    <div className={`min-w-0 lg:col-span-7 ${flip ? 'lg:order-1' : ''}`}>{children}</div>
  </section>
);

const steps = [
  ['Prepare', 'Cleans the loans and splits them before fitting anything, so no test data leaks into training.', 'src/preprocess.py'],
  ['Train', 'Fits the model with balanced class weights, because few loans default.', 'src/train.py'],
  ['Measure', 'Compares candidates, adds 95% ranges and writes the numbers on this page.', 'src/evaluate.py'],
  ['Explain', 'Uses SHAP to split each score into the effect of every input.', 'app/ml/ml_inference.py'],
  ['Decide', 'Applies one set of cut-offs in every endpoint.', 'app/core/policy.py'],
  ['Test', 'Runs the test suite on every change, on two versions of Python.', '.github/workflows/tests.yml'],
];

export const HomePage: React.FC = () => (
  <>
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-20 pb-14 grid lg:grid-cols-[6fr_6fr] gap-10 lg:gap-14 items-center">
      <div>
        <h1 className="font-display font-bold text-white text-4xl sm:text-6xl leading-[1.05] text-balance">
          Predicting which loans will default
        </h1>
        <p className="prose-text mt-6 text-lg sm:text-xl">
          A machine learning project by Ansuman Panda. The loans it rates riskiest default {times} times as often as the ones it rates safest.
        </p>
        <div className="flex flex-wrap items-center gap-x-7 gap-y-4 mt-8">
          <Link to="/score" className="button">Score an applicant</Link>
          <a href={REPO} className="text-link">Read the code</a>
        </div>
      </div>
      <TenthsChart />
    </section>

    <section className="border-y border-white/10">
      <dl className="max-w-6xl mx-auto px-5 sm:px-8 py-10 grid sm:grid-cols-3 gap-8">
        {[
          [e.roc_auc.toFixed(3), `ROC-AUC on ${e.loans.test.toLocaleString()} unseen loans. Guessing scores 0.5, perfect is 1.`],
          [percent(e.recall), `of defaults caught when loans scoring ${Math.round(e.threshold * 100)} or more are flagged.`],
          [percent(e.default_rate, 1), 'of test loans defaulted, which makes them hard to find.'],
        ].map(([value, label]) => (
          <div key={label} className="flex flex-col-reverse justify-end gap-2">
            <dt className="prose-text">{label}</dt>
            <dd className="text-4xl font-semibold text-white">{value}</dd>
          </div>
        ))}
      </dl>
    </section>

    <Section
      title="The data"
      text={
        <>
          <p>{total.toLocaleString()} loans sampled from Lending Club's public records, with {e.inputs} inputs per applicant.</p>
          <p>The model learned from one part, was tuned on a second, and was measured on a third it had never seen. Each part has the same share of defaults.</p>
        </>
      }
    >
      <div className="flex h-24 gap-0.5 text-white" role="img" aria-label={`${e.loans.train} training, ${e.loans.validation} validation and ${e.loans.test} test loans`}>
        {([['Training', e.loans.train, '#1f5fae'], ['Validation', e.loans.validation, '#334155'], ['Test', e.loans.test, '#475569']] as const).map(([name, loans, colour]) => (
          <div key={name} className="rounded p-2 sm:p-4 min-w-0" style={{ flexGrow: loans, flexBasis: 0, background: colour }}>
            <div className="text-sm sm:text-base">{name}</div>
            <div className="text-sm sm:text-xl font-semibold tabular-nums">{loans.toLocaleString()}</div>
          </div>
        ))}
      </div>
    </Section>

    <Section
      flip
      title="How well it separates good loans from bad"
      text={
        <>
          <p>The curve sits above the guessing line at every cut-off, so the ranking carries real information.</p>
          <p>It is a modest result. On another sample of loans I would expect a ROC-AUC between {e.roc_auc_interval[0].toFixed(3)} and {e.roc_auc_interval[1].toFixed(3)}.</p>
        </>
      }
    >
      <RocChart />
    </Section>

    <Section
      title="Three models, almost the same score"
      text={
        <>
          <p>I trained each model on the same loans. Their ranges overlap, so this data cannot say which is truly best.</p>
          <p>That points at the inputs, not the algorithm. Better data should help more than a more complex model.</p>
        </>
      }
    >
      <CandidatesChart />
    </Section>

    <Section
      flip
      title="What the model looks at"
      text={
        <>
          <p>The biggest influences are {topInputs[0]}, {topInputs[1]} and {topInputs[2]}.</p>
          <p>Every score on the <Link to="/score" className="text-link">Try it</Link> page is broken down the same way for that one applicant.</p>
        </>
      }
    >
      <InfluenceChart />
    </Section>

    <section className="max-w-6xl mx-auto px-5 sm:px-8 py-14 sm:py-20">
      <h2 className="heading max-w-2xl">From a score to a decision</h2>
      <p className="prose-text mt-5 max-w-2xl">
        Two cut-offs turn the score into an action. Unclear cases go to a person. I set the cut-offs after seeing the test results, so these rates are slightly optimistic.
      </p>
      <div className="overflow-x-auto mt-8">
        <table className="w-full min-w-[34rem] text-left text-lg">
          <thead className="text-slate-400 text-base">
            <tr className="border-b border-white/20">
              <th className="py-3 font-normal">Score</th><th className="py-3 font-normal">Action</th>
              <th className="py-3 font-normal text-right">Test loans</th><th className="py-3 font-normal text-right">Defaulted</th>
            </tr>
          </thead>
          <tbody className="text-slate-100 tabular-nums">
            {([
              [`Below ${e.cut_offs.approve_below * 100}`, 'Approve', e.policy.approve],
              [`${e.cut_offs.approve_below * 100} to ${e.cut_offs.reject_from * 100}`, 'Manual review', e.policy.review],
              [`${e.cut_offs.reject_from * 100} or more`, 'Reject', e.policy.reject],
            ] as const).map(([score, action, group]) => (
              <tr key={action} className="border-b border-white/10">
                <td className="py-4">{score}</td><td className="py-4">{action}</td>
                <td className="py-4 text-right">{group.loans.toLocaleString()}</td>
                <td className="py-4 text-right">{group.default_rate === null ? 'None' : percent(group.default_rate, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <section className="bg-dark-800">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-14 sm:py-20 grid lg:grid-cols-[5fr_7fr] gap-8 lg:gap-16">
        <h2 className="heading">What it can't do</h2>
        <ul className="prose-text space-y-5 text-lg">
          <li><strong className="text-white font-medium">The credit scores are made up.</strong> Lending Club's public file had none, so a formula and random noise stand in.</li>
          <li><strong className="text-white font-medium">Some defaults are hidden.</strong> Loans still being repaid count as good, even if they fail later.</li>
          <li><strong className="text-white font-medium">The score is a ranking, not a probability.</strong> A score of 56 does not mean a 56% chance of default.</li>
        </ul>
      </div>
    </section>

    <section className="max-w-6xl mx-auto px-5 sm:px-8 py-14 sm:py-20">
      <h2 className="heading">How it is built</h2>
      <p className="prose-text mt-5">Python, scikit-learn, SHAP and FastAPI, with a React site. Each step links to its code.</p>
      <ol className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-x-12 gap-y-9">
        {steps.map(([name, text, file]) => (
          <li key={name}>
            <h3 className="text-xl font-medium text-white">{name}</h3>
            <p className="prose-text mt-2">{text}</p>
            <a className="text-link inline-block mt-2 break-all" href={`${REPO}/blob/main/${file}`}>{file}</a>
          </li>
        ))}
      </ol>
    </section>
  </>
);
