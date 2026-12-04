import { useLocation, useOutletContext } from 'react-router'
import {
  MissionStatus, PageHeader, RescueTeamSummary, StatisticsStrip,
} from '../components/command/DashboardPanels.jsx'
import EventLog from '../components/command/EventLog.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function SimulationPage() {
  const { events, logOptions, setLogOptions, city, simulation, interfaceSettings, fullscreen, toggleFullscreen } = useOutletContext()
  const initialMode = useLocation().state?.edit

  return (
    <div className="command-page map-page simulation-page" data-disaster-active={Boolean(simulation.scenario)}>
      {!fullscreen && <PageHeader title="Live Simulation">City viewport and mission monitoring.</PageHeader>}
      <div className="map-workspace simulation-workspace">
        <SimulationViewport city={city} simulation={simulation} reducedMotion={interfaceSettings.preferences.reducedMotion}
          live fullscreen={fullscreen} onFullscreen={toggleFullscreen} initialMode={initialMode} />
        {!fullscreen && (
          <aside className="mission-rail" aria-label="Simulation information">
            <StatisticsStrip city={city.data} scenario={simulation.scenario} compact />
            <MissionStatus scenario={simulation.scenario} />
            <RescueTeamSummary />
            <EventLog events={events} options={logOptions} setOptions={setLogOptions} />
          </aside>
        )}
      </div>
    </div>
  )
}
