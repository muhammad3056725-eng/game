import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

const rootEl = document.getElementById('root');
if (!rootEl) {
  document.body.textContent = 'PROJECT APEX could not start: missing root element. Reload to retry.';
} else {
  window.addEventListener('unhandledrejection', (e) => {
    console.error('Unhandled promise rejection', e.reason);
  });
  createRoot(rootEl).render(<App />);
}
