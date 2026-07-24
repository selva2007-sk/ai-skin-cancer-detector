import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

const disableStatusBarOverlay = () => {
  const globalAny = window as any;
  try {
    const capacitor = globalAny.Capacitor;
    if (capacitor?.isNativePlatform?.()) {
      const statusBar = capacitor.Plugins?.StatusBar;
      statusBar?.setOverlaysWebView?.({ overlay: false });
    }

    const cordovaStatusBar = globalAny.StatusBar;
    if (cordovaStatusBar?.overlaysWebView) {
      cordovaStatusBar.overlaysWebView(false);
    }
  } catch {
    // No-op: safe to ignore in web environments.
  }
};

disableStatusBarOverlay();
