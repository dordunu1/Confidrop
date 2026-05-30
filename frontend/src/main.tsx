import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from './theme/ThemeProvider';
import { WalletProvider } from './providers/WalletProvider';
import { ZamaSdkProvider } from './providers/ZamaSdkProvider';
import { ThemedToaster } from './components/ThemedToaster';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <WalletProvider>
        <ZamaSdkProvider>
          <App />
          <ThemedToaster />
        </ZamaSdkProvider>
      </WalletProvider>
    </ThemeProvider>
  </StrictMode>,
);
