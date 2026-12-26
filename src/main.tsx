import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App';

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected display error.' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F0E6] text-[#1C1814] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#FBF8F1] border-2 border-[#1C1814] rounded-2xl p-6 shadow-[5px_5px_0_#1C1814] space-y-3 text-center">
            <h1 className="font-editorial text-xl font-bold">TasteShelf hit a snag</h1>
            <p className="text-xs text-[#665B4F] leading-relaxed">
              Something went wrong while loading this view. Your saved library is safe—tap below to reload.
            </p>
            <button
              onClick={() => window.location.reload()}
              className="px-4 py-2 rounded-xl bg-[#C2410C] text-white text-xs font-semibold cursor-pointer"
            >
              Reload TasteShelf
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

// Register PWA service worker in production
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // ignore SW registration failure in restricted environments
    });
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </StrictMode>
);
