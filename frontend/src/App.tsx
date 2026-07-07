import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { AppRoleProvider } from './providers/AppRoleProvider';
import { LandingPage } from './pages/LandingPage';
import { AirdropPage } from './pages/AirdropPage';
import { DispersePage } from './pages/DispersePage';
import { ClaimHubPage } from './pages/ClaimHubPage';
import { HistoryPage } from './pages/HistoryPage';
import { AdminAirdropCampaignPage } from './pages/AdminAirdropCampaignPage';
import { WithdrawPage } from './pages/WithdrawPage';
import { ShieldPage } from './pages/ShieldPage';
import { UnshieldPage } from './pages/UnshieldPage';
import { DecryptPage } from './pages/DecryptPage';
import { VestingPage } from './pages/VestingPage';
import { ObserverPage } from './pages/ObserverPage';
import { FaqFloatingButton } from './components/faq/FaqFloatingButton';

export default function App() {
  return (
    <BrowserRouter>
      <AppRoleProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/observer" element={<ObserverPage />} />
          <Route element={<AppShell />}>
            <Route path="/airdrop" element={<AirdropPage />} />
            <Route path="/disperse" element={<DispersePage />} />
            <Route path="/claim" element={<ClaimHubPage />} />
            <Route path="/history" element={<HistoryPage />} />
            <Route path="/history/airdrop/:campaignId" element={<AdminAirdropCampaignPage />} />
            <Route path="/withdraw" element={<WithdrawPage />} />
            <Route path="/shield" element={<ShieldPage />} />
            <Route path="/unshield" element={<UnshieldPage />} />
            <Route path="/decrypt" element={<DecryptPage />} />
            <Route path="/vesting" element={<VestingPage />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <FaqFloatingButton />
      </AppRoleProvider>
    </BrowserRouter>
  );
}
