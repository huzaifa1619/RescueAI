import { useLocation, useOutletContext } from 'react-router'
import {
  MissionStatus, PageHeader, RescueTeamSummary, StatisticsStrip,
} from '../components/command/DashboardPanels.jsx'
import EventLog from '../components/command/EventLog.jsx'
import SimulationViewport from '../simulation/SimulationViewport.jsx'

export default function SimulationPage() {
  const { events, logOptions, setLogOptions, city, simulation, interfaceSettings, fullscreen, toggleFullscreen,
    reasoning, priorityOverlay, setPriorityOverlay, allocation, allocationOverlay, setAllocationOverlay } = useOutletContext()
  const { edit, focus } = useLocation().state ?? {}

  return (
    <div className="command-page map-page simulation-page" data-disaster-active={Boolean(simulation.scenario)}>
      {!fullscreen && <PageHeader title="Live Simulation">City viewport and mission monitoring.</PageHeader>}
      <div className="map-workspace simulation-workspace">
        <SimulationViewport city={city} simulation={simulation} reducedMotion={interfaceSettings.preferences.reducedMotion}
          live fullscreen={fullscreen} onFullscreen={toggleFullscreen} initialMode={edit} focus={focus}
          reasoning={reasoning.result} showPriority={priorityOverlay} setShowPriority={setPriorityOverlay}
          plan={allocation.state.plan} showAllocation={allocationOverlay} setShowAllocation={setAllocationOverlay} />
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
