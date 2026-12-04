import { useOutletContext } from 'react-router'
import {
  DecisionLog, MissionStatus, PageHeader, RescueTeamSummary, StatisticsStrip,
} from '../components/command/DashboardPanels.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function SimulationPage() {
  const { events, city, interfaceSettings, fullscreen, toggleFullscreen } = useOutletContext()

  return (
    <div className="command-page map-page simulation-page">
      {!fullscreen && <PageHeader title="Live Simulation">City viewport and mission monitoring.</PageHeader>}
      <div className="map-workspace simulation-workspace">
        <SimulationViewport city={city} reducedMotion={interfaceSettings.preferences.reducedMotion}
          live fullscreen={fullscreen} onFullscreen={toggleFullscreen} />
        {!fullscreen && (
          <aside className="mission-rail" aria-label="Simulation information">
            <StatisticsStrip city={city.data} compact />
            <MissionStatus />
            <RescueTeamSummary />
            <DecisionLog events={events} />
          </aside>
        )}
      </div>
    </div>
  )
}
