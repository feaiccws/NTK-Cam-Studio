import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary';
import { readBrowserRuntimeEnv, shouldRegisterServiceWorker } from './utils/pwa';
import './index.css';

if (shouldRegisterServiceWorker(readBrowserRuntimeEnv())) {
  registerSW({
    immediate: true,
    onRegisterError(error) {
      console.warn('PWA service worker registration skipped:', error);
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
