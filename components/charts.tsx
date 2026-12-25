import React, { useState } from 'react';
import { evaluation, INPUT_NAMES, MODEL_NAMES, percent } from '../src/lib/evaluation';

// Checked for contrast and colour blindness on the #121214 panels
const BLUE = '#3987e5';
const RED = '#e66767';

const Figure: React.FC<{ title: string; note?: string; children: React.ReactNode }> = ({ title, note, children }) => (
  <figure className="min-w-0 bg-dark-800 rounded-xl p-5 sm:p-8">
    <figcaption className="mb-6">
      <div className="text-lg font-medium text-white">{title}</div>
      {note && <div className="text-slate-400 mt-1">{note}</div>}
    </figcaption>
    {children}
  </figure>
);

export const TenthsChart: React.FC = () => {
  const rates = evaluation.default_rate_by_tenth;
  const top = Math.max(...rates);
  return (
    <Figure
      title="Loans that defaulted, by predicted risk"
      note={`${evaluation.loans.test.toLocaleString()} test loans in ten equal groups, safest to riskiest`}
    >
      <ol className="flex items-end gap-1 sm:gap-2 h-64" aria-label="Default rate in each tenth, safest first">
        {rates.map((rate, i) => (
          <li key={i} className="group flex-1 min-w-0 h-full flex flex-col justify-end items-center">
            <span className={`text-xs sm:text-sm tabular-nums text-slate-200 mb-2 ${i === 0 || i === 9 ? '' : 'opacity-0 group-hover:opacity-100'}`}>
              {percent(rate, 1)}
            </span>
            <div className="w-full max-w-6 rounded-t" style={{ height: `${(rate / top) * 82}%`, background: BLUE }} />
          </li>
        ))}
      </ol>
      <div className="flex justify-between border-t border-white/20 pt-3 text-slate-400">
        <span>Safest tenth</span>
        <span>Riskiest tenth</span>
      </div>
    </Figure>
  );
};

export const RocChart: React.FC = () => {
  const points = evaluation.roc;
  const [at, setAt] = useState<number | null>(null);
  const x = (v: number) => 44 + v * 340;
  const y = (v: number) => 350 - v * 340;
  const point = at === null ? null : points[at];
  const move = (event: React.PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const share = (((event.clientX - box.left) / box.width) * 400 - 44) / 340;
    setAt(Math.round(Math.min(1, Math.max(0, share)) * (points.length - 1)));
  };
  return (
    <Figure title="Defaults caught against false alarms" note="Every possible cut-off on the test loans">
      <svg
        viewBox="0 0 400 396"
        className="w-full max-w-md mx-auto touch-pan-y"
        role="img"
        aria-label={`ROC curve with an area of ${evaluation.roc_auc.toFixed(3)}. Random guessing gives 0.5.`}
        onPointerMove={move}
        onPointerLeave={() => setAt(null)}
      >
        {[0, 0.5, 1].map((tick) => (
          <g key={tick} fill="#94a3b8" fontSize="13">
            <line x1={x(0)} x2={x(1)} y1={y(tick)} y2={y(tick)} stroke="#2a2a2e" />
            <text x={36} y={y(tick) + 4} textAnchor="end">{tick * 100}</text>
            <text x={x(tick)} y={370} textAnchor={tick === 1 ? 'end' : 'middle'}>{tick * 100}</text>
          </g>
        ))}
        <text x={x(0.5)} y={392} textAnchor="middle" fill="#94a3b8" fontSize="13">% of good loans flagged by mistake</text>
        <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="#94a3b8" strokeWidth="1.5" strokeDasharray="6 4" />
        <text x={x(0.66)} y={y(0.54)} fill="#94a3b8" fontSize="13">Guessing</text>
        <polyline
          points={points.map(([a, b]) => `${x(a)},${y(b)}`).join(' ')}
          fill="none" stroke={BLUE} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round"
        />
        {point && (
          <>
            <line x1={x(point[0])} x2={x(point[0])} y1={y(0)} y2={y(1)} stroke="#64748b" />
            <circle cx={x(point[0])} cy={y(point[1])} r="5" fill={BLUE} stroke="#121214" strokeWidth="2" />
          </>
        )}
      </svg>
      <p className="text-slate-300 mt-4 min-h-12">
        {point
          ? `Catching ${percent(point[1])} of defaults means wrongly flagging ${percent(point[0])} of good loans.`
          : 'Up the side: % of defaults caught. Point at the curve to read it.'}
      </p>
    </Figure>
  );
};

