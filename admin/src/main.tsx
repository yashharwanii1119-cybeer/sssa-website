import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { ErrorBoundary } from './components/ErrorBoundary';
import './index.css';

const CHUNK_RELOAD_KEY = 'sssa_chunk_reload';

function triggerStaleChunkReload(): void {
  try {
    if (sessionStorage.getItem(CHUNK_RELOAD_KEY) === '1') {
      return;
    }
    sessionStorage.setItem(CHUNK_RELOAD_KEY, '1');
  } catch {
    // Proceed with reload if sessionStorage is unavailable
  }
  window.location.reload();
}

// Recover cleanly when an already-open tab encounters a stale Vite chunk after a Vercel redeploy
window.addEventListener('vite:preloadError', (event) => {
  event.preventDefault();
  triggerStaleChunkReload();
});

window.addEventListener('unhandledrejection', (event) => {
  const msg = String((event.reason as { message?: string })?.message || event.reason || '');
  if (
    msg.includes('Failed to fetch dynamically imported module') ||
    msg.includes('Importing a module script failed') ||
    msg.includes('error loading dynamically imported module')
  ) {
    event.preventDefault();
    triggerStaleChunkReload();
  }
});

// Clear reload flag once the current page loads cleanly
try {
  sessionStorage.removeItem(CHUNK_RELOAD_KEY);
} catch {
  // Ignore
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
