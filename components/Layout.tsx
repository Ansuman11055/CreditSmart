import React from 'react';
import logo from '../images/logo.svg';

const link = 'py-2 hover:text-text transition-colors duration-150';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="min-h-screen flex flex-col overflow-x-clip">
    <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:z-30 focus:bg-mint focus:text-night focus:p-3">
      Skip to content
    </a>
    <header className="sticky top-0 z-20 bg-night/90 backdrop-blur border-b border-white/[0.07]">
      <div className="page h-16 flex items-center justify-between gap-6">
        <a href="#main" className="flex items-center gap-2.5 text-text font-semibold text-lg tracking-[-0.01em]">
          <img src={logo} alt="" width="34" height="34" />
          CreditSmart
        </a>
        <nav aria-label="Main" className="flex items-center gap-5 sm:gap-8 text-[15px]">
          <a href="#results" className={link}>Results</a>
          <a href="#limits" className={`${link} hidden sm:block`}>Limits</a>
          <a href="#build" className={`${link} hidden sm:block`}>How it is built</a>
          <a href="#try" className="button h-9 px-4">Try it</a>
        </nav>
      </div>
    </header>
    <main id="main" className="flex-grow">{children}</main>
    <footer className="border-t border-white/[0.07]">
      <div className="page py-10 flex flex-wrap justify-between gap-x-10 gap-y-4">
        <p>A portfolio project, not for real lending decisions</p>
        <p className="flex flex-wrap gap-x-6 gap-y-2">
          <span className="text-text">Ansuman Panda</span>
          <a className="underline underline-offset-4 decoration-white/30 hover:text-text" href="https://github.com/Ansuman11055">GitHub</a>
          <a className="underline underline-offset-4 decoration-white/30 hover:text-text" href="https://www.linkedin.com/in/ansuman11055">LinkedIn</a>
        </p>
      </div>
    </footer>
  </div>
);
