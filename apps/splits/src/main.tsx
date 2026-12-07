import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import '@ridersclub/ui/styles.css';
import { SplitsRemoteApp } from './SplitsRemoteApp.js';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Failed to find #root element in apps/splits');
}

createRoot(rootElement).render(
  <React.StrictMode>
    <BrowserRouter>
      <div className="min-h-screen bg-background p-4 sm:p-8">
        <div className="mx-auto max-w-6xl">
          <SplitsRemoteApp />
        </div>
      </div>
    </BrowserRouter>
  </React.StrictMode>,
);
