import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { API_BASE_URL } from '../src/lib/api';

export const REPO = 'https://github.com/Ansuman11055/CreditSmart';

const link = 'text-slate-300 hover:text-white transition-colors';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex flex-col">
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-white focus:text-black focus:p-3">
      Skip to content
    </a>
    <header className="border-b border-white/10">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
        <Link to="/" className="font-display font-bold text-xl text-white">CreditSmart</Link>
        <nav aria-label="Main" className="flex flex-wrap gap-x-6 gap-y-2 text-base">
          <NavLink to="/" end className={({ isActive }) => (isActive ? 'text-white' : link)}>Results</NavLink>
          <NavLink to="/score" className={({ isActive }) => (isActive ? 'text-white' : link)}>Try it</NavLink>
          <a href={`${API_BASE_URL}/api/v1/docs`} className={link}>API</a>
          <a href={REPO} className={link}>Code</a>
        </nav>
      </div>
    </header>
    <main id="main" className="flex-grow">{children}</main>
    <footer className="border-t border-white/10">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-10 flex flex-wrap justify-between gap-x-10 gap-y-4 text-slate-400">
        <p>A portfolio project. Not for real lending decisions.</p>
        <p className="flex gap-6">
          <span>Ansuman Panda</span>
          <a className="underline underline-offset-4 hover:text-white" href="https://github.com/Ansuman11055">GitHub</a>
          <a className="underline underline-offset-4 hover:text-white" href="https://www.linkedin.com/in/ansuman11055">LinkedIn</a>
        </p>
      </div>
    </footer>
  </div>
);
