import React, { useState } from 'react';
import { atCutOff, evaluation, INPUT_NAMES, MODEL_NAMES, percent, riskCurve, WINDOW } from '../src/lib/evaluation';

const TOP = 0.36;
const last = riskCurve.length - 1;
const down = (rate: number) => (1 - rate / TOP) * 100;
const LINE = riskCurve.map(({ rate }, i) => `${(i / last) * 1000},${down(rate)}`).join(' ');

/** The default rate climbing from the safest loans to the riskiest, coloured by risk. */
export const RiskChart: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [at, setAt] = useState<number | null>(null);
  const point = at === null ? null : riskCurve[at];
  const say = ({ rate, rank, score }: (typeof riskCurve)[number]) =>
    `${percent(rate, 1)} of loans near rank ${rank.toLocaleString()} defaulted, scoring about ${score.toFixed(0)}`;
  return (
    <div className={`relative ${className}`}>
      {[0.1, 0.2, 0.3].map((tick) => (
        <div key={tick} className="absolute inset-x-0 lg:left-[58%] border-t border-white/[0.07]" style={{ top: `${down(tick)}%` }}>
          <span className="absolute left-5 lg:left-0 -top-6 text-sm text-text-muted tabular-nums">{percent(tick)} default</span>
        </div>
      ))}
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="draw-in absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id="risk" gradientUnits="userSpaceOnUse" x1="0" x2="1000" y1="0" y2="0">
            <stop offset="0.1" stopColor="#4fe0b0" /><stop offset="0.6" stopColor="#f5b453" /><stop offset="0.95" stopColor="#ff7262" />
          </linearGradient>
          <linearGradient id="fade" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#fff" stopOpacity="0.42" /><stop offset="1" stopColor="#fff" stopOpacity="0.02" />
          </linearGradient>
          <mask id="under"><rect width="1000" height="100" fill="url(#fade)" /></mask>
        </defs>
        <polygon points={`0,100 ${LINE} 1000,100`} fill="url(#risk)" mask="url(#under)" />
        {[30, 20, 12, 7].map((width) => (
          <polyline key={width} points={LINE} fill="none" stroke="url(#risk)" strokeWidth={width} strokeOpacity="0.07" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        ))}
        <polyline points={LINE} fill="none" stroke="url(#risk)" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <input
        type="range" min={0} max={last} value={at ?? last} className="chart-range"
        aria-label="Loans from safest to riskiest" aria-valuetext={say(point ?? riskCurve[last])}
        onChange={(event) => setAt(Number(event.target.value))}
        onFocus={() => setAt(at ?? last)} onBlur={() => setAt(null)}
        onPointerMove={(event) => {
          const box = event.currentTarget.parentElement!.getBoundingClientRect();
          setAt(Math.round(Math.min(Math.max((event.clientX - box.left) / box.width, 0), 1) * last));
        }}
        onPointerLeave={() => setAt(null)}
      />
      {point && (
        <div className="chart-line absolute inset-y-0 w-0 pointer-events-none" style={{ left: `${(at! / last) * 100}%` }}>
          <div className="absolute bottom-0 -left-px w-0.5 bg-text/50" style={{ top: `${down(point.rate)}%` }} />
          <div className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-text" style={{ top: `${down(point.rate)}%` }} />
          <div
            className="chart-handle absolute w-52 rounded-lg bg-night-raised border border-white/[0.12] px-3 py-2.5 text-sm tabular-nums"
            style={{ top: `${down(point.rate)}%`, transform: `translate(-${(at! / last) * 100}%, calc(-100% - 16px))` }}
          >
            <span className="block text-text text-xl font-medium">{percent(point.rate, 1)} defaulted</span>
            Risk score around {point.score.toFixed(0)}
          </div>
        </div>
      )}
      <div className="page absolute inset-x-0 top-full pt-3 lg:pt-0 lg:top-auto lg:bottom-4 flex justify-between gap-6 text-sm sm:text-base text-text pointer-events-none">
      <p>
        <span className="block text-2xl sm:text-3xl font-medium tabular-nums">{percent(riskCurve[0].rate, 1)}</span>
        of the safest {WINDOW.toLocaleString()} defaulted
      </p>
      <p className="text-right">
        <span className="block text-2xl sm:text-3xl font-medium tabular-nums">{percent(riskCurve[last].rate, 1)}</span>
        of the riskiest {WINDOW.toLocaleString()} defaulted
      </p>
      </div>
    </div>
  );
};

export const RocChart: React.FC<{ cut: number }> = ({ cut }) => {
  const { caughtShare, wrongedShare } = atCutOff(cut);
  const x = (v: number) => 36 + v * 356;
  const y = (v: number) => 368 - v * 356;
  const curve = evaluation.roc.map(([a, b]) => `${x(a)},${y(b)}`).join(' ');
  return (
    <svg
      viewBox="0 0 400 412" className="w-full max-w-md mx-auto"
      role="img" aria-label={`ROC curve with an area of ${evaluation.roc_auc.toFixed(3)}. Random guessing gives 0.5.`}
    >
      {[0, 0.5, 1].map((tick) => (
        <g key={tick} className="fill-text-muted" fontSize="14">
          <line x1={x(0)} x2={x(1)} y1={y(tick)} y2={y(tick)} className="stroke-white/10" />
          <text x={28} y={y(tick) + 5} textAnchor="end">{tick * 100}</text>
          <text x={x(tick)} y={388} textAnchor={tick === 1 ? 'end' : 'middle'}>{tick * 100}</text>
        </g>
      ))}
      <text x={x(0.5)} y={408} textAnchor="middle" fontSize="14" className="fill-text-soft">% of good loans turned away</text>
      <text x={x(0) + 8} y={y(1) + 20} fontSize="14" className="fill-text-soft">% of defaults caught</text>
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} className="stroke-text-muted" strokeWidth="1.5" />
      <text x={x(0.62)} y={y(0.52)} fontSize="14" className="fill-text-soft">Guessing</text>
      <polyline points={curve} fill="none" className="stroke-coral" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      <line x1={x(wrongedShare)} x2={x(wrongedShare)} y1={y(0)} y2={y(caughtShare)} className="stroke-text/50" strokeWidth="1.5" />
      <circle cx={x(wrongedShare)} cy={y(caughtShare)} r="7" className="fill-text stroke-night-panel" strokeWidth="3" />
    </svg>
  );
};

