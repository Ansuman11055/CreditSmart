import React, { useEffect } from 'react';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';

export default function App() {
  // The browser looks for a link's #section before React has drawn it
  useEffect(() => document.getElementById(window.location.hash.slice(1))?.scrollIntoView(), []);

  return (
    <Layout>
      <HomePage />
    </Layout>
  );
}
