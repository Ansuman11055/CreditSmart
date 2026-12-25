import React, { useEffect, useRef, useState } from 'react';
import { evaluation } from '../src/lib/evaluation';

const { first, repaid, defaulted } = evaluation.score_counts;
export const LOW = Math.floor(first / 10);
export const HIGH = Math.ceil((first + repaid.length) / 10);
export const place = (score: number) => `${(Math.min(Math.max((score - LOW) / (HIGH - LOW), 0), 1)) * 100}%`;

const COLOURS = { caught: '#c4301c', missed: '#e3a598', flagged: '#5d7266', cleared: '#b1beb3' };

/** Every test loan as one dot: its predicted risk across, defaults stacked at the bottom in red. */
function draw(canvas: HTMLCanvasElement, width: number, height: number, cut: number) {
  const context = canvas.getContext('2d');
  if (!context || !width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  context.scale(scale, scale);

  const step = width > 700 ? 2 : 3; // tenths of a point per column
  const columns = Math.ceil(((HIGH - LOW) * 10) / step);
  const stacks = Array.from({ length: columns }, () => [0, 0]);
  repaid.forEach((count, i) => {
    const stack = stacks[Math.floor((first + i - LOW * 10) / step)];
    stack[0] += defaulted[i];
    stack[1] += count;
  });
  const across = width / columns;
  const up = height / Math.max(...stacks.map(([a, b]) => a + b));
  const radius = Math.min(across, up) * 0.42;

  const paths = { caught: new Path2D(), missed: new Path2D(), flagged: new Path2D(), cleared: new Path2D() };
  stacks.forEach(([bad, good], column) => {
    const over = LOW * 10 + column * step >= Math.round(cut * 10);
    const x = (column + 0.5) * across;
    for (let i = 0; i < bad + good; i += 1) {
      const path = paths[i < bad ? (over ? 'caught' : 'missed') : over ? 'flagged' : 'cleared'];
      const y = height - (i + 0.5) * up;
      path.moveTo(x + radius, y);
      path.arc(x, y, radius, 0, Math.PI * 2);
    }
  });
  (Object.keys(paths) as (keyof typeof paths)[]).forEach((kind) => {
    context.fillStyle = COLOURS[kind];
    context.fill(paths[kind]);
  });
}

export const DotField: React.FC<{ cut: number; className?: string; label: string; children?: React.ReactNode }> = ({ cut, className = '', label, children }) => {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState([0, 0]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize([entry.contentRect.width, entry.contentRect.height]));
    observer.observe(box.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    draw(canvas.current!, size[0], size[1], cut);
  }, [size, cut]);

  return (
    <div ref={box} className={`relative ${className}`}>
      <canvas ref={canvas} role="img" aria-label={label} className="absolute inset-0 w-full h-full" />
      {children}
    </div>
  );
};
