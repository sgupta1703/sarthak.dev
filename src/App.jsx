import { Suspense, lazy, useEffect, useState } from 'react';
import Site from './site/Site';

// Side pages download only when someone opens them.
const Experiment = lazy(() => import('./Experiment')); // #experiment: the ideas notebook
const Lab = lazy(() => import('./site/Lab')); // #lab: the Style Lab

function useHashRoute() {
  const [hash, setHash] = useState(() => (typeof window !== 'undefined' ? window.location.hash : ''));
  useEffect(() => {
    const onHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  return hash;
}

export default function App() {
  const hash = useHashRoute();
  if (hash === '#experiment') {
    // Hold the notebook's black backdrop while its chunk loads, instead of flashing the page.
    return <Suspense fallback={<div style={{ minHeight: '100svh', background: '#000' }} />}><Experiment /></Suspense>;
  }
  if (hash === '#lab') {
    return <Suspense fallback={null}><Lab /></Suspense>;
  }
  return <Site />;
}
