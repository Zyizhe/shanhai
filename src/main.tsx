import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import './index.css';

const isStandalone =
  Boolean((window.navigator as { standalone?: boolean }).standalone) ||
  window.matchMedia?.('(display-mode: standalone)').matches;
if (isStandalone) {
  document.documentElement.classList.add('is-standalone');
}

window.addEventListener('focusout', () => {
  window.scrollTo(0, 0);
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
