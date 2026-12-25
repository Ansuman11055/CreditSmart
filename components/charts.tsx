import React from 'react';
import { atCutOff, evaluation, INPUT_NAMES, MODEL_NAMES, percent } from '../src/lib/evaluation';

export const TenthsChart: React.FC = () => {
  const rates = evaluation.default_rate_by_tenth;
  const top = Math.max(...rates);
  const group = (evaluation.loans.test / rates.length).toLocaleString();
  return (
    <figure className="min-w-0">
      <ol className="flex items-end gap-1 sm:gap-3 h-72 sm:h-96" aria-label="Default rate in each tenth of the test loans, safest first">
        {rates.map((rate, i) => {
          const end = i === 0 || i === rates.length - 1;
          return (
            <li key={i} className="flex-1 min-w-0 h-full flex flex-col justify-end">
              <span className={`tabular-nums mb-2 whitespace-nowrap ${i === rates.length - 1 ? 'self-end' : ''} ${end ? 'text-ink font-medium text-base sm:text-2xl' : 'text-[11px] sm:text-base'}`}>
                {percent(rate, end ? 1 : 0)}
              </span>
              <div className={`rounded-t ${end ? 'bg-debt' : 'bg-debt-pale'}`} style={{ height: `${(rate / top) * 86}%` }} />
            </li>
          );
        })}
      </ol>
      <figcaption className="flex justify-between border-t border-ink/30 pt-3">
        <span>Safest {group} loans</span>
        <span>Riskiest {group}</span>
      </figcaption>
    </figure>
  );
};

export const RocChart: React.FC<{ cut: number }> = ({ cut }) => {
  const { caughtShare, wrongedShare } = atCutOff(cut);
  const x = (v: number) => 40 + v * 352;
  const y = (v: number) => 364 - v * 352;
  const curve = evaluation.roc.map(([a, b]) => `${x(a)},${y(b)}`).join(' ');
  return (
    <svg
      viewBox="0 0 400 408" className="w-full"
      role="img" aria-label={`ROC curve with an area of ${evaluation.roc_auc.toFixed(3)}. Random guessing gives 0.5.`}
    >
      {[0, 0.5, 1].map((tick) => (
        <g key={tick} className="fill-ink-muted" fontSize="13">
          <line x1={x(0)} x2={x(1)} y1={y(tick)} y2={y(tick)} className="stroke-ink/15" />
          <text x={32} y={y(tick) + 4} textAnchor="end">{tick * 100}</text>
          <text x={x(tick)} y={383} textAnchor={tick === 1 ? 'end' : 'middle'}>{tick * 100}</text>
        </g>
      ))}
      <text x={x(0.5)} y={403} textAnchor="middle" fontSize="13" className="fill-ink-soft">% of good loans turned away</text>
      <text x={x(0) + 8} y={y(1) + 18} fontSize="13" className="fill-ink-soft">% of defaults caught</text>
      <polygon points={`${x(0)},${y(0)} ${curve}`} className="fill-debt/10" />
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} className="stroke-ink-muted" strokeWidth="1.5" />
      <text x={x(0.62)} y={y(0.52)} fontSize="13" className="fill-ink-soft">Guessing</text>
      <polyline points={curve} fill="none" className="stroke-debt" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <line x1={x(wrongedShare)} x2={x(wrongedShare)} y1={y(0)} y2={y(caughtShare)} className="stroke-ink" strokeWidth="1.5" />
      <circle cx={x(wrongedShare)} cy={y(caughtShare)} r="7" className="fill-ink stroke-paper" strokeWidth="2.5" />
    </svg>
  );
};

export const CandidatesChart: React.FC = () => {
  const low = 0.6;
  const high = 0.68;
  const at = (v: number) => `${((v - low) / (high - low)) * 100}%`;
  return (
    <figure className="min-w-0">
      <figcaption className="mb-8">ROC-AUC on the validation loans, with the 95% range</figcaption>
      <ul className="space-y-7">
        {evaluation.candidates.map((c) => {
          const used = c.model === evaluation.model;
          return (
            <li key={c.model}>
              <div className="flex justify-between gap-4 text-ink text-lg sm:text-xl">
                <span className={used ? 'font-medium' : ''}>{MODEL_NAMES[c.model]}{used && ', in use'}</span>
                <span className="tabular-nums font-medium">{c.roc_auc.toFixed(3)}</span>
              </div>
              <div className="relative h-6 mt-2" role="img" aria-label={`95% range ${c.interval[0].toFixed(3)} to ${c.interval[1].toFixed(3)}`}>
                <div className="absolute inset-x-0 inset-y-2 bg-ink/10 rounded" />
                <div
                  className={`absolute inset-y-2 rounded ${used ? 'bg-ink' : 'bg-[#93a398]'}`}
                  style={{ left: at(c.interval[0]), width: `${((c.interval[1] - c.interval[0]) / (high - low)) * 100}%` }}
                />
                <div className="absolute inset-y-0 w-1.5 -ml-[3px] rounded-sm bg-ink outline outline-2 outline-paper" style={{ left: at(c.roc_auc) }} />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex justify-between text-ink-muted tabular-nums mt-3"><span>{low.toFixed(2)}</span><span>{high.toFixed(2)}</span></div>
    </figure>
  );
};

/** Type size carries the ranking, so the list needs no bars. */
export const InfluenceList: React.FC = () => {
  const rows = Object.entries(evaluation.influence);
  const top = rows[0][1];
  return (
    <ol className="flex flex-wrap items-baseline gap-x-8 sm:gap-x-12 gap-y-4 sm:gap-y-6">
      {rows.map(([name, share]) => (
        <li key={name} className="text-ink leading-none tracking-[-0.01em]" style={{ fontSize: `min(${1 + (share / top) * 0.7}rem + ${(share / top) * 2}vw, ${1 + (share / top) * 2.4}rem)` }}>
          {INPUT_NAMES[name]} <span className="tabular-nums text-ink-muted">{percent(share)}</span>
        </li>
      ))}
    </ol>
  );
};

/** Each input's signed effect on one applicant's score, in points out of 100. */
export const ContributionChart: React.FC<{ rows: { name: string; label: string; points: number }[] }> = ({ rows }) => {
  const top = Math.max(...rows.map((r) => Math.abs(r.points)), 0.1);
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={r.name} className="grid grid-cols-[1fr_1fr_3.25rem] sm:grid-cols-[1.2fr_1fr_3.25rem] items-center gap-3 min-h-7">
          <span className="leading-tight">
            <span className="text-ink">{INPUT_NAMES[r.name] ?? r.name}</span>{' '}
            <span className="text-ink-muted whitespace-nowrap">{r.label}</span>
          </span>
          <span className="relative h-5">
            <span
              className={`absolute inset-y-0 left-1/2 w-1/2 transition-transform duration-300 motion-reduce:transition-none origin-left ${r.points > 0 ? 'bg-debt' : 'bg-safe'}`}
              style={{ transform: `scaleX(${r.points / top})` }}
            />
            <span className="absolute -inset-y-1 left-1/2 w-px bg-ink/40" />
          </span>
          <span className="tabular-nums text-right text-ink">{r.points > 0 ? '+' : r.points < 0 ? '−' : ''}{Math.abs(r.points).toFixed(1)}</span>
        </li>
      ))}
    </ul>
  );
};
