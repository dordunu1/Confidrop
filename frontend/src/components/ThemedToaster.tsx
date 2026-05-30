import { Toaster } from 'react-hot-toast';
import { useTheme } from '@/theme/ThemeProvider';

export function ThemedToaster() {
  const { mode } = useTheme();
  return (
    <Toaster
      position="top-right"
      toastOptions={{
        style: {
          background: mode === 'dark' ? '#1c1c1c' : '#ffffff',
          color: mode === 'dark' ? '#f5f5f5' : '#111111',
          border: `1px solid ${mode === 'dark' ? '#333' : '#e5e7eb'}`,
          maxWidth: 'min(22rem, 92vw)',
          wordBreak: 'break-word',
        },
      }}
    />
  );
}
