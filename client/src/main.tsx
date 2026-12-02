import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ApiError, api } from './lib/api';
import { I18nProvider } from './lib/i18n';
import { ToastProvider } from './lib/toast';
import { CartProvider } from './lib/cart';
import App from './App';
import './index.css';

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false, retry: (n, e) => !(e instanceof ApiError && e.status < 500 && e.status !== 0) && n < 2 } },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <I18nProvider onChange={(l) => { api.patch('/me', { language: l }).catch(() => {}); }}>
        <ToastProvider><BrowserRouter><CartProvider><App /></CartProvider></BrowserRouter></ToastProvider>
      </I18nProvider>
    </QueryClientProvider>
  </StrictMode>,
);
if ('serviceWorker' in navigator && import.meta.env.PROD) window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch(() => {}));
