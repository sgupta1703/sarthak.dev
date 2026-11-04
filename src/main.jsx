import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { DEFAULT, applyStyle } from './site/style';

// The look goes onto <html> before the first render, so nothing repaints.
applyStyle(DEFAULT);
createRoot(document.getElementById('root')).render(<App />);
