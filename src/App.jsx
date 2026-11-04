import { Suspense, lazy, useEffect, useState } from 'react';
import Site from './site/Site';

// The Style Lab (#lab) downloads only when someone opens it.
const Lab = lazy(() => import('./site/Lab'));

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
  if (hash === '#lab') {
    return <Suspense fallback={null}><Lab /></Suspense>;
  }
  return <Site />;
}
