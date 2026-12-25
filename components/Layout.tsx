import React from 'react';
import { Link, NavLink } from 'react-router-dom';
import { API_BASE_URL } from '../src/lib/api';

export const REPO = 'https://github.com/Ansuman11055/CreditSmart';

const link = 'py-2 text-ink-soft hover:text-ink transition-colors duration-150';
const current = 'py-2 text-ink font-medium';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex flex-col overflow-x-clip">
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-10 focus:bg-ink focus:text-paper focus:p-3">
      Skip to content
    </a>
    <header className="page h-16 sm:h-[72px] flex items-center justify-between gap-4">
      <Link to="/" className="text-ink font-semibold text-lg sm:text-xl" style={{ fontStretch: '112%' }}>CreditSmart</Link>
      <nav aria-label="Main" className="flex gap-4 sm:gap-8 text-[15px] sm:text-base">
        <NavLink to="/" end className={({ isActive }) => (isActive ? current : link)}>Results</NavLink>
        <NavLink to="/score" className={({ isActive }) => (isActive ? current : link)}>Try it</NavLink>
        <a href={`${API_BASE_URL}/api/v1/docs`} className={link}>API</a>
        <a href={REPO} className={link}>Code</a>
      </nav>
    </header>
    <main id="main" className="flex-grow">{children}</main>
    <footer className="bg-paper-deep">
      <div className="page py-12 flex flex-wrap justify-between gap-x-10 gap-y-6">
        <p>A portfolio project, not for real lending decisions</p>
        <p className="flex flex-wrap gap-x-6 gap-y-2">
          <span className="text-ink font-medium">Ansuman Panda</span>
          <a className="text-link" href="https://github.com/Ansuman11055">GitHub</a>
          <a className="text-link" href="https://www.linkedin.com/in/ansuman11055">LinkedIn</a>
        </p>
      </div>
    </footer>
  </div>
);
