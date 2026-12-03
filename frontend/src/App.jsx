import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import AppLayout from './layouts/AppLayout.jsx'
import AnalyticsPage from './pages/AnalyticsPage.jsx'
import DisasterControlPage from './pages/DisasterControlPage.jsx'
import InitializationPage from './pages/InitializationPage.jsx'
import OverviewPage from './pages/OverviewPage.jsx'
import RescueTeamsPage from './pages/RescueTeamsPage.jsx'
import SettingsPage from './pages/SettingsPage.jsx'
import SimulationPage from './pages/SimulationPage.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<OverviewPage />} />
          <Route path="simulation" element={<SimulationPage />} />
          <Route path="disaster-control" element={<DisasterControlPage />} />
          <Route path="rescue-teams" element={<RescueTeamsPage />} />
          <Route path="ai-analytics" element={<AnalyticsPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="initialization" element={<InitializationPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
