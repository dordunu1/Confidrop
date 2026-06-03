import React from 'react';
import { getDefaultConfig, RainbowKitProvider, darkTheme, lightTheme } from '@rainbow-me/rainbowkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WagmiProvider, http } from 'wagmi';
import { sepolia } from 'viem/chains';
import { getRpcUrlForChainId, SEPOLIA_CHAIN_ID } from '@/lib/chains';
import { useTheme } from '@/theme/ThemeProvider';
import '@rainbow-me/rainbowkit/styles.css';

const queryClient = new QueryClient();

const config = getDefaultConfig({
  appName: 'ConfiDrop',
  projectId: import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? 'cf5d11022a642e528f427d4210e992db',
  chains: [sepolia],
  ssr: false,
  transports: {
    [sepolia.id]: http(getRpcUrlForChainId(SEPOLIA_CHAIN_ID), { batch: true }),
  },
});

const rainbowAccent = {
  accentColor: '#FFD208',
  accentColorForeground: '#000000',
  borderRadius: 'medium' as const,
};

function RainbowKitThemed({ children }: { children: React.ReactNode }) {
  const { mode } = useTheme();
  const theme = mode === 'dark' ? darkTheme(rainbowAccent) : lightTheme(rainbowAccent);
  return (
    <RainbowKitProvider modalSize="compact" theme={theme} appInfo={{ appName: 'ConfiDrop' }}>
      {children}
    </RainbowKitProvider>
  );
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitThemed>{children}</RainbowKitThemed>
      </QueryClientProvider>
    </WagmiProvider>
  );
}

export { queryClient };