export const CandidatesChart: React.FC = () => {
  const low = 0.62;
  const high = 0.7;
  const at = (v: number) => `${((v - low) / (high - low)) * 100}%`;
  return (
    <>
      <ul className="space-y-6">
        {evaluation.candidates.map((c) => {
          const used = c.model === evaluation.model;
          return (
            <li key={c.model}>
              <div className="flex justify-between gap-4 text-text text-lg">
                <span>{MODEL_NAMES[c.model]}{used && <span className="text-mint"> in use</span>}</span>
                <span className="tabular-nums font-medium">{c.roc_auc.toFixed(3)}</span>
              </div>
              <div className="relative h-5 mt-1.5" role="img" aria-label={`95% range ${c.interval[0].toFixed(3)} to ${c.interval[1].toFixed(3)}`}>
                <div className="absolute inset-x-0 inset-y-[7px] bg-white/[0.07] rounded" />
                <div
                  className={`absolute inset-y-[7px] rounded ${used ? 'bg-mint-deep' : 'bg-[#5b6768]'}`}
                  style={{ left: at(c.interval[0]), width: `${((c.interval[1] - c.interval[0]) / (high - low)) * 100}%` }}
                />
                <div className="absolute inset-y-0 w-1 -ml-0.5 rounded-sm bg-text" style={{ left: at(c.roc_auc) }} />
              </div>
            </li>
          );
        })}
      </ul>
      <div className="flex justify-between text-text-muted tabular-nums mt-2 text-sm"><span>{low.toFixed(2)}</span><span>{high.toFixed(2)}</span></div>
    </>
  );
};

export const InfluenceChart: React.FC = () => {
  const rows = Object.entries(evaluation.influence);
  const top = rows[0][1];
  return (
    <ol className="space-y-2">
      {rows.map(([name, share]) => (
        <li key={name} className="grid grid-cols-[1fr_1fr_2.5rem] sm:grid-cols-[13rem_1fr_2.5rem] items-center gap-3">
          <span className="text-text leading-tight">{INPUT_NAMES[name]}</span>
          <span className="h-2 rounded bg-[#8b9898]" style={{ width: `${(share / top) * 100}%` }} />
          <span className="tabular-nums text-right">{percent(share)}</span>
        </li>
      ))}
    </ol>
  );
};

/** Each input starts where the previous one ended, so the steps visibly add up to the score. */
export const Waterfall: React.FC<{ start: number; end: number; rows: { name: string; label: string; points: number }[] }> = ({ start, end, rows }) => {
  const stops = rows.reduce((list, r) => [...list, list[list.length - 1] + r.points], [start]);
  const low = Math.min(...stops) - 0.5;
  const span = Math.max(...stops) + 0.5 - low;
  const at = (v: number) => ((v - low) / span) * 100;
  const total = (label: string, value: number) => (
    <li className="grid grid-cols-[1fr_1fr_3rem] sm:grid-cols-[1.15fr_1fr_3rem] items-center gap-3 min-h-8 text-text font-medium">
      <span>{label}</span>
      <span className="relative h-4"><span className="absolute inset-y-0 w-1 -ml-0.5 rounded-sm bg-text" style={{ left: `${at(value)}%` }} /></span>
      <span className="tabular-nums text-right">{value.toFixed(0)}</span>
    </li>
  );
  return (
    <ul className="mt-4">
      {total('Typical loan', start)}
      {rows.map((r, i) => (
        <li key={r.name} className="grid grid-cols-[1fr_1fr_3rem] sm:grid-cols-[1.15fr_1fr_3rem] items-center gap-3 min-h-8 border-t border-white/[0.05] py-1">
          <span className="leading-tight">
            <span className="text-text">{INPUT_NAMES[r.name] ?? r.name}</span>{' '}
            <span className="text-text-muted whitespace-nowrap">{r.label}</span>
          </span>
          <span className="relative h-4">
            <span
              className={`absolute inset-y-0 rounded-sm min-w-[2px] ${r.points > 0 ? 'bg-coral-deep' : 'bg-mint-deep'}`}
              style={{ left: `${at(Math.min(stops[i], stops[i + 1]))}%`, width: `${(Math.abs(r.points) / span) * 100}%` }}
            />
          </span>
          <span className={`tabular-nums text-right ${r.points > 0 ? 'text-coral' : 'text-mint'}`}>{r.points > 0 ? '+' : r.points < 0 ? '−' : ''}{Math.abs(r.points).toFixed(1)}</span>
        </li>
      ))}
      {total('This applicant', end)}
    </ul>
  );
};
