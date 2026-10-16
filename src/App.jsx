import { Suspense, lazy, useEffect, useState } from 'react';
import Site from './site/Site';
import { useLenis } from './site/hooks';

// The ideas notebook is its own page; only visitors who open it download it.
const Experiment = lazy(() => import('./Experiment'));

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
  const lenis = useLenis();
  const hash = useHashRoute();
  if (hash === '#experiment') {
    // Hold the notebook's black backdrop while its chunk loads, instead of flashing the site's theme.
    return <Suspense fallback={<div style={{ minHeight: '100svh', background: '#000' }} />}><Experiment /></Suspense>;
  }
  return <Site lenis={lenis} />;
}