export const CandidatesChart: React.FC = () => {
  const low = 0.6;
  const high = 0.68;
  const at = (v: number) => `${((v - low) / (high - low)) * 100}%`;
  return (
    <Figure title="ROC-AUC on the validation loans" note="The line shows the 95% range">
      <ul className="space-y-6">
        {evaluation.candidates.map((c) => (
          <li key={c.model}>
            <div className="flex justify-between text-slate-200 mb-2">
              <span>{MODEL_NAMES[c.model]}{c.model === evaluation.model && <span className="text-slate-400"> (in use)</span>}</span>
              <span className="tabular-nums">{c.roc_auc.toFixed(3)}</span>
            </div>
            <div className="relative h-4" title={`95% range ${c.interval[0].toFixed(3)} to ${c.interval[1].toFixed(3)}`}>
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
              <div
                className="absolute top-1/2 h-0.5 -translate-y-1/2"
                style={{ left: at(c.interval[0]), width: `calc(${at(c.interval[1])} - ${at(c.interval[0])})`, background: BLUE }}
              />
              <div
                className="absolute top-1/2 w-3.5 h-3.5 rounded-full border-2 border-dark-800 -translate-x-1/2 -translate-y-1/2"
                style={{ left: at(c.roc_auc), background: BLUE }}
              />
            </div>
          </li>
        ))}
      </ul>
      <div className="flex justify-between text-slate-400 tabular-nums mt-4"><span>{low.toFixed(2)}</span><span>{high.toFixed(2)}</span></div>
    </Figure>
  );
};

export const InfluenceChart: React.FC = () => {
  const rows = Object.entries(evaluation.influence);
  const top = rows[0][1];
  return (
    <Figure title="Share of influence on the score" note="Average size of each input's SHAP value">
      <ul className="space-y-2.5">
        {rows.map(([name, share]) => (
          <li key={name} className="grid grid-cols-[1fr_1fr_2.5rem] sm:grid-cols-[13.5rem_1fr_2.5rem] items-center gap-3">
            <span className="text-slate-200">{INPUT_NAMES[name]}</span>
            <span className="h-4 rounded-r" style={{ width: `${(share / top) * 100}%`, background: BLUE }} />
            <span className="tabular-nums text-right text-slate-300">{percent(share)}</span>
          </li>
        ))}
      </ul>
    </Figure>
  );
};

/** Each input's signed effect on one applicant's score, in points out of 100. */
export const ContributionChart: React.FC<{ rows: { name: string; label: string; points: number }[] }> = ({ rows }) => {
  const top = Math.max(...rows.map((r) => Math.abs(r.points)), 0.1);
  return (
    <div>
      <div className="flex flex-wrap gap-x-6 gap-y-2 text-slate-300 mb-5">
        <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: BLUE }} />Lowers the risk</span>
        <span className="flex items-center gap-2"><span className="w-3 h-3 rounded-sm" style={{ background: RED }} />Raises the risk</span>
      </div>
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.name} className="grid grid-cols-[1fr_1fr_3.25rem] sm:grid-cols-[1.2fr_1fr_3.25rem] items-center gap-3">
            <span className="leading-tight">
              <span className="text-slate-100">{INPUT_NAMES[r.name] ?? r.name}</span>{' '}
              <span className="text-slate-400 whitespace-nowrap">{r.label}</span>
            </span>
            <span className="relative h-4">
              <span className="absolute inset-y-[-4px] left-1/2 w-px bg-white/20" />
              <span
                className={`absolute inset-y-0 transition-[width] duration-300 motion-reduce:transition-none ${r.points > 0 ? 'left-1/2 rounded-r' : 'right-1/2 rounded-l'}`}
                style={{ width: `${(Math.abs(r.points) / top) * 50}%`, background: r.points > 0 ? RED : BLUE }}
              />
            </span>
            <span className="tabular-nums text-right text-slate-200">{r.points > 0 ? '+' : r.points < 0 ? '−' : ''}{Math.abs(r.points).toFixed(1)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
};
