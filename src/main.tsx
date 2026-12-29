import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
// Bundled video fonts with Vietnamese glyphs, so titles look the same on every phone.
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/800.css';
import '@fontsource/anton/400.css';
import '@fontsource/playfair-display/700.css';
import '@fontsource/chakra-petch/700.css';
import './styles/tokens.css';
import './styles/studio.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
      console.warn('Motion Studio offline support could not be enabled:', error);
    });
  }, { once: true });
}

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><App /></React.StrictMode>);
