import { useOutletContext } from 'react-router'
import {
  DecisionLog, MissionStatus, PageHeader, RescueTeamSummary, StatisticsStrip,
} from '../components/command/DashboardPanels.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function SimulationPage() {
  const { events, fullscreen, toggleFullscreen } = useOutletContext()

  return (
    <div className="command-page map-page simulation-page">
      {!fullscreen && <PageHeader title="Live Simulation">City viewport and mission monitoring.</PageHeader>}
      <div className="map-workspace simulation-workspace">
        <SimulationViewport live fullscreen={fullscreen} onFullscreen={toggleFullscreen} />
        {!fullscreen && (
          <aside className="mission-rail" aria-label="Simulation information">
            <StatisticsStrip compact />
            <MissionStatus />
            <RescueTeamSummary />
            <DecisionLog events={events} />
          </aside>
        )}
      </div>
    </div>
  )
}
